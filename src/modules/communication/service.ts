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

const inboundSchema = z.object({
  channelKind: z.enum(["whatsapp", "email", "sms", "internal"]),
  fromIdentity: z.string().trim().min(3).max(120),
  body: z.string().trim().min(1).max(2000),
});

/**
 * Inbound boundary: records a message arriving from a customer. This is the
 * seam a real provider webhook will call in Phase F (Meta/Twilio callback →
 * this function); for now it is only reachable via the dev "simulate inbound"
 * action, since no real provider is wired up.
 *
 * Always sets the conversation to `pending` — an inbound message means a human
 * needs to triage it (handoff), even if the thread was previously closed.
 */
export async function receiveInboundMessage(
  ctx: ActorContext,
  input: unknown,
): Promise<Result<{ conversationId: string; messageId: string }>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para simular mensagens recebidas."));
  }
  const parsed = inboundSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    const channel = (
      await tx.query<{ id: string }>(
        `select id from comm_channels
           where organization_id = $1 and kind = $2 and is_active = true
           order by created_at asc limit 1`,
        [ctx.organizationId, d.channelKind],
      )
    ).rows[0];
    if (!channel) return err(new DomainError("not_found", `Nenhum canal ativo do tipo "${d.channelKind}".`));

    const contact = (
      await tx.query<{ customer_id: string }>(
        "select customer_id from contacts where organization_id = $1 and phone = $2 limit 1",
        [ctx.organizationId, d.fromIdentity],
      )
    ).rows[0];
    const customer = contact
      ? { id: contact.customer_id }
      : (
          await tx.query<{ id: string }>(
            "select id from customers where organization_id = $1 and (phone = $2 or email = $2) limit 1",
            [ctx.organizationId, d.fromIdentity],
          )
        ).rows[0];

    let conversation = (
      await tx.query<{ id: string }>(
        `select id from comm_conversations
           where organization_id = $1 and channel_id = $2
             and ($3::uuid is null or customer_id = $3)
           order by created_at desc limit 1`,
        [ctx.organizationId, channel.id, customer?.id ?? null],
      )
    ).rows[0];
    if (!conversation) {
      conversation = (
        await tx.query<{ id: string }>(
          `insert into comm_conversations (organization_id, channel_id, customer_id, status, last_message_at)
           values ($1,$2,$3,'pending', now()) returning id`,
          [ctx.organizationId, channel.id, customer?.id ?? null],
        )
      ).rows[0]!;
    }

    const message = (
      await tx.query<{ id: string }>(
        `insert into comm_messages
           (organization_id, conversation_id, direction, body, status, simulated, source_type)
         values ($1,$2,'inbound',$3,'delivered',true,'inbound') returning id`,
        [ctx.organizationId, conversation.id, d.body],
      )
    ).rows[0]!;

    await tx.query(
      "update comm_conversations set status = 'pending', last_message_at = now() where id = $1",
      [conversation.id],
    );
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "comm_conversation",
      entityId: conversation.id,
      action: "message_received",
      summary: `Mensagem recebida de ${d.fromIdentity} (simulada).`,
    });

    return ok({ conversationId: conversation.id, messageId: message.id });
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
