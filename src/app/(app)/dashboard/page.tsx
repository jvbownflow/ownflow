import { getActorContext } from "@/core/session";
import { getDashboardSummary, getRecentActivity } from "@/modules/dashboard/queries";
import { Card, PageHeader, formatBRL, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

function Metric({ label, value, tone }: { label: string; value: string; tone?: "critical" | "positive" }) {
  const color = tone === "critical" ? "text-critical" : tone === "positive" ? "text-positive" : "text-ink";
  return (
    <Card className="px-4 py-3">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className={`text-xl font-semibold mt-1 ${color}`}>{value}</div>
    </Card>
  );
}

export default async function DashboardPage() {
  const ctx = await getActorContext();
  const [s, activity] = await Promise.all([getDashboardSummary(ctx), getRecentActivity(ctx)]);

  return (
    <>
      <PageHeader title="Painel" description="Situação operacional em tempo real." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Metric label="Oportunidades abertas" value={String(s.openOpportunities)} />
        <Metric label="Pipeline estimado" value={formatBRL(s.pipelineValue)} />
        <Metric label="Orçamentos aguardando" value={String(s.quotesAwaiting)} />
        <Metric label="Aprovados (30d)" value={String(s.approvedQuotes30d)} tone="positive" />
        <Metric label="Serviços em aberto" value={String(s.openWorkOrders)} />
        <Metric label="Tarefas em aberto" value={String(s.tasksOpen)} />
        <Metric
          label="Tarefas atrasadas"
          value={String(s.tasksOverdue)}
          tone={s.tasksOverdue > 0 ? "critical" : undefined}
        />
        <Metric label="A receber (pendente)" value={formatBRL(s.receivablesPending)} />
        <Metric label="Recebido (30d)" value={formatBRL(s.receivablesReceived30d)} tone="positive" />
      </div>

      <h2 className="text-sm font-semibold text-ink mt-8 mb-3">Atividade recente</h2>
      <Card>
        {activity.length === 0 ? (
          <div className="px-4 py-8 text-center text-ink-muted text-sm">Nenhuma atividade ainda.</div>
        ) : (
          <ul className="divide-y divide-border">
            {activity.map((a) => (
              <li key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-4 text-sm">
                <span className="text-ink">
                  {a.actor_kind === "automation" ? "⚙ " : ""}
                  {a.summary}
                </span>
                <span className="text-ink-subtle text-xs whitespace-nowrap">{formatDate(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
