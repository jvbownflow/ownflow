"use server";

import { revalidatePath } from "next/cache";
import { getActorContext } from "@/core/session";
import type { Role } from "@/core/context";
import { changeMemberRole, inviteMember, setMemberActive } from "@/modules/identity/service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export async function inviteMemberAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await inviteMember(ctx, {
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!result.ok) return toFormError(result.error);
  revalidatePath("/users");
  return { ok: true };
}

export async function changeRoleAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await changeMemberRole(
    ctx,
    String(formData.get("userId") ?? ""),
    String(formData.get("role") ?? "") as Role,
  );
  if (!result.ok) return { error: result.error.message };
  revalidatePath("/users");
  return { ok: true };
}

export async function setActiveAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await setMemberActive(
    ctx,
    String(formData.get("userId") ?? ""),
    formData.get("active") === "true",
  );
  if (!result.ok) return { error: result.error.message };
  revalidatePath("/users");
  return { ok: true };
}
