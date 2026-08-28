import Link from "next/link";
import { notFound } from "next/navigation";
import { getActorContext } from "@/core/session";
import { can } from "@/core/context";
import { getConversation } from "@/modules/communication/service";
import { Card, PageHeader } from "@/components/ui";
import { Thread } from "./thread";

export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getActorContext();
  const data = await getConversation(ctx, id);
  if (!data) notFound();
  const { conversation, messages } = data;

  return (
    <>
      <PageHeader
        title={conversation.customer_name ?? "Conversa sem cliente"}
        description={`${conversation.channel} · ${conversation.channel_kind}`}
        action={
          conversation.customer_id ? (
            <Link href={`/customers/${conversation.customer_id}`} className="text-sm text-brand hover:underline">
              Ver cliente
            </Link>
          ) : undefined
        }
      />
      <Card className="px-4 py-4">
        <Thread
          conversationId={conversation.id}
          status={conversation.status}
          messages={messages}
          canReply={can(ctx.role, "create")}
        />
      </Card>
    </>
  );
}
