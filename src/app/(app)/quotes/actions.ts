"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { approveQuote, createQuote, rejectQuote, updateQuoteDraft } from "@/modules/sales/quotes.service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export type ActionState = FormActionState;

export async function approveQuoteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const quoteId = String(formData.get("quoteId") ?? "");
  if (!quoteId) return { error: "Orçamento inválido." };

  const ctx = await getActorContext();
  const result = await approveQuote(ctx, quoteId);
  if (!result.ok) return { error: result.error.message };

  revalidatePath(`/quotes/${quoteId}`);
  revalidatePath("/quotes");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function rejectQuoteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const quoteId = String(formData.get("quoteId") ?? "");
  if (!quoteId) return { error: "Orçamento inválido." };

  const ctx = await getActorContext();
  const result = await rejectQuote(ctx, quoteId, String(formData.get("reason") ?? "") || undefined);
  if (!result.ok) return { error: result.error.message };

  revalidatePath(`/quotes/${quoteId}`);
  revalidatePath("/quotes");
  return { ok: true };
}

export async function createQuoteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getActorContext();
  const customerId = String(formData.get("customerId") ?? "");
  const descriptions = formData.getAll("item_description").map(String);
  const quantities = formData.getAll("item_quantity").map((v) => Number(v));
  const prices = formData.getAll("item_price").map((v) => Number(v));

  const items = descriptions
    .map((description, i) => ({
      description: description.trim(),
      quantity: quantities[i] ?? 0,
      unitPrice: prices[i] ?? 0,
    }))
    .filter((it) => it.description && it.quantity > 0);

  if (!customerId) return { error: "Selecione um cliente." };
  if (!items.length) return { error: "Adicione ao menos um item válido (descrição e quantidade)." };

  const result = await createQuote(ctx, {
    customerId,
    opportunityId: String(formData.get("opportunityId") ?? "") || null,
    discountAmount: Number(formData.get("discount") ?? 0),
    validUntil: String(formData.get("validUntil") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
    items,
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/quotes");
  redirect(`/quotes/${result.value.id}`);
}

function parseItems(formData: FormData) {
  const descriptions = formData.getAll("item_description").map(String);
  const quantities = formData.getAll("item_quantity").map((v) => Number(v));
  const prices = formData.getAll("item_price").map((v) => Number(v));
  return descriptions
    .map((description, i) => ({
      description: description.trim(),
      quantity: quantities[i] ?? 0,
      unitPrice: prices[i] ?? 0,
    }))
    .filter((it) => it.description && it.quantity > 0);
}

export async function updateQuoteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getActorContext();
  const quoteId = String(formData.get("quoteId") ?? "");
  const items = parseItems(formData);
  if (!quoteId) return { error: "Orçamento inválido." };
  if (!items.length) return { error: "Adicione ao menos um item válido." };

  const result = await updateQuoteDraft(ctx, quoteId, {
    discountAmount: Number(formData.get("discount") ?? 0),
    validUntil: String(formData.get("validUntil") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
    items,
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath(`/quotes/${quoteId}`);
  revalidatePath("/quotes");
  redirect(`/quotes/${quoteId}`);
}
