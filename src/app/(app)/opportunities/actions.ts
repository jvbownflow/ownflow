"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { changeOpportunityStage, createOpportunity, type Stage } from "@/modules/crm/opportunities.service";
import { addActivity } from "@/modules/customers/service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export async function createOpportunityAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await createOpportunity(ctx, {
    customerId: formData.get("customerId"),
    title: formData.get("title"),
    stage: formData.get("stage"),
    source: formData.get("source"),
    estimatedValue: formData.get("estimatedValue"),
    nextStep: formData.get("nextStep"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/opportunities");
  redirect("/opportunities");
}

export async function changeStageAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const id = String(formData.get("opportunityId") ?? "");
  const next = String(formData.get("stage") ?? "") as Stage;
  const lostReason = String(formData.get("lostReason") ?? "") || undefined;

  const result = await changeOpportunityStage(ctx, id, next, lostReason);
  if (!result.ok) return { error: result.error.message };

  revalidatePath("/opportunities");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function addOpportunityNoteAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const result = await addActivity(ctx, { content: formData.get("content"), opportunityId });
  if (!result.ok) return { error: result.error.message };

  revalidatePath(`/opportunities/${opportunityId}`);
  return { ok: true };
}
