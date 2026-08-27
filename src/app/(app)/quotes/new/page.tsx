import { redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listCustomerOptions } from "@/modules/directory/queries";
import { PageHeader } from "@/components/ui";
import { QuoteForm } from "./quote-form";

export const dynamic = "force-dynamic";

export default async function NewQuotePage() {
  const ctx = await getActorContext();
  if (!can(ctx.role, "create")) redirect("/quotes");
  const customers = await listCustomerOptions(ctx);

  return (
    <>
      <PageHeader title="Novo orçamento" description="Itens, valores e validade. A aprovação vem depois." />
      {customers.length === 0 ? (
        <p className="text-sm text-ink-muted">
          Cadastre um cliente antes de criar um orçamento.
        </p>
      ) : (
        <QuoteForm customers={customers} />
      )}
    </>
  );
}
