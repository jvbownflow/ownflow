import "server-only";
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

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback: number): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Actions are entity-agnostic: whatever fired the rule (a quote, an opportunity),
 * we resolve a common shape — customer, monetary amount, a human reference, and
 * an optional quote link — so the same action works across triggers.
 */
interface ResolvedSubject {
  customerId: string | null;
  amount: string;
  currency: string;
  reference: string;
  quoteId: string | null;
}

async function resolveSubject(tx: Queryable, ctx: AutomationEventContext): Promise<ResolvedSubject> {
  if (ctx.entityType === "quote") {
    const q = (
      await tx.query<{ customer_id: string; number: string; total_amount: string; currency: string }>(
        "select customer_id, number, total_amount, currency from quotes where id = $1 and organization_id = $2",
        [ctx.entityId, ctx.organizationId],
      )
    ).rows[0];
    if (!q) throw new Error("Orçamento de origem não encontrado.");
    return { customerId: q.customer_id, amount: q.total_amount, currency: q.currency, reference: q.number, quoteId: ctx.entityId };
  }
  if (ctx.entityType === "opportunity") {
    const o = (
      await tx.query<{ customer_id: string; title: string; estimated_value: string }>(
        "select customer_id, title, estimated_value from opportunities where id = $1 and organization_id = $2",
        [ctx.entityId, ctx.organizationId],
      )
    ).rows[0];
    if (!o) throw new Error("Oportunidade de origem não encontrada.");
    return { customerId: o.customer_id, amount: o.estimated_value, currency: "BRL", reference: o.title, quoteId: null };
  }
  if (ctx.entityType === "finance_entry") {
    const f = (
      await tx.query<{ customer_id: string | null; description: string; amount: string; currency: string }>(
        "select customer_id, description, amount, currency from finance_entries where id = $1 and organization_id = $2",
        [ctx.entityId, ctx.organizationId],
      )
    ).rows[0];
    if (!f) throw new Error("Lançamento de origem não encontrado.");
    return { customerId: f.customer_id, amount: f.amount, currency: f.currency, reference: f.description, quoteId: null };
  }
  return {
    customerId: str(ctx.payload.customerId) || null,
    amount: str(ctx.payload.amount, "0"),
    currency: str(ctx.payload.currency, "BRL"),
    reference: str(ctx.payload.reference) || ctx.eventType,
    quoteId: null,
  };
}

type ActionHandler = (
  tx: Queryable,
  ctx: AutomationEventContext,
  params: Record<string, unknown>,
  subject: ResolvedSubject,
) => Promise<Record<string, unknown>>;

const handlers: Record<string, ActionHandler> = {
  async create_work_order(tx, ctx, params, subject) {
    if (!subject.customerId) throw new Error("Sem cliente para criar o serviço.");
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
          ctx.organizationId, number, str(params.kind, "service"), subject.customerId, subject.quoteId,
          `Execução — ${subject.reference}`, subject.amount, subject.currency,
        ],
      )
    ).rows[0]!;
    return { workOrderId: wo.id, number };
  },

  async create_task(tx, ctx, params, subject) {
    const wo = subject.quoteId
      ? (
          await tx.query<{ id: string }>(
            "select id from work_orders where quote_id = $1 and organization_id = $2 order by created_at desc limit 1",
            [subject.quoteId, ctx.organizationId],
          )
        ).rows[0]
      : undefined;
    const dueInDays = num(params.dueInDays, 3);

    const task = (
      await tx.query<{ id: string }>(
        `insert into tasks
           (organization_id, title, status, priority, due_at, customer_id, quote_id, work_order_id)
         values ($1,$2,'todo',$3, now() + ($4 || ' days')::interval, $5, $6, $7) returning id`,
        [
          ctx.organizationId, str(params.title, "Tarefa gerada por automação"),
          str(params.priority, "normal"), String(dueInDays), subject.customerId, subject.quoteId, wo?.id ?? null,
        ],
      )
    ).rows[0]!;
    return { taskId: task.id };
  },

  async create_receivable(tx, ctx, params, subject) {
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
         values ($1,'inflow','pending',$2,$3,$4,$5,$6, (current_date + $7::int), $8, $9, 'automation')
         returning id`,
        [
          ctx.organizationId, `Recebível — ${subject.reference}`, cat?.id ?? null, subject.customerId,
          subject.amount, subject.currency, dueInDays, ctx.entityType, ctx.entityId,
        ],
      )
    ).rows[0]!;
    return { financeEntryId: entry.id };
  },

  async send_communication(tx, ctx, params, subject) {
    if (!subject.customerId) throw new Error("Sem cliente para enviar comunicação.");
    const contact = (
      await tx.query<{ name: string }>(
        "select name from contacts where customer_id = $1 and organization_id = $2 order by is_primary desc limit 1",
        [subject.customerId, ctx.organizationId],
      )
    ).rows[0];

    const result = await sendCommunication(tx, {
      organizationId: ctx.organizationId,
      customerId: subject.customerId,
      channelKind: str(params.channelKind, "whatsapp"),
      templateKey: str(params.templateKey) || undefined,
      body: str(params.body) || undefined,
      variables: {
        contact_name: contact?.name ?? "cliente",
        quote_number: subject.reference,
        reference: subject.reference,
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
  const subject = await resolveSubject(tx, ctx);
  return { type: action.type, ...(await handler(tx, ctx, action.params ?? {}, subject)) };
}
