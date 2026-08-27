import { getActorContext } from "@/core/session";
import { Card, EmptyState, PageHeader, StatusBadge, formatDate } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ConversationsPage() {
  const ctx = await getActorContext();
  const conversations = (
    await ctx.db.query<{
      id: string; status: string; customer_name: string | null; channel: string;
      last_message_at: string | null; last_body: string | null; simulated: boolean | null;
    }>(
      `select cv.id, cv.status, c.name as customer_name, ch.display_name as channel,
              cv.last_message_at,
              (select body from comm_messages m where m.conversation_id = cv.id order by created_at desc limit 1) as last_body,
              (select simulated from comm_messages m where m.conversation_id = cv.id order by created_at desc limit 1) as simulated
         from comm_conversations cv
         join comm_channels ch on ch.id = cv.channel_id
         left join customers c on c.id = cv.customer_id
        where cv.organization_id = $1
        order by cv.last_message_at desc nulls last`,
      [ctx.organizationId],
    )
  ).rows;

  return (
    <>
      <PageHeader title="Conversas" description="Communication Engine — provider-agnostic. Mensagens em dev são simuladas." />
      <Card>
        {conversations.length === 0 ? (
          <EmptyState title="Nenhuma conversa" hint="Automações e ações de comunicação criam conversas aqui." />
        ) : (
          <ul className="divide-y divide-border">
            {conversations.map((c) => (
              <li key={c.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-ink">{c.customer_name ?? "Sem cliente"}</span>
                  <div className="flex items-center gap-2">
                    {c.simulated ? <span className="text-xs text-ink-subtle">simulado (dev)</span> : null}
                    <StatusBadge status={c.status} />
                  </div>
                </div>
                <p className="text-sm text-ink-muted mt-1 truncate">{c.last_body ?? "—"}</p>
                <p className="text-xs text-ink-subtle mt-1">{c.channel} · {formatDate(c.last_message_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
