import Link from "next/link";
import { getActorContext } from "@/core/session";
import { listQuotes } from "@/modules/sales/quotes.service";
import { can } from "@/core/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function QuotesPage() {
  const ctx = await getActorContext();
  const quotes = await listQuotes(ctx);

  return (
    <>
      <PageHeader
        title="Orçamentos"
        description="Aprovar um orçamento dispara a operação: serviço, tarefa, recebível e comunicação."
        action={can(ctx.role, "create") ? <LinkButton href="/quotes/new">Novo orçamento</LinkButton> : undefined}
      />
      <Card>
        {quotes.length === 0 ? (
          <EmptyState title="Nenhum orçamento ainda" hint="Crie um orçamento a partir de um cliente." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Número</th>
                <th className="px-4 py-2 font-medium">Cliente</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium text-right">Total</th>
                <th className="px-4 py-2 font-medium">Validade</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id} className="border-b border-border last:border-0 hover:bg-surface-muted">
                  <td className="px-4 py-2">
                    <Link href={`/quotes/${q.id}`} className="text-brand hover:underline font-medium">
                      {q.number}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-ink">{q.customer_name}</td>
                  <td className="px-4 py-2">
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatBRL(q.total_amount)}</td>
                  <td className="px-4 py-2 text-ink-muted">{formatDate(q.valid_until)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
