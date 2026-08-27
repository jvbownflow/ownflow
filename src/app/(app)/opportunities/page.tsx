import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listOpportunities } from "@/modules/crm/opportunities.service";
import { Card, EmptyState, PageHeader, formatBRL } from "@/components/ui";
import { StageControl } from "./stage-control";

export const dynamic = "force-dynamic";

const STAGES = [
  { key: "qualification", label: "Qualificação" },
  { key: "proposal", label: "Proposta" },
  { key: "negotiation", label: "Negociação" },
  { key: "won", label: "Ganhos" },
  { key: "lost", label: "Perdidos" },
] as const;

export default async function OpportunitiesPage() {
  const ctx = await getActorContext();
  const rows = await listOpportunities(ctx);
  const canUpdate = can(ctx.role, "update");

  if (rows.length === 0) {
    return (
      <>
        <PageHeader title="Comercial" />
        <Card>
          <EmptyState title="Nenhuma oportunidade" hint="As oportunidades vêm do cadastro de clientes e do CRM." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Comercial" description="Pipeline por estágio. Mover uma oportunidade é uma ação de domínio." />
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-start">
        {STAGES.map(({ key, label }) => {
          const items = rows.filter((r) => r.stage === key);
          const total = items.reduce((s, i) => s + Number(i.estimated_value), 0);
          return (
            <Card key={key} className="p-3">
              <div className="text-xs font-semibold text-ink-muted uppercase">{label}</div>
              <div className="text-sm text-ink-subtle mb-2">{formatBRL(total)}</div>
              <div className="space-y-2">
                {items.map((i) => (
                  <div key={i.id} className="rounded-sm border border-border p-2">
                    <div className="text-sm text-ink font-medium">{i.title}</div>
                    <div className="text-xs text-ink-muted">{i.customer_name}</div>
                    <div className="text-xs tabular-nums mt-1">{formatBRL(i.estimated_value)}</div>
                    {i.next_step ? <div className="text-xs text-ink-subtle mt-1">→ {i.next_step}</div> : null}
                    {i.lost_reason ? <div className="text-xs text-critical mt-1">{i.lost_reason}</div> : null}
                    {canUpdate ? <StageControl opportunityId={i.id} stage={i.stage} /> : null}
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
