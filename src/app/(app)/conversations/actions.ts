"use server";

import { revalidatePath } from "next/cache";
import { getActorContext } from "@/core/session";
import { sendManualMessage, setConversationStatus } from "@/modules/communication/service";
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
