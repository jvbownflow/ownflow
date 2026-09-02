"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { createRule, setRuleEnabled, updateRule } from "@/modules/automation/rules.service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

interface ParsedAction {
  type: string;
  params: Record<string, unknown>;
}

function collectActions(formData: FormData): ParsedAction[] {
  const selected = formData.getAll("action").map(String);
  const actions: ParsedAction[] = [];
  for (const type of selected) {
    switch (type) {
      case "create_work_order":
        actions.push({ type, params: { kind: String(formData.get("wo_kind") ?? "service") } });
        break;
      case "create_task":
        actions.push({
          type,
          params: {
            title: String(formData.get("task_title") ?? ""),
            priority: String(formData.get("task_priority") ?? "normal"),
            dueInDays: Number(formData.get("task_dueInDays") ?? 3),
          },
        });
        break;
      case "create_receivable":
        actions.push({
          type,
          params: {
            category: String(formData.get("rcv_category") ?? ""),
            dueInDays: Number(formData.get("rcv_dueInDays") ?? 30),
          },
        });
        break;
      case "send_communication":
        actions.push({
          type,
          params: {
            channelKind: String(formData.get("comm_channelKind") ?? "whatsapp"),
            templateKey: String(formData.get("comm_templateKey") ?? ""),
            body: String(formData.get("comm_body") ?? ""),
          },
        });
        break;
    }
  }
  return actions;
}

function collectConditions(formData: FormData) {
  const fields = formData.getAll("cond_field").map(String);
  const ops = formData.getAll("cond_op").map(String);
  const values = formData.getAll("cond_value").map(String);
  return fields
    .map((field, i) => ({ field: field.trim(), op: ops[i] ?? "eq", value: (values[i] ?? "").trim() }))
    .filter((c) => c.field && c.value);
}

export async function createRuleAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await createRule(ctx, {
    name: formData.get("name"),
    description: formData.get("description"),
    triggerEvent: formData.get("triggerEvent"),
    isEnabled: formData.get("isEnabled") !== "false",
    conditions: collectConditions(formData),
    actions: collectActions(formData),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/automations");
  redirect("/automations");
}

export async function updateRuleAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const ruleId = String(formData.get("ruleId") ?? "");
  const result = await updateRule(ctx, ruleId, {
    name: formData.get("name"),
    description: formData.get("description"),
    triggerEvent: formData.get("triggerEvent"),
    conditions: collectConditions(formData),
    actions: collectActions(formData),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/automations");
  redirect("/automations");
}

export async function toggleRuleAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await setRuleEnabled(
    ctx,
    String(formData.get("ruleId") ?? ""),
    formData.get("enabled") === "true",
  );
  if (!result.ok) return { error: result.error.message };
  revalidatePath("/automations");
  return { ok: true };
}
