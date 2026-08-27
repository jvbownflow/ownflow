import Link from "next/link";
import { notFound } from "next/navigation";
import { getActorContext } from "@/core/session";
import { Card, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function WorkOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  const wo = (
    await ctx.db.query<{
      id: string; number: string; kind: string; status: string; title: string; description: string | null;
      total_amount: string; customer_id: string; customer_name: string; quote_id: string | null; quote_number: string | null;
    }>(
      `select w.id, w.number, w.kind, w.status, w.title, w.description, w.total_amount,
              w.customer_id, c.name as customer_name, w.quote_id, q.number as quote_number
         from work_orders w
         join customers c on c.id = w.customer_id
         left join quotes q on q.id = w.quote_id
        where w.organization_id = $1 and w.id = $2`,
      [ctx.organizationId, id],
    )
  ).rows[0];
  if (!wo) notFound();

  const tasks = (
    await ctx.db.query<{ id: string; title: string; status: string; due_at: string | null }>(
      "select id, title, status, due_at from tasks where organization_id = $1 and work_order_id = $2 order by due_at asc nulls last",
      [ctx.organizationId, id],
    )
  ).rows;

  return (
    <>
      <PageHeader
        title={`${wo.number} · ${wo.title}`}
        description={`Cliente: ${wo.customer_name}${wo.quote_number ? ` · Origem: orçamento ${wo.quote_number}` : ""}`}
        action={<StatusBadge status={wo.status} />}
      />
      <Card className="px-4 py-3 mb-6">
        <dl className="grid grid-cols-3 gap-4 text-sm">
          <div><dt className="text-ink-muted text-xs">Tipo</dt><dd className="text-ink">{wo.kind}</dd></div>
          <div><dt className="text-ink-muted text-xs">Valor</dt><dd className="text-ink tabular-nums">{formatBRL(wo.total_amount)}</dd></div>
          <div>
            <dt className="text-ink-muted text-xs">Orçamento</dt>
            <dd>{wo.quote_id ? <Link href={`/quotes/${wo.quote_id}`} className="text-brand hover:underline">{wo.quote_number}</Link> : "—"}</dd>
          </div>
        </dl>
      </Card>

      <h2 className="text-sm font-semibold text-ink mb-2">Tarefas</h2>
      <Card>
        {tasks.length === 0 ? <div className="px-4 py-6 text-sm text-ink-muted">Sem tarefas.</div> : (
          <ul className="divide-y divide-border">
            {tasks.map((t) => (
              <li key={t.id} className="px-4 py-2 flex items-center justify-between gap-3 text-sm">
                <span className="text-ink">{t.title}</span>
                <span className="flex items-center gap-3">
                  <span className="text-ink-subtle text-xs">{formatDate(t.due_at)}</span>
                  <StatusBadge status={t.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
