// server-only: this module must never be imported by a client component.
import { getDatabase } from "@/core/db";
import type { Queryable } from "@/core/db";
import { appendAudit } from "@/core/events";
import { executeAction, type ActionSpec } from "./actions";

interface DomainEventRow {
  id: string;
  organization_id: string;
  type: string;
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
}

interface RuleRow {
  id: string;
  name: string;
  conditions: ConditionSpec[];
  actions: ActionSpec[];
}

export interface ConditionSpec {
  field: string;
  op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte";
  value: unknown;
}

function evalCondition(c: ConditionSpec, payload: Record<string, unknown>): boolean {
  const actual = payload[c.field];
  const a = typeof actual === "string" && !Number.isNaN(Number(actual)) ? Number(actual) : actual;
  const b = typeof c.value === "string" && !Number.isNaN(Number(c.value)) ? Number(c.value) : c.value;
  switch (c.op) {
    case "eq": return a === b;
    case "neq": return a !== b;
    case "gt": return typeof a === "number" && typeof b === "number" && a > b;
    case "gte": return typeof a === "number" && typeof b === "number" && a >= b;
    case "lt": return typeof a === "number" && typeof b === "number" && a < b;
    case "lte": return typeof a === "number" && typeof b === "number" && a <= b;
    default: return false;
  }
}

/**
 * Process one domain event: run every enabled rule whose trigger matches.
 * Idempotent per (rule, event) via the automation_runs unique constraint, so
 * re-dispatching the same event never duplicates side effects.
 */
export async function runAutomationsForEvent(
  organizationId: string,
  domainEventId: string,
): Promise<void> {
  const db = getDatabase();

  const event = (
    await db.query<DomainEventRow>(
      `select id, organization_id, type, entity_type, entity_id, payload
         from domain_events where id = $1 and organization_id = $2`,
      [domainEventId, organizationId],
    )
  ).rows[0];
  if (!event) return;

  const rules = (
    await db.query<RuleRow>(
      `select id, name, conditions, actions
         from automation_rules
        where organization_id = $1 and trigger_event = $2 and is_enabled = true`,
      [organizationId, event.type],
    )
  ).rows;

  for (const rule of rules) {
    await runRule(db, event, rule);
  }

  await db.query("update domain_events set processed_at = now() where id = $1", [domainEventId]);
}

async function runRule(db: Queryable & { transaction?: unknown }, event: DomainEventRow, rule: RuleRow) {
  const database = getDatabase();

  // Claim the run row (idempotency guard).
  const claim = await database.query<{ id: string }>(
    `insert into automation_runs (organization_id, rule_id, domain_event_id, status, attempts, started_at)
     values ($1,$2,$3,'running',1, now())
     on conflict (rule_id, domain_event_id) do nothing
     returning id`,
    [event.organization_id, rule.id, event.id],
  );
  if (claim.rows.length === 0) return; // already handled

  const runId = claim.rows[0]!.id;
  const conditionsPass = (rule.conditions ?? []).every((c) => evalCondition(c, event.payload));

  if (!conditionsPass) {
    await database.query(
      "update automation_runs set status = 'skipped', finished_at = now() where id = $1",
      [runId],
    );
    return;
  }

  const results: unknown[] = [];
  try {
    await database.transaction(async (tx) => {
      for (const action of rule.actions ?? []) {
        results.push(
          await executeAction(tx, {
            organizationId: event.organization_id,
            ruleId: rule.id,
            ruleName: rule.name,
            eventType: event.type,
            entityType: event.entity_type,
            entityId: event.entity_id,
            payload: event.payload,
          }, action),
        );
      }
      await appendAudit(tx, {
        organizationId: event.organization_id,
        actorUserId: null,
        actorKind: "automation",
        entityType: event.entity_type,
        entityId: event.entity_id,
        action: "automation_executed",
        summary: `Automação "${rule.name}" executada.`,
        data: { ruleId: rule.id, actions: (rule.actions ?? []).map((a) => a.type) },
      });
    });
    await database.query(
      "update automation_runs set status = 'succeeded', finished_at = now(), result = $2 where id = $1",
      [runId, JSON.stringify({ results })],
    );
  } catch (e) {
    await database.query(
      "update automation_runs set status = 'failed', finished_at = now(), error = $2 where id = $1",
      [runId, e instanceof Error ? e.message : String(e)],
    );
  }
}
