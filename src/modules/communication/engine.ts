import "server-only";
import type { Queryable } from "@/core/db";
import { resolveProvider } from "./provider";

export interface SendCommunicationInput {
  organizationId: string;
  customerId: string | null;
  channelKind: string;
  /** Reply into this exact conversation instead of resolving one by channel+customer. */
  conversationId?: string;
  templateKey?: string;
  body?: string;
  variables?: Record<string, string>;
  sourceType?: string;
  sourceId?: string;
}

export interface SendCommunicationResult {
  conversationId: string;
  messageId: string;
  simulated: boolean;
  status: string;
}

function render(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => vars[key] ?? `{{${key}}}`);
}

/**
 * Core entrypoint: resolve channel + template, ensure a conversation, persist the
 * outbound message, hand it to the provider, record delivery status.
 * Runs inside the caller's transaction.
 */
export async function sendCommunication(
  tx: Queryable,
  input: SendCommunicationInput,
): Promise<SendCommunicationResult> {
  const channel = (
    await tx.query<{ id: string; provider: string; identity: string | null }>(
      `select id, provider, identity from comm_channels
        where organization_id = $1 and kind = $2 and is_active = true
        order by created_at asc limit 1`,
      [input.organizationId, input.channelKind],
    )
  ).rows[0];
  if (!channel) throw new Error(`Nenhum canal ativo do tipo "${input.channelKind}".`);

  let body = input.body ?? "";
  if (input.templateKey) {
    const tpl = (
      await tx.query<{ body: string }>(
        "select body from comm_templates where organization_id = $1 and key = $2",
        [input.organizationId, input.templateKey],
      )
    ).rows[0];
    if (!tpl) throw new Error(`Template "${input.templateKey}" não encontrado.`);
    body = tpl.body;
  }
  body = render(body, input.variables ?? {});
  if (!body.trim()) throw new Error("Mensagem vazia.");

  // Recipient + conversation
  let to: string | null = null;
  if (input.customerId) {
    to =
      (
        await tx.query<{ phone: string | null }>(
          "select phone from contacts where customer_id = $1 and organization_id = $2 order by is_primary desc limit 1",
          [input.customerId, input.organizationId],
        )
      ).rows[0]?.phone ??
      (
        await tx.query<{ phone: string | null }>(
          "select phone from customers where id = $1 and organization_id = $2",
          [input.customerId, input.organizationId],
        )
      ).rows[0]?.phone ??
      null;
  }

  let conversation = (
    await tx.query<{ id: string }>(
      input.conversationId
        ? `select id from comm_conversations where organization_id = $1 and id = $2`
        : `select id from comm_conversations
             where organization_id = $1 and channel_id = $2
               and ($3::uuid is null or customer_id = $3)
             order by created_at desc limit 1`,
      input.conversationId
        ? [input.organizationId, input.conversationId]
        : [input.organizationId, channel.id, input.customerId],
    )
  ).rows[0];
  if (!conversation && input.conversationId) {
    throw new Error("Conversa não encontrada.");
  }
  if (!conversation) {
    conversation = (
      await tx.query<{ id: string }>(
        `insert into comm_conversations (organization_id, channel_id, customer_id, status, last_message_at)
         values ($1,$2,$3,'open', now()) returning id`,
        [input.organizationId, channel.id, input.customerId],
      )
    ).rows[0]!;
  }

  const message = (
    await tx.query<{ id: string }>(
      `insert into comm_messages
         (organization_id, conversation_id, direction, body, template_key, status, source_type, source_id)
       values ($1,$2,'outbound',$3,$4,'queued',$5,$6) returning id`,
      [input.organizationId, conversation.id, body, input.templateKey ?? null, input.sourceType ?? null, input.sourceId ?? null],
    )
  ).rows[0]!;

  const provider = resolveProvider(channel.provider);
  const result = await provider.send({
    channelKind: input.channelKind,
    identity: channel.identity,
    to,
    body,
    templateKey: input.templateKey,
  });

  await tx.query(
    `update comm_messages
        set status = $2, provider_message_id = $3, simulated = $4, error = $5
      where id = $1`,
    [message.id, result.status, result.providerMessageId, result.simulated, result.error ?? null],
  );
  await tx.query("update comm_conversations set last_message_at = now() where id = $1", [conversation.id]);

  return {
    conversationId: conversation.id,
    messageId: message.id,
    simulated: result.simulated,
    status: result.status,
  };
}
