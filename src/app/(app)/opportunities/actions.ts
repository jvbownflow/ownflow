"use server";

import { revalidatePath } from "next/cache";
import { getActorContext } from "@/core/session";
import { changeOpportunityStage, type Stage } from "@/modules/crm/opportunities.service";
import type { FormActionState } from "@/components/form";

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
