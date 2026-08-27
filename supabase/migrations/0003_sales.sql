-- OwnFlow — Sales: quotes + items, and the post-approval work object (order/service)

create table quotes (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  number            text not null,
  customer_id       uuid not null references customers(id) on delete restrict,
  opportunity_id    uuid references opportunities(id) on delete set null,
  status            text not null default 'draft'
                      check (status in ('draft','sent','approved','rejected','expired','cancelled')),
  owner_user_id     uuid references users(id) on delete set null,
  currency          text not null default 'BRL',
  discount_amount   numeric(14,2) not null default 0 check (discount_amount >= 0),
  subtotal_amount   numeric(14,2) not null default 0 check (subtotal_amount >= 0),
  total_amount      numeric(14,2) not null default 0 check (total_amount >= 0),
  notes             text,
  valid_until       date,
  sent_at           timestamptz,
  decided_at        timestamptz,
  decided_by_user_id uuid references users(id) on delete set null,
  rejection_reason  text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, number)
);
create index idx_quotes_org_status on quotes(organization_id, status);
create index idx_quotes_customer on quotes(customer_id);
create trigger trg_quotes_updated_at before update on quotes
  for each row execute function set_updated_at();

create table quote_items (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  quote_id          uuid not null references quotes(id) on delete cascade,
  position          int not null default 0,
  description       text not null,
  quantity          numeric(14,3) not null default 1 check (quantity > 0),
  unit_price        numeric(14,2) not null default 0 check (unit_price >= 0),
  line_total        numeric(14,2) not null default 0 check (line_total >= 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_quote_items_quote on quote_items(quote_id);
create trigger trg_quote_items_updated_at before update on quote_items
  for each row execute function set_updated_at();

-- The work object created after a quote is approved. One concept, adaptable label
-- per client (order / service / project) via work_orders.kind — no duplicate tables.
create table work_orders (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  number            text not null,
  kind              text not null default 'service' check (kind in ('order','service','project')),
  customer_id       uuid not null references customers(id) on delete restrict,
  quote_id          uuid references quotes(id) on delete set null,
  status            text not null default 'open'
                      check (status in ('open','in_progress','blocked','done','cancelled')),
  owner_user_id     uuid references users(id) on delete set null,
  title             text not null,
  description       text,
  total_amount      numeric(14,2) not null default 0 check (total_amount >= 0),
  currency          text not null default 'BRL',
  started_at        timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, number)
);
create index idx_work_orders_org_status on work_orders(organization_id, status);
create index idx_work_orders_customer on work_orders(customer_id);
create index idx_work_orders_quote on work_orders(quote_id);
create trigger trg_work_orders_updated_at before update on work_orders
  for each row execute function set_updated_at();
