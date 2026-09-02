import Link from "next/link";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { listConversations } from "@/modules/communication/service";
import { Card, EmptyState, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { SimulateInboundForm } from "./simulate-inbound-form";

export const dynamic = "force-dynamic";

export default async function ConversationsPage() {
  const ctx = await getActorContext();
  const conversations = await listConversations(ctx);

  return (
    <>
      <PageHeader
        title="Conversas"
        description="Communication Engine — provider-agnostic. Mensagens em dev são simuladas."
        action={
          process.env.NODE_ENV !== "production" && can(ctx.role, "create") ? <SimulateInboundForm /> : undefined
        }
      />
      <Card>
        {conversations.length === 0 ? (
          <EmptyState title="Nenhuma conversa" hint="Automações e ações de comunicação criam conversas aqui." />
        ) : (
          <ul className="divide-y divide-border">
            {conversations.map((c) => (
              <li key={c.id}>
                <Link href={`/conversations/${c.id}`} className="block px-4 py-3 hover:bg-surface-muted">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-ink">{c.customer_name ?? "Sem cliente"}</span>
                    <div className="flex items-center gap-2">
                      {c.last_simulated ? <span className="text-xs text-ink-subtle">simulado (dev)</span> : null}
                      <StatusBadge status={c.status} />
                    </div>
                  </div>
                  <p className="text-sm text-ink-muted mt-1 truncate">{c.last_body ?? "—"}</p>
                  <p className="text-xs text-ink-subtle mt-1">
                    {c.channel} · {formatDate(c.last_message_at)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
