import Link from "next/link";
import { notFound } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getQuote } from "@/modules/sales/quotes.service";
import { Card, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";
import { DecisionControls } from "./decision-controls";

export const dynamic = "force-dynamic";

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  const data = await getQuote(ctx, id);
  if (!data) notFound();
  const { quote, items } = data;

  // Downstream operational objects produced from this quote.
  const [workOrders, tasks, receivables, messages] = await Promise.all([
    ctx.db.query<{ id: string; number: string; status: string; title: string }>(
      "select id, number, status, title from work_orders where organization_id = $1 and quote_id = $2",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; title: string; status: string; due_at: string | null }>(
      "select id, title, status, due_at from tasks where organization_id = $1 and quote_id = $2",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; description: string; amount: string; status: string; due_date: string }>(
      "select id, description, amount, status, due_date from finance_entries where organization_id = $1 and source_type = 'quote' and source_id = $2",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; body: string; status: string; simulated: boolean; created_at: string }>(
      `select m.id, m.body, m.status, m.simulated, m.created_at
         from comm_messages m
        where m.organization_id = $1 and m.source_type = 'automation'
          and m.conversation_id in (
            select id from comm_conversations where organization_id = $1 and customer_id = $2
          )
        order by m.created_at desc limit 5`,
      [ctx.organizationId, quote.customer_id],
    ),
  ]);

  const canApprove = can(ctx.role, "approve") && ["draft", "sent"].includes(quote.status);
  const canEdit = can(ctx.role, "update") && quote.status === "draft";

  return (
    <>
      <PageHeader
        title={`Orçamento ${quote.number}`}
        description={`Cliente: ${quote.customer_name}`}
        action={
          <div className="flex items-center gap-2">
            {canEdit ? (
              <Link
                href={`/quotes/${quote.id}/edit`}
                className="inline-flex items-center rounded-sm border border-border-strong px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted"
              >
                Editar
              </Link>
            ) : null}
            {canApprove ? <DecisionControls quoteId={quote.id} /> : <StatusBadge status={quote.status} />}
          </div>
        }
      />

      <Card className="mb-6">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-muted border-b border-border">
              <th className="px-4 py-2 font-medium">Item</th>
              <th className="px-4 py-2 font-medium text-right">Qtd</th>
              <th className="px-4 py-2 font-medium text-right">Unitário</th>
              <th className="px-4 py-2 font-medium text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 text-ink">{it.description}</td>
                <td className="px-4 py-2 text-right tabular-nums">{it.quantity}</td>
                <td className="px-4 py-2 text-right tabular-nums">{formatBRL(it.unit_price)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{formatBRL(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="px-4 py-1.5 text-right text-ink-muted">Subtotal</td>
              <td className="px-4 py-1.5 text-right tabular-nums">{formatBRL(quote.subtotal_amount)}</td>
            </tr>
            <tr>
              <td colSpan={3} className="px-4 py-1.5 text-right text-ink-muted">Desconto</td>
              <td className="px-4 py-1.5 text-right tabular-nums">− {formatBRL(quote.discount_amount)}</td>
            </tr>
            <tr className="border-t border-border">
              <td colSpan={3} className="px-4 py-2 text-right font-semibold text-ink">Total</td>
              <td className="px-4 py-2 text-right font-semibold tabular-nums">{formatBRL(quote.total_amount)}</td>
            </tr>
          </tfoot>
        </table>
      </Card>

      <h2 className="text-sm font-semibold text-ink mb-2">Operação gerada</h2>
      <div className="grid md:grid-cols-2 gap-4">
        <Panel title="Serviços">
          {workOrders.rows.length === 0 ? <Muted>Nenhum serviço gerado.</Muted> : workOrders.rows.map((w) => (
            <Row key={w.id}>
              <Link href={`/work-orders/${w.id}`} className="text-brand hover:underline">{w.number}</Link>
              <span className="text-ink-muted">{w.title}</span>
              <StatusBadge status={w.status} />
            </Row>
          ))}
        </Panel>
        <Panel title="Tarefas">
          {tasks.rows.length === 0 ? <Muted>Nenhuma tarefa gerada.</Muted> : tasks.rows.map((t) => (
            <Row key={t.id}>
              <span className="text-ink">{t.title}</span>
              <span className="text-ink-muted text-xs">{formatDate(t.due_at)}</span>
              <StatusBadge status={t.status} />
            </Row>
          ))}
        </Panel>
        <Panel title="Financeiro">
          {receivables.rows.length === 0 ? <Muted>Nenhum recebível gerado.</Muted> : receivables.rows.map((r) => (
            <Row key={r.id}>
              <span className="text-ink">{r.description}</span>
              <span className="tabular-nums">{formatBRL(r.amount)}</span>
              <StatusBadge status={r.status} />
            </Row>
          ))}
        </Panel>
        <Panel title="Comunicação">
          {messages.rows.length === 0 ? <Muted>Nenhuma comunicação enviada.</Muted> : messages.rows.map((m) => (
            <div key={m.id} className="px-3 py-2 text-sm border-b border-border last:border-0">
              <p className="text-ink">{m.body}</p>
              <p className="text-xs text-ink-subtle mt-1">
                {m.status}{m.simulated ? " · simulado (dev)" : ""} · {formatDate(m.created_at)}
              </p>
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <div className="px-3 py-2 border-b border-border text-xs font-semibold text-ink-muted uppercase tracking-wide">
        {title}
      </div>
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
