import "server-only";
import { z } from "zod";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit } from "@/core/events";
import { sendCommunication } from "./engine";

export interface ConversationSummary {
  id: string;
  status: "open" | "pending" | "closed";
  customer_id: string | null;
  customer_name: string | null;
  channel: string;
  channel_kind: string;
  last_message_at: string | null;
  last_body: string | null;
  last_simulated: boolean | null;
}

export interface Message {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  status: string;
  simulated: boolean;
  template_key: string | null;
  source_type: string | null;
  sender_name: string | null;
  created_at: string;
}

export async function listConversations(ctx: ActorContext): Promise<ConversationSummary[]> {
  return (
    await ctx.db.query<ConversationSummary>(
      `select cv.id, cv.status, cv.customer_id, c.name as customer_name,
              ch.display_name as channel, ch.kind as channel_kind, cv.last_message_at,
              (select body from comm_messages m where m.conversation_id = cv.id order by created_at desc limit 1) as last_body,
              (select simulated from comm_messages m where m.conversation_id = cv.id order by created_at desc limit 1) as last_simulated
         from comm_conversations cv
         join comm_channels ch on ch.id = cv.channel_id
         left join customers c on c.id = cv.customer_id
        where cv.organization_id = $1
        order by cv.last_message_at desc nulls last`,
      [ctx.organizationId],
    )
  ).rows;
}

export async function getConversation(
  ctx: ActorContext,
  id: string,
): Promise<{ conversation: ConversationSummary; messages: Message[] } | null> {
  const conversation = (
    await ctx.db.query<ConversationSummary>(
      `select cv.id, cv.status, cv.customer_id, c.name as customer_name,
              ch.display_name as channel, ch.kind as channel_kind, cv.last_message_at,
              null::text as last_body, null::boolean as last_simulated
         from comm_conversations cv
         join comm_channels ch on ch.id = cv.channel_id
         left join customers c on c.id = cv.customer_id
        where cv.organization_id = $1 and cv.id = $2`,
      [ctx.organizationId, id],
    )
  ).rows[0];
  if (!conversation) return null;

  const messages = (
    await ctx.db.query<Message>(
      `select m.id, m.direction, m.body, m.status, m.simulated, m.template_key, m.source_type,
              u.full_name as sender_name, m.created_at
         from comm_messages m
         left join users u on u.id = m.sender_user_id
        where m.organization_id = $1 and m.conversation_id = $2
        order by m.created_at asc`,
      [ctx.organizationId, id],
    )
  ).rows;

  return { conversation, messages };
}

const replySchema = z.object({ body: z.string().trim().min(1).max(2000) });

/** Send a manual outbound message into an existing conversation. */
export async function sendManualMessage(
  ctx: ActorContext,
  conversationId: string,
  input: unknown,
): Promise<Result<{ messageId: string; simulated: boolean }>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para enviar mensagens."));
  }
  const parsed = replySchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Mensagem inválida."));
  }

  return ctx.db.transaction(async (tx) => {
    const conv = (
      await tx.query<{ customer_id: string | null; kind: string }>(
        `select cv.customer_id, ch.kind
           from comm_conversations cv join comm_channels ch on ch.id = cv.channel_id
          where cv.id = $1 and cv.organization_id = $2 for update`,
        [conversationId, ctx.organizationId],
      )
    ).rows[0];
    if (!conv) return err(new DomainError("not_found", "Conversa não encontrada."));

    const result = await sendCommunication(tx, {
      organizationId: ctx.organizationId,
      customerId: conv.customer_id,
      channelKind: conv.kind,
      conversationId,
      body: parsed.data.body,
      sourceType: "manual",
      sourceId: ctx.userId,
    });

    await tx.query("update comm_messages set sender_user_id = $2 where id = $1", [
      result.messageId,
      ctx.userId,
    ]);
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "comm_conversation",
      entityId: conversationId,
      action: "message_sent",
      summary: `Mensagem enviada${result.simulated ? " (simulada)" : ""}.`,
    });

    return ok({ messageId: result.messageId, simulated: result.simulated });
  });
}

export async function setConversationStatus(
  ctx: ActorContext,
  conversationId: string,
  status: "open" | "pending" | "closed",
): Promise<Result<null>> {
  if (!can(ctx.role, "update")) {
    return err(new DomainError("forbidden", "Sem permissão."));
  }
  const res = await ctx.db.query(
    "update comm_conversations set status = $3 where id = $1 and organization_id = $2",
    [conversationId, ctx.organizationId, status],
  );
  if (res.rowCount === 0) return err(new DomainError("not_found", "Conversa não encontrada."));
  return ok(null);
}
