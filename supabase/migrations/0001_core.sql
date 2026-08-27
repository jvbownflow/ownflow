-- OwnFlow — Core schema: organizations, identity, authorization, audit
-- Conventions:
--   * every business table carries organization_id (org isolation is mandatory
--     whenever infrastructure is shared; multi-tenant topology is not yet decided
--     but the boundary is enforced from day one).
--   * text + CHECK for lifecycle states (adaptable per client without enum migrations).
--   * timestamptz everywhere; created_at/updated_at on every table; updated_at via trigger.

-- gen_random_uuid() is in Postgres core (14+) and PGlite; no extension needed.

-- ---------------------------------------------------------------------------
-- updated_at trigger helper
-- ---------------------------------------------------------------------------
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organizations
-- ---------------------------------------------------------------------------
create table organizations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  slug          text not null unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_organizations_updated_at before update on organizations
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Users (authentication provider is external and not yet connected; this table
-- holds the application-side identity and is linked to auth.users by auth_user_id
-- when Supabase Auth is wired in).
-- ---------------------------------------------------------------------------
create table users (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid unique,
  email         text not null unique,
  full_name     text not null,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger trg_users_updated_at before update on users
  for each row execute function set_updated_at();

-- Membership: a user belongs to an organization with a role.
create table memberships (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  user_id           uuid not null references users(id) on delete cascade,
  role              text not null check (role in ('owner','admin','manager','member','viewer')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index idx_memberships_user on memberships(user_id);
create trigger trg_memberships_updated_at before update on memberships
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Authorization: permissions are (resource, action) pairs granted per role.
-- Roles are fixed for now; permission mapping is data so it can be adapted.
-- ---------------------------------------------------------------------------
create table role_permissions (
  role        text not null check (role in ('owner','admin','manager','member','viewer')),
  resource    text not null,
  action      text not null check (action in ('read','create','update','delete','approve','manage')),
  primary key (role, resource, action)
);

-- ---------------------------------------------------------------------------
-- Audit / business event log (human-visible history + technical trace).
-- ---------------------------------------------------------------------------
create table audit_events (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  actor_user_id     uuid references users(id) on delete set null,
  actor_kind        text not null default 'user' check (actor_kind in ('user','system','automation')),
  entity_type       text not null,
  entity_id         uuid not null,
  action            text not null,
  summary           text not null,
  data              jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);
create index idx_audit_events_org_created on audit_events(organization_id, created_at desc);
create index idx_audit_events_entity on audit_events(entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Domain event outbox — the backbone of the Automation Engine.
-- Domain writes append an event here in the same transaction; a dispatcher
-- consumes them and runs matching automations. Guarantees at-least-once and
-- keeps triggers decoupled from actions.
-- ---------------------------------------------------------------------------
create table domain_events (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  type              text not null,
  entity_type       text not null,
  entity_id         uuid not null,
  payload           jsonb not null default '{}'::jsonb,
  occurred_at       timestamptz not null default now(),
  processed_at      timestamptz,
  attempts          int not null default 0
);
create index idx_domain_events_unprocessed on domain_events(occurred_at)
  where processed_at is null;
