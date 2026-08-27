import Link from "next/link";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const ctx = await getActorContext();

  const [entries, totals] = await Promise.all([
    ctx.db.query<{
      id: string; direction: string; status: string; description: string; amount: string;
      paid_amount: string; due_date: string; customer_name: string | null; source_type: string | null;
    }>(
      `select f.id, f.direction, f.status, f.description, f.amount, f.paid_amount, f.due_date,
              c.name as customer_name, f.source_type
         from finance_entries f left join customers c on c.id = f.customer_id
        where f.organization_id = $1 order by f.due_date asc`,
      [ctx.organizationId],
    ),
    ctx.db.query<{ inflow_pending: string; outflow_pending: string; inflow_paid: string }>(
      `select
         coalesce(sum(amount - paid_amount) filter (where direction='inflow' and status <> 'paid' and status <> 'cancelled'),0)::text as inflow_pending,
         coalesce(sum(amount - paid_amount) filter (where direction='outflow' and status <> 'paid' and status <> 'cancelled'),0)::text as outflow_pending,
         coalesce(sum(paid_amount) filter (where direction='inflow'),0)::text as inflow_paid
       from finance_entries where organization_id = $1`,
      [ctx.organizationId],
    ),
  ]);

  const t = totals.rows[0]!;
  const projectedBalance = Number(t.inflow_pending) - Number(t.outflow_pending);

  return (
    <>
      <PageHeader
        title="Financeiro"
        description="Gerencial / operacional — não fiscal, não contábil."
        action={can(ctx.role, "create") ? <LinkButton href="/finance/new">Novo lançamento</LinkButton> : undefined}
      />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Card className="px-4 py-3"><div className="text-xs text-ink-muted">A receber</div><div className="text-lg font-semibold text-positive mt-1">{formatBRL(t.inflow_pending)}</div></Card>
        <Card className="px-4 py-3"><div className="text-xs text-ink-muted">A pagar</div><div className="text-lg font-semibold text-critical mt-1">{formatBRL(t.outflow_pending)}</div></Card>
        <Card className="px-4 py-3"><div className="text-xs text-ink-muted">Saldo projetado</div><div className="text-lg font-semibold mt-1">{formatBRL(projectedBalance)}</div></Card>
        <Card className="px-4 py-3"><div className="text-xs text-ink-muted">Recebido (total)</div><div className="text-lg font-semibold mt-1">{formatBRL(t.inflow_paid)}</div></Card>
      </div>

      <Card>
        {entries.rows.length === 0 ? <EmptyState title="Nenhum lançamento" /> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Descrição</th>
                <th className="px-4 py-2 font-medium">Cliente</th>
                <th className="px-4 py-2 font-medium">Origem</th>
                <th className="px-4 py-2 font-medium">Vencimento</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {entries.rows.map((e) => (
                <tr key={e.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2">
                    <Link href={`/finance/${e.id}`} className="text-brand hover:underline font-medium">
                      {e.description}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-ink-muted">{e.customer_name ?? "—"}</td>
                  <td className="px-4 py-2 text-ink-subtle text-xs">{e.source_type ?? "manual"}</td>
                  <td className="px-4 py-2 text-ink-muted">{formatDate(e.due_date)}</td>
                  <td className="px-4 py-2"><StatusBadge status={e.status} /></td>
                  <td className={`px-4 py-2 text-right tabular-nums ${e.direction === "outflow" ? "text-critical" : "text-positive"}`}>
                    {e.direction === "outflow" ? "− " : "+ "}{formatBRL(e.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
