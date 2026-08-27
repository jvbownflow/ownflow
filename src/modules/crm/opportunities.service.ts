import "server-only";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit, appendDomainEvent } from "@/core/events";
import { runAutomationsForEvent } from "@/modules/automation/dispatcher";

export type Stage = "qualification" | "proposal" | "negotiation" | "won" | "lost";

export interface Opportunity {
  id: string;
  title: string;
  stage: Stage;
  status: "open" | "won" | "lost";
  customer_id: string;
  estimated_value: string;
  next_step: string | null;
  closed_at: string | null;
  lost_reason: string | null;
  created_at: string;
}

const STAGE_ORDER: Stage[] = ["qualification", "proposal", "negotiation", "won", "lost"];

export async function listOpportunities(
  ctx: ActorContext,
): Promise<(Opportunity & { customer_name: string })[]> {
  return (
    await ctx.db.query<Opportunity & { customer_name: string }>(
      `select o.id, o.title, o.stage, o.status, o.customer_id, o.estimated_value, o.next_step,
              o.closed_at, o.lost_reason, o.created_at, c.name as customer_name
         from opportunities o join customers c on c.id = o.customer_id
        where o.organization_id = $1
        order by o.created_at desc`,
      [ctx.organizationId],
    )
  ).rows;
}

/**
 * Move an opportunity to a new stage. This is a domain action: it reconciles
 * `status`, stamps `closed_at`, writes history and emits events
 * (`opportunity.stage_changed`, plus `opportunity.won` / `opportunity.lost`).
 */
export async function changeOpportunityStage(
  ctx: ActorContext,
  opportunityId: string,
  nextStage: Stage,
  lostReason?: string,
): Promise<Result<Opportunity>> {
  if (!can(ctx.role, "update")) {
    return err(new DomainError("forbidden", "Sem permissão para mover oportunidades."));
  }
  if (!STAGE_ORDER.includes(nextStage)) {
    return err(new DomainError("validation", "Estágio inválido."));
  }

  const outcome = await ctx.db.transaction(async (tx) => {
    const current = (
      await tx.query<Opportunity>(
        `select id, title, stage, status, customer_id, estimated_value, next_step, closed_at,
                lost_reason, created_at
           from opportunities where id = $1 and organization_id = $2 for update`,
        [opportunityId, ctx.organizationId],
      )
    ).rows[0];
    if (!current) return err(new DomainError("not_found", "Oportunidade não encontrada."));
    if (current.status !== "open") {
      return err(new DomainError("invalid_state", `Oportunidade já ${current.status === "won" ? "ganha" : "perdida"}.`));
    }
    if (current.stage === nextStage) return ok({ updated: current, events: [] as string[] });

    const status = nextStage === "won" ? "won" : nextStage === "lost" ? "lost" : "open";
    const updated = (
      await tx.query<Opportunity>(
        `update opportunities
            set stage = $3,
                status = $4,
                closed_at = case when $4 <> 'open' then now() else null end,
                lost_reason = case when $3 = 'lost' then $5 else null end
          where id = $1 and organization_id = $2
          returning id, title, stage, status, customer_id, estimated_value, next_step, closed_at,
                    lost_reason, created_at`,
        [opportunityId, ctx.organizationId, nextStage, status, lostReason ?? null],
      )
    ).rows[0]!;

    await tx.query(
      `insert into activities (organization_id, customer_id, opportunity_id, kind, content, actor_user_id)
       values ($1,$2,$3,'stage_change',$4,$5)`,
      [ctx.organizationId, updated.customer_id, opportunityId, `Estágio: ${current.stage} → ${nextStage}`, ctx.userId],
    );
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "opportunity",
      entityId: opportunityId,
      action: "stage_changed",
      summary: `Oportunidade "${updated.title}": ${current.stage} → ${nextStage}.`,
    });

    const events: string[] = [];
    events.push(
      await appendDomainEvent(tx, {
        organizationId: ctx.organizationId,
        type: "opportunity.stage_changed",
        entityType: "opportunity",
        entityId: opportunityId,
        payload: { from: current.stage, to: nextStage, customerId: updated.customer_id },
      }),
    );
    if (status !== "open") {
      events.push(
        await appendDomainEvent(tx, {
          organizationId: ctx.organizationId,
          type: `opportunity.${status}`,
          entityType: "opportunity",
          entityId: opportunityId,
          payload: {
            opportunityId,
            customerId: updated.customer_id,
            estimatedValue: updated.estimated_value,
          },
        }),
      );
    }
    return ok({ updated, events });
  });

  if (!outcome.ok) return outcome;
  for (const eventId of outcome.value.events) {
    await runAutomationsForEvent(ctx.organizationId, eventId);
  }
  return ok(outcome.value.updated);
}
