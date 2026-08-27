"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { changeTaskStatus, createTask, type Task } from "@/modules/tasks/service";
import { toFormError } from "../_actions";
import type { FormActionState } from "@/components/form";

export async function createTaskAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const result = await createTask(ctx, {
    title: formData.get("title"),
    description: formData.get("description"),
    priority: formData.get("priority"),
    assigneeUserId: formData.get("assigneeUserId"),
    dueAt: formData.get("dueAt"),
    customerId: formData.get("customerId"),
  });
  if (!result.ok) return toFormError(result.error);

  revalidatePath("/tasks");
  revalidatePath("/agenda");
  redirect("/tasks");
}

export async function changeTaskStatusAction(
  _prev: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const ctx = await getActorContext();
  const taskId = String(formData.get("taskId") ?? "");
  const next = String(formData.get("next") ?? "") as Task["status"];
  const result = await changeTaskStatus(ctx, taskId, next);
  if (!result.ok) return { error: result.error.message };

  revalidatePath("/tasks");
  revalidatePath("/agenda");
  revalidatePath("/dashboard");
  return { ok: true };
}
