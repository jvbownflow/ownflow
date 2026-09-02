import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listCustomerOptions } from "@/modules/directory/queries";
import { getOpportunity } from "@/modules/crm/opportunities.service";
import { PageHeader } from "@/components/ui";
import { QuoteForm } from "../quote-form";

export const dynamic = "force-dynamic";

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ opportunityId?: string }>;
}) {
  const ctx = await getActorContext();
  if (!can(ctx.role, "create")) redirect("/quotes");
  const { opportunityId } = await searchParams;
  const [customers, opportunity] = await Promise.all([
    listCustomerOptions(ctx),
    opportunityId ? getOpportunity(ctx, opportunityId) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader
        title="Novo orçamento"
        description={
          opportunity
            ? `A partir da oportunidade "${opportunity.title}" — cliente já selecionado.`
            : "Itens, valores e validade. A aprovação vem depois."
        }
      />
      {customers.length === 0 ? (
        <p className="text-sm text-ink-muted">Cadastre um cliente antes de criar um orçamento.</p>
      ) : (
        <QuoteForm customers={customers} fromOpportunity={opportunity ?? undefined} />
      )}
    </>
  );
}
