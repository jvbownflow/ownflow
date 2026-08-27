-- OwnFlow — Operations: tasks and calendar events (one task model; the Agenda is a
-- view over tasks with a due date + standalone calendar events, not a parallel system).

create table tasks (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  title             text not null,
  description       text,
  status            text not null default 'todo'
                      check (status in ('todo','in_progress','done','cancelled')),
  priority          text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assignee_user_id  uuid references users(id) on delete set null,
  due_at            timestamptz,
  completed_at      timestamptz,
  -- polymorphic-but-explicit links to related domain entities
  customer_id       uuid references customers(id) on delete set null,
  opportunity_id    uuid references opportunities(id) on delete set null,
  quote_id          uuid references quotes(id) on delete set null,
  work_order_id     uuid references work_orders(id) on delete set null,
  created_by_user_id uuid references users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_tasks_org_status on tasks(organization_id, status);
create index idx_tasks_assignee_due on tasks(assignee_user_id, due_at);
create index idx_tasks_work_order on tasks(work_order_id);
create trigger trg_tasks_updated_at before update on tasks
  for each row execute function set_updated_at();

create table calendar_events (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  title             text not null,
  description       text,
  starts_at         timestamptz not null,
  ends_at           timestamptz not null,
  location          text,
  owner_user_id     uuid references users(id) on delete set null,
  customer_id       uuid references customers(id) on delete set null,
  opportunity_id    uuid references opportunities(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index idx_calendar_events_org_start on calendar_events(organization_id, starts_at);
create trigger trg_calendar_events_updated_at before update on calendar_events
  for each row execute function set_updated_at();
