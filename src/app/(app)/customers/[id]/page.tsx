import Link from "next/link";
import { notFound } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getCustomer } from "@/modules/customers/service";
import { Card, LinkButton, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";
import { NoteForm } from "./note-form";

export const dynamic = "force-dynamic";

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  const customer = await getCustomer(ctx, id);
  if (!customer) notFound();

  const [contacts, opps, quotes, workOrders, tasks, finance, timeline, noteRows] = await Promise.all([
    ctx.db.query<{ id: string; name: string; role_title: string | null; email: string | null; phone: string | null }>(
      "select id, name, role_title, email, phone from contacts where organization_id = $1 and customer_id = $2 order by is_primary desc",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; title: string; stage: string; estimated_value: string }>(
      "select id, title, stage, estimated_value from opportunities where organization_id = $1 and customer_id = $2 order by created_at desc",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; number: string; status: string; total_amount: string }>(
      "select id, number, status, total_amount from quotes where organization_id = $1 and customer_id = $2 order by created_at desc",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; number: string; status: string }>(
      "select id, number, status from work_orders where organization_id = $1 and customer_id = $2 order by created_at desc",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; title: string; status: string; due_at: string | null }>(
      "select id, title, status, due_at from tasks where organization_id = $1 and customer_id = $2 order by due_at asc nulls last",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; description: string; amount: string; status: string; direction: string; due_date: string }>(
      "select id, description, amount, status, direction, due_date from finance_entries where organization_id = $1 and customer_id = $2 order by due_date asc",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; summary: string; created_at: string; actor_kind: string }>(
      "select id, summary, created_at, actor_kind from audit_events where organization_id = $1 and entity_id = $2 order by created_at desc limit 20",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; content: string; created_at: string; author: string | null }>(
      `select a.id, a.content, a.created_at, u.full_name as author
         from activities a left join users u on u.id = a.actor_user_id
        where a.organization_id = $1 and a.customer_id = $2
        order by a.created_at desc limit 30`,
      [ctx.organizationId, id],
    ),
  ]);

  return (
    <>
      <PageHeader
        title={customer.name}
        description={customer.email ?? customer.phone ?? undefined}
        action={
          <div className="flex items-center gap-2">
            <StatusBadge status={customer.status} />
            {can(ctx.role, "update") ? (
              <LinkButton href={`/customers/${id}/edit`} variant="secondary">
                Editar
              </LinkButton>
            ) : null}
          </div>
        }
      />
      <div className="grid md:grid-cols-2 gap-4">
        <Section title="Contatos">
          {contacts.rows.length === 0 ? <Muted>Sem contatos.</Muted> : contacts.rows.map((c) => (
            <Row key={c.id}><span className="text-ink">{c.name}</span><span className="text-ink-muted text-xs">{c.role_title ?? c.email ?? c.phone}</span></Row>
          ))}
        </Section>
        <Section title="Comercial">
          {opps.rows.length === 0 ? <Muted>Sem oportunidades.</Muted> : opps.rows.map((o) => (
            <Row key={o.id}><span className="text-ink">{o.title}</span><StatusBadge status={o.stage} /><span className="tabular-nums">{formatBRL(o.estimated_value)}</span></Row>
          ))}
        </Section>
        <Section title="Orçamentos">
          {quotes.rows.length === 0 ? <Muted>Sem orçamentos.</Muted> : quotes.rows.map((q) => (
            <Row key={q.id}><Link href={`/quotes/${q.id}`} className="text-brand hover:underline">{q.number}</Link><StatusBadge status={q.status} /><span className="tabular-nums">{formatBRL(q.total_amount)}</span></Row>
          ))}
        </Section>
        <Section title="Serviços">
          {workOrders.rows.length === 0 ? <Muted>Sem serviços.</Muted> : workOrders.rows.map((w) => (
            <Row key={w.id}><Link href={`/work-orders/${w.id}`} className="text-brand hover:underline">{w.number}</Link><StatusBadge status={w.status} /></Row>
          ))}
        </Section>
        <Section title="Tarefas">
          {tasks.rows.length === 0 ? <Muted>Sem tarefas.</Muted> : tasks.rows.map((t) => (
            <Row key={t.id}><span className="text-ink">{t.title}</span><span className="text-ink-muted text-xs">{formatDate(t.due_at)}</span><StatusBadge status={t.status} /></Row>
          ))}
        </Section>
        <Section title="Financeiro">
          {finance.rows.length === 0 ? <Muted>Sem lançamentos.</Muted> : finance.rows.map((f) => (
            <Row key={f.id}><span className="text-ink">{f.description}</span><span className="tabular-nums">{f.direction === "outflow" ? "− " : ""}{formatBRL(f.amount)}</span><StatusBadge status={f.status} /></Row>
          ))}
        </Section>
      </div>

      <h2 className="text-sm font-semibold text-ink mt-8 mb-2">Notas</h2>
      <Card>
        {can(ctx.role, "create") ? <NoteForm customerId={id} /> : null}
        {noteRows.rows.length === 0 ? (
          <Muted>Sem notas.</Muted>
        ) : (
          <ul className="divide-y divide-border">
            {noteRows.rows.map((n) => (
              <li key={n.id} className="px-4 py-2.5 text-sm">
                <p className="text-ink whitespace-pre-wrap">{n.content}</p>
                <p className="text-xs text-ink-subtle mt-1">
                  {n.author ?? "—"} · {formatDate(n.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <h2 className="text-sm font-semibold text-ink mt-8 mb-2">Linha do tempo</h2>
      <Card>
        {timeline.rows.length === 0 ? <Muted>Sem eventos.</Muted> : (
          <ul className="divide-y divide-border">
            {timeline.rows.map((e) => (
              <li key={e.id} className="px-4 py-2 flex items-center justify-between gap-3 text-sm">
                <span className="text-ink">{e.actor_kind === "automation" ? "⚙ " : ""}{e.summary}</span>
                <span className="text-ink-subtle text-xs">{formatDate(e.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <div className="px-3 py-2 border-b border-border text-xs font-semibold text-ink-muted uppercase tracking-wide">{title}</div>
      <div>{children}</div>
    </Card>
  );
}
function Row({ children }: { children: React.ReactNode }) {
  return <div className="px-3 py-2 flex items-center justify-between gap-3 text-sm border-b border-border last:border-0">{children}</div>;
}
function Muted({ children }: { children: React.ReactNode }) {
  return <div className="px-3 py-3 text-sm text-ink-muted">{children}</div>;
}
