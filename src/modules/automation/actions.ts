// server-only: this module must never be imported by a client component.
import type { Queryable } from "@/core/db";
import { sendCommunication } from "@/modules/communication/engine";

export interface ActionSpec {
  type: string;
  params: Record<string, unknown>;
}

export interface AutomationEventContext {
  organizationId: string;
  ruleId: string;
  ruleName: string;
  eventType: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown>;
}

type ActionHandler = (
  tx: Queryable,
  ctx: AutomationEventContext,
  params: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback: number): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const handlers: Record<string, ActionHandler> = {
  async create_work_order(tx, ctx, params) {
    const quoteId = str(ctx.payload.quoteId, ctx.entityId);
    const q = (
      await tx.query<{ customer_id: string; number: string; total_amount: string; currency: string }>(
        "select customer_id, number, total_amount, currency from quotes where id = $1 and organization_id = $2",
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    if (!q) throw new Error("Orçamento de origem não encontrado.");

    const seq = (
      await tx.query<{ n: number }>(
        "select coalesce(count(*),0)::int + 1 as n from work_orders where organization_id = $1",
        [ctx.organizationId],
      )
    ).rows[0]!.n;
    const number = `OS-${String(seq).padStart(4, "0")}`;

    const wo = (
      await tx.query<{ id: string }>(
        `insert into work_orders
           (organization_id, number, kind, customer_id, quote_id, title, total_amount, currency)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [
          ctx.organizationId, number, str(params.kind, "service"), q.customer_id, quoteId,
          `Execução do orçamento ${q.number}`, q.total_amount, q.currency,
        ],
      )
    ).rows[0]!;
    return { workOrderId: wo.id, number };
  },

  async create_task(tx, ctx, params) {
    const quoteId = str(ctx.payload.quoteId, ctx.entityId);
    const q = (
      await tx.query<{ customer_id: string }>(
        "select customer_id from quotes where id = $1 and organization_id = $2",
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    const wo = (
      await tx.query<{ id: string }>(
        "select id from work_orders where quote_id = $1 and organization_id = $2 order by created_at desc limit 1",
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    const dueInDays = num(params.dueInDays, 3);

    const task = (
      await tx.query<{ id: string }>(
        `insert into tasks
           (organization_id, title, status, priority, due_at, customer_id, quote_id, work_order_id)
         values ($1,$2,'todo',$3, now() + ($4 || ' days')::interval, $5, $6, $7) returning id`,
        [
          ctx.organizationId, str(params.title, "Tarefa gerada por automação"),
          str(params.priority, "normal"), String(dueInDays), q?.customer_id ?? null, quoteId, wo?.id ?? null,
        ],
      )
    ).rows[0]!;
    return { taskId: task.id };
  },

  async create_receivable(tx, ctx, params) {
    const quoteId = str(ctx.payload.quoteId, ctx.entityId);
    const q = (
      await tx.query<{ customer_id: string; number: string; total_amount: string; currency: string }>(
        "select customer_id, number, total_amount, currency from quotes where id = $1 and organization_id = $2",
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    if (!q) throw new Error("Orçamento de origem não encontrado.");

    const categoryName = str(params.category);
    const cat = categoryName
      ? (
          await tx.query<{ id: string }>(
            "select id from finance_categories where organization_id = $1 and name = $2 and direction = 'inflow'",
            [ctx.organizationId, categoryName],
          )
        ).rows[0]
      : undefined;

    const dueInDays = num(params.dueInDays, 30);
    const entry = (
      await tx.query<{ id: string }>(
        `insert into finance_entries
           (organization_id, direction, status, description, category_id, customer_id, amount,
            currency, due_date, source_type, source_id, created_by_kind)
         values ($1,'inflow','pending',$2,$3,$4,$5,$6, (current_date + $7::int), 'quote', $8, 'automation')
         returning id`,
        [
          ctx.organizationId, `Recebível do orçamento ${q.number}`, cat?.id ?? null, q.customer_id,
          q.total_amount, q.currency, dueInDays, quoteId,
        ],
      )
    ).rows[0]!;
    return { financeEntryId: entry.id };
  },

  async send_communication(tx, ctx, params) {
    const quoteId = str(ctx.payload.quoteId, ctx.entityId);
    const q = (
      await tx.query<{ customer_id: string; number: string }>(
        "select customer_id, number from quotes where id = $1 and organization_id = $2",
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    if (!q) throw new Error("Orçamento de origem não encontrado.");

    const contact = (
      await tx.query<{ name: string }>(
        "select name from contacts where customer_id = $1 and organization_id = $2 order by is_primary desc limit 1",
        [q.customer_id, ctx.organizationId],
      )
    ).rows[0];

    const result = await sendCommunication(tx, {
      organizationId: ctx.organizationId,
      customerId: q.customer_id,
      channelKind: str(params.channelKind, "whatsapp"),
      templateKey: str(params.templateKey) || undefined,
      body: str(params.body) || undefined,
      variables: {
        contact_name: contact?.name ?? "cliente",
        quote_number: q.number,
      },
      sourceType: "automation",
      sourceId: ctx.ruleId,
    });
    return { messageId: result.messageId, simulated: result.simulated };
  },
};

export async function executeAction(
  tx: Queryable,
  ctx: AutomationEventContext,
  action: ActionSpec,
): Promise<Record<string, unknown>> {
  const handler = handlers[action.type];
  if (!handler) throw new Error(`Ação de automação desconhecida: ${action.type}`);
  return { type: action.type, ...(await handler(tx, ctx, action.params ?? {})) };
}
