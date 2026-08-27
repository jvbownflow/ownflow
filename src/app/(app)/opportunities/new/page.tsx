import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listCustomerOptions } from "@/modules/directory/queries";
import { PageHeader } from "@/components/ui";
import { OpportunityForm } from "./opportunity-form";

export const dynamic = "force-dynamic";

export default async function NewOpportunityPage() {
  const ctx = await getActorContext();
  if (!can(ctx.role, "create")) redirect("/opportunities");
  const customers = await listCustomerOptions(ctx);

  return (
    <>
      <PageHeader title="Nova oportunidade" description="Entra no pipeline em Qualificação por padrão." />
      {customers.length === 0 ? (
        <p className="text-sm text-ink-muted">Cadastre um cliente primeiro.</p>
      ) : (
        <OpportunityForm customers={customers} />
      )}
    </>
  );
}
