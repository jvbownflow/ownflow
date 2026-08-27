import Link from "next/link";
import { getActorContext } from "@/core/session";
import { listCustomers } from "@/modules/customers/service";
import { can } from "@/core/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const ctx = await getActorContext();
  const customers = await listCustomers(ctx);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Entidade central da operação."
        action={can(ctx.role, "create") ? <LinkButton href="/customers/new">Novo cliente</LinkButton> : undefined}
      />
      <Card>
        {customers.length === 0 ? (
          <EmptyState title="Nenhum cliente cadastrado" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Nome</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Contato</th>
                <th className="px-4 py-2 font-medium">Desde</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-surface-muted">
                  <td className="px-4 py-2">
                    <Link href={`/customers/${c.id}`} className="text-brand hover:underline font-medium">
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2"><StatusBadge status={c.status} /></td>
                  <td className="px-4 py-2 text-ink-muted">{c.email ?? c.phone ?? "—"}</td>
                  <td className="px-4 py-2 text-ink-muted">{formatDate(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
