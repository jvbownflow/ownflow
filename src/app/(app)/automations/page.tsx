import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listRules, listRuns } from "@/modules/automation/rules.service";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import Link from "next/link";
import { RuleToggle } from "./rule-toggle";

export const dynamic = "force-dynamic";

export default async function AutomationsPage() {
  const ctx = await getActorContext();
  const canManage = can(ctx.role, "manage");
  const [rules, runs] = await Promise.all([listRules(ctx), listRuns(ctx)]);

  return (
    <>
      <PageHeader
        title="Automações"
        description="Gatilho → Condições → Ações. Execução rastreável e idempotente."
        action={canManage ? <LinkButton href="/automations/new">Nova automação</LinkButton> : undefined}
      />

      <h2 className="text-sm font-semibold text-ink mb-2">Regras</h2>
      <Card className="mb-8">
        {rules.length === 0 ? (
          <EmptyState title="Nenhuma regra configurada" hint={canManage ? "Crie a primeira automação." : undefined} />
        ) : (
          <ul className="divide-y divide-border">
            {rules.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-ink">{r.name}</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.is_enabled ? "sent" : "cancelled"} />
                    {canManage ? (
                      <Link href={`/automations/${r.id}/edit`} className="text-xs text-brand hover:underline">
                        Editar
                      </Link>
                    ) : null}
                    {canManage ? <RuleToggle ruleId={r.id} enabled={r.is_enabled} /> : null}
                  </div>
                </div>
                {r.description ? <p className="text-sm text-ink-muted mt-1">{r.description}</p> : null}
                <p className="text-xs text-ink-subtle mt-1.5">
                  <span className="font-mono">{r.trigger_event}</span>
                  {r.conditions.length ? ` (${r.conditions.length} condição${r.conditions.length > 1 ? "ões" : ""})` : ""}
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
        {runs.length === 0 ? (
          <EmptyState title="Nenhuma execução ainda" hint="Aprove um orçamento para acionar a automação." />
        ) : (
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
