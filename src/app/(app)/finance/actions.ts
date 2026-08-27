"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { createFinanceEntry, registerPayment } from "@/modules/finance/service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export async function registerPaymentAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const entryId = String(formData.get("entryId") ?? "");
  if (!entryId) return { error: "Lançamento inválido." };

  const ctx = await getActorContext();
  const result = await registerPayment(ctx, entryId, {
    amount: formData.get("amount"),
    paidAt: formData.get("paidAt"),
    method: formData.get("method"),
    note: formData.get("note"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath(`/finance/${entryId}`);
  revalidatePath("/finance");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function createFinanceEntryAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await createFinanceEntry(ctx, {
    direction: formData.get("direction"),
    description: formData.get("description"),
    amount: formData.get("amount"),
    dueDate: formData.get("dueDate"),
    customerId: formData.get("customerId"),
    categoryId: formData.get("categoryId"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/finance");
  redirect(`/finance/${result.value.id}`);
}
