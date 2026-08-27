import Link from "next/link";
import { getActorContext } from "@/core/session";
import { Card, EmptyState, PageHeader, StatusBadge, formatBRL } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function WorkOrdersPage() {
  const ctx = await getActorContext();
  const rows = (
    await ctx.db.query<{ id: string; number: string; kind: string; status: string; title: string; total_amount: string; customer_name: string; created_at: string }>(
      `select w.id, w.number, w.kind, w.status, w.title, w.total_amount, c.name as customer_name, w.created_at
         from work_orders w join customers c on c.id = w.customer_id
        where w.organization_id = $1 order by w.created_at desc`,
      [ctx.organizationId],
    )
  ).rows;

  return (
    <>
      <PageHeader title="Serviços" description="Objeto operacional criado após a aprovação do orçamento." />
      <Card>
        {rows.length === 0 ? <EmptyState title="Nenhum serviço" hint="Aprove um orçamento para gerar um serviço." /> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Número</th>
                <th className="px-4 py-2 font-medium">Título</th>
                <th className="px-4 py-2 font-medium">Cliente</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id} className="border-b border-border last:border-0 hover:bg-surface-muted">
                  <td className="px-4 py-2"><Link href={`/work-orders/${w.id}`} className="text-brand hover:underline font-medium">{w.number}</Link></td>
                  <td className="px-4 py-2 text-ink">{w.title}</td>
                  <td className="px-4 py-2 text-ink-muted">{w.customer_name}</td>
                  <td className="px-4 py-2"><StatusBadge status={w.status} /></td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatBRL(w.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
