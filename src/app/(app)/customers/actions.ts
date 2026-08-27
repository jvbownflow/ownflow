"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { createCustomer } from "@/modules/customers/service";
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
