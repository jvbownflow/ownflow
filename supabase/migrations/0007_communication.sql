-- OwnFlow — Communication Engine: provider-agnostic channels, conversations,
-- messages. WhatsApp is just one future provider; the domain asks to "send a
-- communication" and never branches on channel.

create table comm_channels (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  kind              text not null check (kind in ('whatsapp','email','sms','internal')),
  provider          text not null default 'dev',           -- 'dev' | 'whatsapp_cloud' | ...
  display_name      text not null,
  identity          text,                                  -- phone number / from-address
  is_active         boolean not null default true,
  config            jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger trg_comm_channels_updated_at before update on comm_channels
  for each row execute function set_updated_at();

create table comm_templates (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  key               text not null,
  channel_kind      text not null check (channel_kind in ('whatsapp','email','sms','internal')),
  body              text not null,                         -- supports {{variables}}
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (organization_id, key)
);
create trigger trg_comm_templates_updated_at before update on comm_templates
  for each row execute function set_updated_at();

create table comm_conversations (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  channel_id        uuid not null references comm_channels(id) on delete restrict,
  customer_id       uuid references customers(id) on delete set null,
  contact_id        uuid references contacts(id) on delete set null,
  external_ref      text,                                  -- provider thread id
  status            text not null default 'open' check (status in ('open','pending','closed')),
  assigned_user_id  uuid references users(id) on delete set null,
  last_message_at   timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_comm_conversations_org_status on comm_conversations(organization_id, status);
create index idx_comm_conversations_customer on comm_conversations(customer_id);
create trigger trg_comm_conversations_updated_at before update on comm_conversations
  for each row execute function set_updated_at();

create table comm_messages (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id) on delete cascade,
  conversation_id   uuid not null references comm_conversations(id) on delete cascade,
  direction         text not null check (direction in ('inbound','outbound')),
  body              text not null,
  template_key      text,
  status            text not null default 'queued'
                      check (status in ('queued','sent','delivered','read','failed','simulated')),
  provider_message_id text,
  simulated         boolean not null default false,        -- true when dev provider only
  error             text,
  sender_user_id    uuid references users(id) on delete set null,
  source_type       text,                                  -- automation / manual / inbound
  source_id         uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_comm_messages_conversation on comm_messages(conversation_id, created_at);
create trigger trg_comm_messages_updated_at before update on comm_messages
  for each row execute function set_updated_at();
