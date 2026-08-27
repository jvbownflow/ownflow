import Link from "next/link";
import { notFound } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getFinanceEntry } from "@/modules/finance/service";
import { Card, PageHeader, StatusBadge, formatBRL, formatDate } from "@/components/ui";
import { PaymentForm } from "./payment-form";

export const dynamic = "force-dynamic";

export default async function FinanceEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  const data = await getFinanceEntry(ctx, id);
  if (!data) notFound();
  const { entry, payments } = data;

  const remaining = Math.round((Number(entry.amount) - Number(entry.paid_amount)) * 100) / 100;
  const isReceivable = entry.direction === "inflow";

  return (
    <>
      <PageHeader
        title={entry.description}
        description={`${isReceivable ? "A receber" : "A pagar"}${entry.customer_name ? ` · ${entry.customer_name}` : ""}`}
        action={<StatusBadge status={entry.status} />}
      />

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="px-4 py-3">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-ink-muted text-xs">Valor</dt><dd className="text-ink tabular-nums">{formatBRL(entry.amount)}</dd></div>
            <div><dt className="text-ink-muted text-xs">Pago</dt><dd className="text-ink tabular-nums">{formatBRL(entry.paid_amount)}</dd></div>
            <div><dt className="text-ink-muted text-xs">Em aberto</dt><dd className="text-ink tabular-nums">{formatBRL(remaining)}</dd></div>
            <div><dt className="text-ink-muted text-xs">Vencimento</dt><dd className="text-ink">{formatDate(entry.due_date)}</dd></div>
            <div className="col-span-2">
              <dt className="text-ink-muted text-xs">Origem</dt>
              <dd className="text-ink">
                {entry.source_type === "quote" && entry.source_id ? (
                  <Link href={`/quotes/${entry.source_id}`} className="text-brand hover:underline">
                    Orçamento aprovado
                  </Link>
                ) : (
                  entry.source_type ?? "Lançamento manual"
                )}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="px-4 py-3">
          <h2 className="text-xs font-semibold text-ink-muted uppercase tracking-wide mb-3">Registrar pagamento</h2>
          {can(ctx.role, "update") ? (
            <PaymentForm entryId={entry.id} remaining={remaining} />
          ) : (
            <p className="text-sm text-ink-muted">Sem permissão para registrar pagamentos.</p>
          )}
        </Card>
      </div>

      <h2 className="text-sm font-semibold text-ink mt-8 mb-2">Pagamentos</h2>
      <Card>
        {payments.length === 0 ? (
          <div className="px-4 py-6 text-sm text-ink-muted">Nenhum pagamento registrado.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-ink-muted border-b border-border">
                <th className="px-4 py-2 font-medium">Data</th>
                <th className="px-4 py-2 font-medium">Forma</th>
                <th className="px-4 py-2 font-medium text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 text-ink-muted">{formatDate(p.paid_at)}</td>
                  <td className="px-4 py-2 text-ink">{p.method ?? "—"}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatBRL(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
