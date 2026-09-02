"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { receiveInboundMessage, sendManualMessage, setConversationStatus } from "@/modules/communication/service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export async function sendMessageAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const conversationId = String(formData.get("conversationId") ?? "");
  const result = await sendManualMessage(ctx, conversationId, { body: formData.get("body") });
  if (!result.ok) return { error: result.error.message };
  revalidatePath(`/conversations/${conversationId}`);
  revalidatePath("/conversations");
  return { ok: true };
}

/** Dev-only: stands in for a real provider webhook until one is wired up (Phase F). */
export async function simulateInboundAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await receiveInboundMessage(ctx, {
    channelKind: formData.get("channelKind"),
    fromIdentity: formData.get("fromIdentity"),
    body: formData.get("body"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/conversations");
  redirect(`/conversations/${result.value.conversationId}`);
}

export async function setStatusAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const conversationId = String(formData.get("conversationId") ?? "");
  const status = String(formData.get("status") ?? "") as "open" | "pending" | "closed";
  const result = await setConversationStatus(ctx, conversationId, status);
  if (!result.ok) return { error: result.error.message };
  revalidatePath(`/conversations/${conversationId}`);
  revalidatePath("/conversations");
  return { ok: true };
}
