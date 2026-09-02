"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import {
  addActivity,
  createContact,
  createCustomer,
  deleteContact,
  updateContact,
  updateCustomer,
} from "@/modules/customers/service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export async function createCustomerAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await createCustomer(ctx, {
    name: formData.get("name"),
    kind: formData.get("kind"),
    status: formData.get("status"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/customers");
  redirect(`/customers/${result.value.id}`);
}

export async function updateCustomerAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const id = String(formData.get("id") ?? "");
  const result = await updateCustomer(ctx, id, {
    name: formData.get("name"),
    kind: formData.get("kind"),
    status: formData.get("status"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath(`/customers/${id}`);
  revalidatePath("/customers");
  redirect(`/customers/${id}`);
}

export async function createContactAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const customerId = String(formData.get("customerId") ?? "");
  const result = await createContact(ctx, customerId, {
    name: formData.get("name"),
    roleTitle: formData.get("roleTitle") || undefined,
    email: formData.get("email"),
    phone: formData.get("phone"),
    isPrimary: formData.get("isPrimary") === "on",
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath(`/customers/${customerId}`);
  return { ok: true };
}

export async function updateContactAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const contactId = String(formData.get("contactId") ?? "");
  const customerId = String(formData.get("customerId") ?? "");
  const result = await updateContact(ctx, contactId, {
    name: formData.get("name"),
    roleTitle: formData.get("roleTitle") || undefined,
    email: formData.get("email"),
    phone: formData.get("phone"),
    isPrimary: formData.get("isPrimary") === "on",
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath(`/customers/${customerId}`);
  return { ok: true };
}

export async function deleteContactAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const contactId = String(formData.get("contactId") ?? "");
  const customerId = String(formData.get("customerId") ?? "");
  const result = await deleteContact(ctx, contactId);
  if (!result.ok) return { error: result.error.message };

  revalidatePath(`/customers/${customerId}`);
  return { ok: true };
}

export async function addCustomerNoteAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const customerId = String(formData.get("customerId") ?? "");
  const result = await addActivity(ctx, { content: formData.get("content"), customerId });
  if (!result.ok) return { error: result.error.message };

  revalidatePath(`/customers/${customerId}`);
  return { ok: true };
}
