import { getActorContext } from "@/core/session";
import { Card, EmptyState, PageHeader, formatBRL } from "@/components/ui";

export const dynamic = "force-dynamic";

const STAGES = ["qualification", "proposal", "negotiation", "won", "lost"] as const;

export default async function OpportunitiesPage() {
  const ctx = await getActorContext();
  const rows = (
    await ctx.db.query<{ id: string; title: string; stage: string; status: string; estimated_value: string; customer_name: string; next_step: string | null }>(
      `select o.id, o.title, o.stage, o.status, o.estimated_value, o.next_step, c.name as customer_name
         from opportunities o join customers c on c.id = o.customer_id
        where o.organization_id = $1 order by o.created_at desc`,
      [ctx.organizationId],
    )
  ).rows;

  if (rows.length === 0) {
    return (<><PageHeader title="Comercial" /><Card><EmptyState title="Nenhuma oportunidade" /></Card></>);
  }

  return (
    <>
      <PageHeader title="Comercial" description="Pipeline por estágio." />
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {STAGES.map((stage) => {
          const items = rows.filter((r) => r.stage === stage);
          const total = items.reduce((s, i) => s + Number(i.estimated_value), 0);
          return (
            <Card key={stage} className="p-3">
              <div className="text-xs font-semibold text-ink-muted uppercase">{stage}</div>
              <div className="text-sm text-ink-subtle mb-2">{formatBRL(total)}</div>
              <div className="space-y-2">
                {items.map((i) => (
                  <div key={i.id} className="rounded-sm border border-border p-2">
                    <div className="text-sm text-ink font-medium">{i.title}</div>
                    <div className="text-xs text-ink-muted">{i.customer_name}</div>
                    <div className="text-xs tabular-nums mt-1">{formatBRL(i.estimated_value)}</div>
                    {i.next_step ? <div className="text-xs text-ink-subtle mt-1">→ {i.next_step}</div> : null}
                  </div>
                ))}
                {items.length === 0 ? <div className="text-xs text-ink-subtle">—</div> : null}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
