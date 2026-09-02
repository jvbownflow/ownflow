import "server-only";
import { z } from "zod";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit } from "@/core/events";
import type { ActionSpec } from "./actions";
import type { ConditionSpec } from "./dispatcher";

export const TRIGGER_EVENTS = [
  "quote.approved",
  "quote.rejected",
  "opportunity.won",
  "opportunity.lost",
  "finance_entry.paid",
] as const;
export type TriggerEvent = (typeof TRIGGER_EVENTS)[number];

export const ACTION_TYPES = [
  "create_work_order",
  "create_task",
  "create_receivable",
  "send_communication",
] as const;

export interface AutomationRule {
  id: string;
  name: string;
  description: string | null;
  is_enabled: boolean;
  trigger_event: string;
  conditions: ConditionSpec[];
  actions: ActionSpec[];
  created_at: string;
}

export interface AutomationRunRow {
  id: string;
  status: string;
  error: string | null;
  created_at: string;
  rule_name: string;
  event_type: string;
}

export async function listRules(ctx: ActorContext): Promise<AutomationRule[]> {
  return (
    await ctx.db.query<AutomationRule>(
      `select id, name, description, is_enabled, trigger_event, conditions, actions, created_at
         from automation_rules where organization_id = $1 order by created_at asc`,
      [ctx.organizationId],
    )
  ).rows;
}

export async function getRule(ctx: ActorContext, id: string): Promise<AutomationRule | null> {
  const res = await ctx.db.query<AutomationRule>(
    `select id, name, description, is_enabled, trigger_event, conditions, actions, created_at
       from automation_rules where organization_id = $1 and id = $2`,
    [ctx.organizationId, id],
  );
  return res.rows[0] ?? null;
}

export async function listRuns(ctx: ActorContext, limit = 30): Promise<AutomationRunRow[]> {
  return (
    await ctx.db.query<AutomationRunRow>(
      `select r.id, r.status, r.error, r.created_at, ar.name as rule_name, de.type as event_type
         from automation_runs r
         join automation_rules ar on ar.id = r.rule_id
         join domain_events de on de.id = r.domain_event_id
        where r.organization_id = $1
        order by r.created_at desc limit $2`,
      [ctx.organizationId, limit],
    )
  ).rows;
}

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create_work_order"), params: z.object({ kind: z.enum(["order", "service", "project"]).default("service") }) }),
  z.object({
    type: z.literal("create_task"),
    params: z.object({
      title: z.string().trim().min(2).max(160),
      priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
      dueInDays: z.coerce.number().int().min(0).max(365).default(3),
    }),
  }),
  z.object({
    type: z.literal("create_receivable"),
    params: z.object({
      category: z.string().trim().max(80).optional().default(""),
      dueInDays: z.coerce.number().int().min(0).max(365).default(30),
    }),
  }),
  z.object({
    type: z.literal("send_communication"),
    params: z.object({
      channelKind: z.enum(["whatsapp", "email", "sms", "internal"]).default("whatsapp"),
      templateKey: z.string().trim().max(80).optional().default(""),
      body: z.string().trim().max(600).optional().default(""),
    }),
  }),
]);

const conditionSchema = z.object({
  field: z.string().trim().min(1).max(80),
  op: z.enum(["eq", "neq", "gt", "gte", "lt", "lte"]),
  value: z.string().trim().min(1).max(200),
});

const ruleSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(400).optional(),
  triggerEvent: z.enum(TRIGGER_EVENTS),
  isEnabled: z.boolean().default(true),
  conditions: z.array(conditionSchema).default([]),
  actions: z.array(actionSchema).min(1, "Selecione ao menos uma ação."),
});

export async function createRule(ctx: ActorContext, input: unknown): Promise<Result<AutomationRule>> {
  if (!can(ctx.role, "manage")) {
    return err(new DomainError("forbidden", "Apenas administradores configuram automações."));
  }
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", parsed.error.issues[0]?.message ?? "Dados inválidos.", {
      issues: parsed.error.flatten(),
    }));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<AutomationRule>(
        `insert into automation_rules
           (organization_id, name, description, is_enabled, trigger_event, conditions, actions)
         values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)
         returning id, name, description, is_enabled, trigger_event, conditions, actions, created_at`,
        [
          ctx.organizationId, d.name, d.description ?? null, d.isEnabled, d.triggerEvent,
          JSON.stringify(d.conditions), JSON.stringify(d.actions),
        ],
      )
    ).rows[0]!;
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "automation_rule",
      entityId: row.id,
      action: "created",
      summary: `Automação "${row.name}" criada (${d.triggerEvent}).`,
    });
    return ok(row);
  });
}

export async function updateRule(
  ctx: ActorContext,
  ruleId: string,
  input: unknown,
): Promise<Result<AutomationRule>> {
  if (!can(ctx.role, "manage")) {
    return err(new DomainError("forbidden", "Apenas administradores configuram automações."));
  }
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", parsed.error.issues[0]?.message ?? "Dados inválidos.", {
      issues: parsed.error.flatten(),
    }));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<AutomationRule>(
        `update automation_rules
            set name = $3, description = $4, trigger_event = $5, conditions = $6::jsonb, actions = $7::jsonb
          where id = $1 and organization_id = $2
          returning id, name, description, is_enabled, trigger_event, conditions, actions, created_at`,
        [
          ruleId, ctx.organizationId, d.name, d.description ?? null, d.triggerEvent,
          JSON.stringify(d.conditions), JSON.stringify(d.actions),
        ],
      )
    ).rows[0];
    if (!row) return err(new DomainError("not_found", "Automação não encontrada."));
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "automation_rule",
      entityId: ruleId,
      action: "updated",
      summary: `Automação "${row.name}" atualizada.`,
    });
    return ok(row);
  });
}

export async function setRuleEnabled(
  ctx: ActorContext,
  ruleId: string,
  enabled: boolean,
): Promise<Result<AutomationRule>> {
  if (!can(ctx.role, "manage")) {
    return err(new DomainError("forbidden", "Apenas administradores configuram automações."));
  }
  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<AutomationRule>(
        `update automation_rules set is_enabled = $3
          where id = $1 and organization_id = $2
          returning id, name, description, is_enabled, trigger_event, conditions, actions, created_at`,
        [ruleId, ctx.organizationId, enabled],
      )
    ).rows[0];
    if (!row) return err(new DomainError("not_found", "Automação não encontrada."));
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "automation_rule",
      entityId: ruleId,
      action: enabled ? "enabled" : "disabled",
      summary: `Automação "${row.name}" ${enabled ? "ativada" : "desativada"}.`,
    });
    return ok(row);
  });
}
