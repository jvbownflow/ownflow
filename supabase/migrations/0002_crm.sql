-- OwnFlow — CRM: customers, contacts, opportunities

create table customers (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  name              text not null,
  legal_name        text,
  document          text,                              -- CNPJ/CPF, free-form (fiscal not in scope)
  kind              text not null default 'company' check (kind in ('company','person')),
  status            text not null default 'active' check (status in ('lead','active','inactive','archived')),
  owner_user_id     uuid references users(id) on delete set null,
  email             text,
  phone             text,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_customers_org on customers(organization_id);
create index idx_customers_owner on customers(owner_user_id);
create trigger trg_customers_updated_at before update on customers
  for each row execute function set_updated_at();

create table contacts (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  customer_id       uuid not null references customers(id) on delete cascade,
  name              text not null,
  role_title        text,
  email             text,
  phone             text,
  is_primary        boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_contacts_customer on contacts(customer_id);
create unique index uq_contacts_primary_per_customer on contacts(customer_id)
  where is_primary;
create trigger trg_contacts_updated_at before update on contacts
  for each row execute function set_updated_at();

create table opportunities (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  customer_id       uuid not null references customers(id) on delete restrict,
  title             text not null,
  stage             text not null default 'qualification'
                      check (stage in ('qualification','proposal','negotiation','won','lost')),
  status            text not null default 'open' check (status in ('open','won','lost')),
  source            text,
  owner_user_id     uuid references users(id) on delete set null,
  estimated_value   numeric(14,2) not null default 0 check (estimated_value >= 0),
  currency          text not null default 'BRL',
  next_step         text,
  next_step_at      timestamptz,
  closed_at         timestamptz,
  lost_reason       text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_opportunities_org_status on opportunities(organization_id, status);
create index idx_opportunities_customer on opportunities(customer_id);
create trigger trg_opportunities_updated_at before update on opportunities
  for each row execute function set_updated_at();

-- Lightweight activities (calls, notes, meetings) attachable to CRM entities.
create table activities (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  customer_id       uuid references customers(id) on delete cascade,
  opportunity_id    uuid references opportunities(id) on delete cascade,
  kind              text not null check (kind in ('note','call','meeting','email','stage_change')),
  content           text not null,
  actor_user_id     uuid references users(id) on delete set null,
  created_at        timestamptz not null default now()
);
create index idx_activities_customer on activities(customer_id, created_at desc);
create index idx_activities_opportunity on activities(opportunity_id, created_at desc);
