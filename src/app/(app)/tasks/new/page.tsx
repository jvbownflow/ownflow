import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listMembers, listCustomerOptions } from "@/modules/directory/queries";
import { PageHeader } from "@/components/ui";
import { TaskForm } from "./task-form";

export const dynamic = "force-dynamic";

export default async function NewTaskPage() {
  const ctx = await getActorContext();
  if (!can(ctx.role, "create")) redirect("/tasks");
  const [members, customers] = await Promise.all([
    listMembers(ctx),
    listCustomerOptions(ctx),
  ]);

  return (
    <>
      <PageHeader title="Nova tarefa" description="Vincule a um cliente ou serviço quando fizer sentido." />
      <TaskForm members={members} customers={customers} />
    </>
  );
}
