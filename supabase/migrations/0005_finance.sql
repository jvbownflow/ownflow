-- OwnFlow — Managerial finance (NOT accounting/fiscal). Receivables, payables,
-- categories, and realized payments. Cash-flow is derived from these rows.

create table finance_categories (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  name              text not null,
  direction         text not null check (direction in ('inflow','outflow')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, name, direction)
);
create trigger trg_finance_categories_updated_at before update on finance_categories
  for each row execute function set_updated_at();

-- A finance entry is a planned inflow (receivable) or outflow (payable).
create table finance_entries (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  direction         text not null check (direction in ('inflow','outflow')),
  status            text not null default 'pending'
                      check (status in ('pending','partially_paid','paid','overdue','cancelled')),
  description       text not null,
  category_id       uuid references finance_categories(id) on delete set null,
  customer_id       uuid references customers(id) on delete set null,
  amount            numeric(14,2) not null check (amount > 0),
  paid_amount       numeric(14,2) not null default 0 check (paid_amount >= 0),
  currency          text not null default 'BRL',
  due_date          date not null,
  competence_date   date,
  -- traceable origin (e.g. created by the "quote approved" automation)
  source_type       text,
  source_id         uuid,
  created_by_kind   text not null default 'user' check (created_by_kind in ('user','system','automation')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_finance_entries_org_status on finance_entries(organization_id, status);
create index idx_finance_entries_due on finance_entries(organization_id, due_date);
create index idx_finance_entries_source on finance_entries(source_type, source_id);
create trigger trg_finance_entries_updated_at before update on finance_entries
  for each row execute function set_updated_at();

create table finance_payments (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  entry_id          uuid not null references finance_entries(id) on delete cascade,
  amount            numeric(14,2) not null check (amount > 0),
  paid_at           timestamptz not null default now(),
  method            text,
  note              text,
  created_by_user_id uuid references users(id) on delete set null,
  created_at        timestamptz not null default now()
);
create index idx_finance_payments_entry on finance_payments(entry_id);
