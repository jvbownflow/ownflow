import Link from "next/link";
import { notFound } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getOpportunity } from "@/modules/crm/opportunities.service";
import { Card, LinkButton, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";
import { OpportunityNoteForm } from "./note-form";

export const dynamic = "force-dynamic";

const STAGE_LABELS: Record<string, string> = {
  qualification: "Qualificação",
  proposal: "Proposta",
  negotiation: "Negociação",
  won: "Ganha",
  lost: "Perdida",
};

export default async function OpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  const opportunity = await getOpportunity(ctx, id);
  if (!opportunity) notFound();

  const [quotes, noteRows, timeline] = await Promise.all([
    ctx.db.query<{ id: string; number: string; status: string; total_amount: string }>(
      "select id, number, status, total_amount from quotes where organization_id = $1 and opportunity_id = $2 order by created_at desc",
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; content: string; created_at: string; author: string | null }>(
      `select a.id, a.content, a.created_at, u.full_name as author
         from activities a left join users u on u.id = a.actor_user_id
        where a.organization_id = $1 and a.opportunity_id = $2 and a.kind = 'note'
        order by a.created_at desc limit 30`,
      [ctx.organizationId, id],
    ),
    ctx.db.query<{ id: string; summary: string; created_at: string; actor_kind: string }>(
      "select id, summary, created_at, actor_kind from audit_events where organization_id = $1 and entity_id = $2 order by created_at desc limit 20",
      [ctx.organizationId, id],
    ),
  ]);

  return (
    <>
      <PageHeader
        title={opportunity.title}
        description={`Cliente: ${opportunity.customer_name}`}
        action={
          <div className="flex items-center gap-2">
            <StatusBadge status={opportunity.stage} />
            {can(ctx.role, "create") && opportunity.status === "open" ? (
              <LinkButton href={`/quotes/new?opportunityId=${id}`} variant="secondary">
                Converter em orçamento
              </LinkButton>
            ) : null}
          </div>
        }
      />
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <div className="px-3 py-2 border-b border-border text-xs font-semibold text-ink-muted uppercase tracking-wide">
            Resumo
          </div>
          <div className="px-3 py-2 space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-ink-muted">Estágio</span><span>{STAGE_LABELS[opportunity.stage] ?? opportunity.stage}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Valor estimado</span><span className="tabular-nums">{formatBRL(opportunity.estimated_value)}</span></div>
            {opportunity.next_step ? <div className="flex justify-between"><span className="text-ink-muted">Próximo passo</span><span>{opportunity.next_step}</span></div> : null}
            {opportunity.lost_reason ? <div className="flex justify-between"><span className="text-ink-muted">Motivo da perda</span><span className="text-critical">{opportunity.lost_reason}</span></div> : null}
            {opportunity.closed_at ? <div className="flex justify-between"><span className="text-ink-muted">Fechada em</span><span>{formatDate(opportunity.closed_at)}</span></div> : null}
            <div className="flex justify-between"><span className="text-ink-muted">Cliente</span><Link href={`/customers/${opportunity.customer_id}`} className="text-brand hover:underline">{opportunity.customer_name}</Link></div>
          </div>
        </Card>
        <Card>
          <div className="px-3 py-2 border-b border-border text-xs font-semibold text-ink-muted uppercase tracking-wide">
            Orçamentos
          </div>
          {quotes.rows.length === 0 ? (
            <div className="px-3 py-3 text-sm text-ink-muted">Sem orçamentos.</div>
          ) : (
            quotes.rows.map((q) => (
              <div key={q.id} className="px-3 py-2 flex items-center justify-between gap-3 text-sm border-b border-border last:border-0">
                <Link href={`/quotes/${q.id}`} className="text-brand hover:underline">{q.number}</Link>
                <StatusBadge status={q.status} />
                <span className="tabular-nums">{formatBRL(q.total_amount)}</span>
              </div>
            ))
          )}
        </Card>
      </div>

      <h2 className="text-sm font-semibold text-ink mt-8 mb-2">Notas</h2>
      <Card>
        {can(ctx.role, "create") ? <OpportunityNoteForm opportunityId={id} /> : null}
        {noteRows.rows.length === 0 ? (
          <div className="px-3 py-3 text-sm text-ink-muted">Sem notas.</div>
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
        {timeline.rows.length === 0 ? (
          <div className="px-3 py-3 text-sm text-ink-muted">Sem eventos.</div>
        ) : (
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
