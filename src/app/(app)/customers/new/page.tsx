import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { PageHeader } from "@/components/ui";
import { CustomerForm } from "../customer-form";

export const dynamic = "force-dynamic";

export default async function NewCustomerPage() {
  const ctx = await getActorContext();
  if (!can(ctx.role, "create")) redirect("/customers");

  return (
    <>
      <PageHeader title="Novo cliente" description="Entidade central da operação." />
      <CustomerForm />
    </>
  );
}
