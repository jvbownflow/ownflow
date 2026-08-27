import { getActorContext } from "@/core/session";
import { Card, EmptyState, PageHeader, StatusBadge, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AutomationsPage() {
  const ctx = await getActorContext();

  const rules = (
    await ctx.db.query<{
      id: string; name: string; description: string | null; is_enabled: boolean;
      trigger_event: string; actions: { type: string }[];
    }>(
      "select id, name, description, is_enabled, trigger_event, actions from automation_rules where organization_id = $1 order by created_at asc",
      [ctx.organizationId],
    )
  ).rows;

  const runs = (
    await ctx.db.query<{
      id: string; status: string; error: string | null; created_at: string; rule_name: string; event_type: string;
    }>(
      `select r.id, r.status, r.error, r.created_at, ar.name as rule_name, de.type as event_type
         from automation_runs r
         join automation_rules ar on ar.id = r.rule_id
         join domain_events de on de.id = r.domain_event_id
        where r.organization_id = $1
        order by r.created_at desc limit 25`,
      [ctx.organizationId],
    )
  ).rows;

  return (
    <>
      <PageHeader title="Automações" description="Gatilho → Condições → Ações. Execução rastreável e idempotente." />

      <h2 className="text-sm font-semibold text-ink mb-2">Regras</h2>
      <Card className="mb-8">
        {rules.length === 0 ? <EmptyState title="Nenhuma regra configurada" /> : (
          <ul className="divide-y divide-border">
            {rules.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-ink">{r.name}</span>
                  <StatusBadge status={r.is_enabled ? "sent" : "cancelled"} />
                </div>
                {r.description ? <p className="text-sm text-ink-muted mt-1">{r.description}</p> : null}
                <p className="text-xs text-ink-subtle mt-1.5">
                  <span className="font-mono">{r.trigger_event}</span>
                  {" → "}
                  {r.actions.map((a) => a.type).join(", ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <h2 className="text-sm font-semibold text-ink mb-2">Execuções recentes</h2>
      <Card>
        {runs.length === 0 ? <EmptyState title="Nenhuma execução ainda" hint="Aprove um orçamento para acionar a automação." /> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Regra</th>
                <th className="px-4 py-2 font-medium">Evento</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Quando</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 text-ink">{r.rule_name}</td>
                  <td className="px-4 py-2 font-mono text-xs text-ink-muted">{r.event_type}</td>
                  <td className="px-4 py-2">
                    <StatusBadge status={r.status === "succeeded" ? "approved" : r.status === "failed" ? "rejected" : r.status} />
                    {r.error ? <span className="text-xs text-critical ml-2">{r.error}</span> : null}
                  </td>
                  <td className="px-4 py-2 text-ink-muted">{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
