import { notFound, redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getQuote } from "@/modules/sales/quotes.service";
import { PageHeader } from "@/components/ui";
import { QuoteForm } from "../../quote-form";

export const dynamic = "force-dynamic";

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  if (!can(ctx.role, "update")) redirect(`/quotes/${id}`);
  const data = await getQuote(ctx, id);
  if (!data) notFound();
  if (data.quote.status !== "draft") redirect(`/quotes/${id}`);

  return (
    <>
      <PageHeader title={`Revisar — ${data.quote.number}`} description="Somente rascunhos podem ser editados." />
      <QuoteForm
        quote={{
          id: data.quote.id,
          customerName: data.quote.customer_name ?? "",
          validUntil: data.quote.valid_until,
          notes: data.quote.notes,
          discountAmount: data.quote.discount_amount,
          items: data.items.map((it) => ({
            description: it.description,
            quantity: it.quantity,
            unitPrice: it.unit_price,
          })),
        }}
      />
    </>
  );
}
