-- OwnFlow — Automation Engine: Trigger -> Conditions -> Actions.
-- Rules are data. Execution is driven by the domain_events outbox (0001).

create table automation_rules (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  name              text not null,
  description       text,
  is_enabled        boolean not null default true,
  trigger_event     text not null,                         -- e.g. 'quote.approved'
  conditions        jsonb not null default '[]'::jsonb,     -- [{ field, op, value }]
  actions           jsonb not null default '[]'::jsonb,     -- [{ type, params }]
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_automation_rules_trigger on automation_rules(organization_id, trigger_event)
  where is_enabled;
create trigger trg_automation_rules_updated_at before update on automation_rules
  for each row execute function set_updated_at();

-- One row per (rule, domain_event) attempt. Unique constraint gives idempotency.
create table automation_runs (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  rule_id           uuid not null references automation_rules(id) on delete cascade,
  domain_event_id   uuid not null references domain_events(id) on delete cascade,
  status            text not null default 'pending'
                      check (status in ('pending','running','succeeded','failed','skipped')),
  attempts          int not null default 0,
  result            jsonb not null default '{}'::jsonb,
  error             text,
  started_at        timestamptz,
  finished_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (rule_id, domain_event_id)
);
create index idx_automation_runs_rule on automation_runs(rule_id, created_at desc);
create trigger trg_automation_runs_updated_at before update on automation_runs
  for each row execute function set_updated_at();
