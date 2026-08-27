import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listCustomerOptions } from "@/modules/directory/queries";
import { listFinanceCategories } from "@/modules/finance/service";
import { PageHeader } from "@/components/ui";
import { EntryForm } from "./entry-form";

export const dynamic = "force-dynamic";

export default async function NewFinanceEntryPage() {
  const ctx = await getActorContext();
  if (!can(ctx.role, "create")) redirect("/finance");
  const [customers, categories] = await Promise.all([
    listCustomerOptions(ctx),
    listFinanceCategories(ctx),
  ]);

  return (
    <>
      <PageHeader title="Novo lançamento" description="Financeiro gerencial — previsto e realizado." />
      <EntryForm customers={customers} categories={categories} />
    </>
  );
}
