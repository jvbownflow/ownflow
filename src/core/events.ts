// server-only: this module must never be imported by a client component.
import type { Queryable } from "./db";

/**
 * Domain events are appended to the outbox in the SAME transaction as the state
 * change that produced them. The automation dispatcher consumes them
 * asynchronously. A screen refresh is never what makes an automation happen.
 */
export interface DomainEventInput {
  organizationId: string;
  type: string; // e.g. "quote.approved"
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown>;
}

export async function appendDomainEvent(
  tx: Queryable,
  event: DomainEventInput,
): Promise<string> {
  const res = await tx.query<{ id: string }>(
    `insert into domain_events (organization_id, type, entity_type, entity_id, payload)
     values ($1, $2, $3, $4, $5) returning id`,
    [
      event.organizationId,
      event.type,
      event.entityType,
      event.entityId,
      event.payload ?? {},
    ],
  );
  return res.rows[0]!.id;
}

export interface AuditInput {
  organizationId: string;
  actorUserId: string | null;
  actorKind?: "user" | "system" | "automation";
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  data?: Record<string, unknown>;
}

export async function appendAudit(tx: Queryable, input: AuditInput): Promise<void> {
  await tx.query(
    `insert into audit_events
       (organization_id, actor_user_id, actor_kind, entity_type, entity_id, action, summary, data)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      input.organizationId,
      input.actorUserId,
      input.actorKind ?? "user",
      input.entityType,
      input.entityId,
      input.action,
      input.summary,
      input.data ?? {},
    ],
  );
}
