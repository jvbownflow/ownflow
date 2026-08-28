import { notFound, redirect } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getCustomer } from "@/modules/customers/service";
import { PageHeader } from "@/components/ui";
import { CustomerForm } from "../../customer-form";

export const dynamic = "force-dynamic";

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  if (!can(ctx.role, "update")) redirect(`/customers/${id}`);
  const customer = await getCustomer(ctx, id);
  if (!customer) notFound();

  return (
    <>
      <PageHeader title={`Editar — ${customer.name}`} />
      <CustomerForm
        customer={{
          id: customer.id,
          name: customer.name,
          kind: customer.kind,
          status: customer.status,
          email: customer.email,
          phone: customer.phone,
        }}
      />
    </>
  );
}
