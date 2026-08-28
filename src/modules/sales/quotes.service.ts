import "server-only";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit, appendDomainEvent } from "@/core/events";
import { runAutomationsForEvent } from "@/modules/automation/dispatcher";

export interface Quote {
  id: string;
  number: string;
  customer_id: string;
  customer_name?: string;
  opportunity_id: string | null;
  status: "draft" | "sent" | "approved" | "rejected" | "expired" | "cancelled";
  total_amount: string;
  subtotal_amount: string;
  discount_amount: string;
  currency: string;
  valid_until: string | null;
  notes: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface QuoteItem {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  line_total: string;
  position: number;
}

export async function listQuotes(ctx: ActorContext): Promise<Quote[]> {
  return (
    await ctx.db.query<Quote>(
      `select q.id, q.number, q.customer_id, c.name as customer_name, q.opportunity_id,
              q.status, q.total_amount, q.subtotal_amount, q.discount_amount, q.currency,
              q.valid_until, q.notes, q.decided_at, q.created_at
         from quotes q
         join customers c on c.id = q.customer_id
        where q.organization_id = $1
        order by q.created_at desc`,
      [ctx.organizationId],
    )
  ).rows;
}

export async function getQuote(
  ctx: ActorContext,
  id: string,
): Promise<{ quote: Quote; items: QuoteItem[] } | null> {
  const quote = (
    await ctx.db.query<Quote>(
      `select q.id, q.number, q.customer_id, c.name as customer_name, q.opportunity_id,
              q.status, q.total_amount, q.subtotal_amount, q.discount_amount, q.currency,
              q.valid_until, q.notes, q.decided_at, q.created_at
         from quotes q join customers c on c.id = q.customer_id
        where q.organization_id = $1 and q.id = $2`,
      [ctx.organizationId, id],
    )
  ).rows[0];
  if (!quote) return null;
  const items = (
    await ctx.db.query<QuoteItem>(
      `select id, description, quantity, unit_price, line_total, position
         from quote_items where organization_id = $1 and quote_id = $2 order by position asc`,
      [ctx.organizationId, id],
    )
  ).rows;
  return { quote, items };
}

interface CreateQuoteInput {
  customerId: string;
  opportunityId?: string | null;
  validUntil?: string | null;
  notes?: string | null;
  discountAmount?: number;
  items: { description: string; quantity: number; unitPrice: number }[];
}

export async function createQuote(
  ctx: ActorContext,
  input: CreateQuoteInput,
): Promise<Result<Quote>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para criar orçamentos."));
  }
  if (!input.items.length) {
    return err(new DomainError("validation", "Um orçamento precisa de ao menos um item."));
  }

  const discount = Math.max(0, input.discountAmount ?? 0);
  const subtotal = input.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  if (discount > subtotal) {
    return err(new DomainError("validation", "Desconto não pode exceder o subtotal."));
  }
  const total = subtotal - discount;

  return ctx.db.transaction(async (tx) => {
    const owns = await tx.query(
      "select 1 from customers where id = $1 and organization_id = $2",
      [input.customerId, ctx.organizationId],
    );
    if (owns.rows.length === 0) {
      return err(new DomainError("not_found", "Cliente não encontrado."));
    }

    const seq = (
      await tx.query<{ n: number }>(
        "select coalesce(count(*),0)::int + 1 as n from quotes where organization_id = $1",
        [ctx.organizationId],
      )
    ).rows[0]!.n;
    const number = `ORC-${String(seq).padStart(4, "0")}`;

    const quote = (
      await tx.query<Quote>(
        `insert into quotes
           (organization_id, number, customer_id, opportunity_id, status, owner_user_id,
            discount_amount, subtotal_amount, total_amount, notes, valid_until)
         values ($1,$2,$3,$4,'draft',$5,$6,$7,$8,$9,$10)
         returning id, number, customer_id, opportunity_id, status, total_amount,
                   subtotal_amount, discount_amount, currency, valid_until, notes, decided_at, created_at`,
        [
          ctx.organizationId, number, input.customerId, input.opportunityId ?? null, ctx.userId,
          discount, subtotal, total, input.notes ?? null, input.validUntil ?? null,
        ],
      )
    ).rows[0]!;

    let pos = 0;
    for (const it of input.items) {
      await tx.query(
        `insert into quote_items
           (organization_id, quote_id, position, description, quantity, unit_price, line_total)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [ctx.organizationId, quote.id, pos++, it.description, it.quantity, it.unitPrice, it.quantity * it.unitPrice],
      );
    }

    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "quote",
      entityId: quote.id,
      action: "created",
      summary: `Orçamento ${quote.number} criado.`,
    });
    return ok(quote);
  });
}

interface UpdateQuoteInput {
  validUntil?: string | null;
  notes?: string | null;
  discountAmount?: number;
  items: { description: string; quantity: number; unitPrice: number }[];
}

/** Revise a draft quote (items, discount, validity). Only drafts are editable. */
export async function updateQuoteDraft(
  ctx: ActorContext,
  quoteId: string,
  input: UpdateQuoteInput,
): Promise<Result<Quote>> {
  if (!can(ctx.role, "update")) {
    return err(new DomainError("forbidden", "Sem permissão para editar orçamentos."));
  }
  if (!input.items.length) {
    return err(new DomainError("validation", "Um orçamento precisa de ao menos um item."));
  }
  const discount = Math.max(0, input.discountAmount ?? 0);
  const subtotal = input.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  if (discount > subtotal) {
    return err(new DomainError("validation", "Desconto não pode exceder o subtotal."));
  }
  const total = subtotal - discount;

  return ctx.db.transaction(async (tx) => {
    const current = (
      await tx.query<{ status: Quote["status"]; number: string }>(
        "select status, number from quotes where id = $1 and organization_id = $2 for update",
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    if (!current) return err(new DomainError("not_found", "Orçamento não encontrado."));
    if (current.status !== "draft") {
      return err(new DomainError("invalid_state", `Somente rascunhos podem ser editados (status: ${current.status}).`));
    }

    const quote = (
      await tx.query<Quote>(
        `update quotes
            set discount_amount = $3, subtotal_amount = $4, total_amount = $5,
                notes = $6, valid_until = $7
          where id = $1 and organization_id = $2
          returning id, number, customer_id, opportunity_id, status, total_amount,
                    subtotal_amount, discount_amount, currency, valid_until, notes, decided_at, created_at`,
        [quoteId, ctx.organizationId, discount, subtotal, total, input.notes ?? null, input.validUntil ?? null],
      )
    ).rows[0]!;

    await tx.query("delete from quote_items where quote_id = $1 and organization_id = $2", [
      quoteId,
      ctx.organizationId,
    ]);
    let pos = 0;
    for (const it of input.items) {
      await tx.query(
        `insert into quote_items
           (organization_id, quote_id, position, description, quantity, unit_price, line_total)
         values ($1,$2,$3,$4,$5,$6,$7)`,
        [ctx.organizationId, quoteId, pos++, it.description, it.quantity, it.unitPrice, it.quantity * it.unitPrice],
      );
    }

    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "quote",
      entityId: quoteId,
      action: "updated",
      summary: `Orçamento ${quote.number} revisado.`,
    });
    return ok(quote);
  });
}

const APPROVABLE: Quote["status"][] = ["draft", "sent"];

/**
 * Domain action: approve a quote. Emits `quote.approved`, which the Automation
 * Engine consumes to create the work order, task, receivable and communication.
 * Status change is never a bare field update.
 */
export async function approveQuote(ctx: ActorContext, quoteId: string): Promise<Result<Quote>> {
  if (!can(ctx.role, "approve")) {
    return err(new DomainError("forbidden", "Sem permissão para aprovar orçamentos."));
  }

  const outcome = await ctx.db.transaction(async (tx) => {
    const current = (
      await tx.query<Quote>(
        `select id, number, customer_id, opportunity_id, status, total_amount, subtotal_amount,
                discount_amount, currency, valid_until, notes, decided_at, created_at
           from quotes where id = $1 and organization_id = $2 for update`,
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    if (!current) return err(new DomainError("not_found", "Orçamento não encontrado."));
    if (!APPROVABLE.includes(current.status)) {
      return err(
        new DomainError("invalid_state", `Orçamento ${current.number} não pode ser aprovado (status: ${current.status}).`),
      );
    }

    const updated = (
      await tx.query<Quote>(
        `update quotes
            set status = 'approved', decided_at = now(), decided_by_user_id = $3
          where id = $1 and organization_id = $2
          returning id, number, customer_id, opportunity_id, status, total_amount, subtotal_amount,
                    discount_amount, currency, valid_until, notes, decided_at, created_at`,
        [quoteId, ctx.organizationId, ctx.userId],
      )
    ).rows[0]!;

    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "quote",
      entityId: updated.id,
      action: "approved",
      summary: `Orçamento ${updated.number} aprovado.`,
    });

    const eventId = await appendDomainEvent(tx, {
      organizationId: ctx.organizationId,
      type: "quote.approved",
      entityType: "quote",
      entityId: updated.id,
      payload: {
        quoteId: updated.id,
        quoteNumber: updated.number,
        customerId: updated.customer_id,
        totalAmount: updated.total_amount,
        currency: updated.currency,
      },
    });

    return ok({ updated, eventId });
  });

  if (!outcome.ok) return outcome;

  // Dispatch automations outside the approval transaction so a failing action
  // never rolls back a legitimate approval. Runs are tracked + idempotent.
  await runAutomationsForEvent(ctx.organizationId, outcome.value.eventId);

  return ok(outcome.value.updated);
}

/**
 * Domain action: reject a quote. Emits `quote.rejected`. Only draft/sent quotes
 * can be rejected; an approved quote already produced downstream work.
 */
export async function rejectQuote(
  ctx: ActorContext,
  quoteId: string,
  reason?: string,
): Promise<Result<Quote>> {
  if (!can(ctx.role, "approve")) {
    return err(new DomainError("forbidden", "Sem permissão para decidir orçamentos."));
  }

  const outcome = await ctx.db.transaction(async (tx) => {
    const current = (
      await tx.query<Quote>(
        `select id, number, customer_id, opportunity_id, status, total_amount, subtotal_amount,
                discount_amount, currency, valid_until, notes, decided_at, created_at
           from quotes where id = $1 and organization_id = $2 for update`,
        [quoteId, ctx.organizationId],
      )
    ).rows[0];
    if (!current) return err(new DomainError("not_found", "Orçamento não encontrado."));
    if (!APPROVABLE.includes(current.status)) {
      return err(
        new DomainError("invalid_state", `Orçamento ${current.number} não pode ser rejeitado (status: ${current.status}).`),
      );
    }

    const updated = (
      await tx.query<Quote>(
        `update quotes
            set status = 'rejected', decided_at = now(), decided_by_user_id = $3, rejection_reason = $4
          where id = $1 and organization_id = $2
          returning id, number, customer_id, opportunity_id, status, total_amount, subtotal_amount,
                    discount_amount, currency, valid_until, notes, decided_at, created_at`,
        [quoteId, ctx.organizationId, ctx.userId, reason ?? null],
      )
    ).rows[0]!;

    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "quote",
      entityId: updated.id,
      action: "rejected",
      summary: `Orçamento ${updated.number} rejeitado.${reason ? ` Motivo: ${reason}` : ""}`,
    });

    const eventId = await appendDomainEvent(tx, {
      organizationId: ctx.organizationId,
      type: "quote.rejected",
      entityType: "quote",
      entityId: updated.id,
      payload: { quoteId: updated.id, quoteNumber: updated.number, customerId: updated.customer_id, reason: reason ?? null },
    });
    return ok({ updated, eventId });
  });

  if (!outcome.ok) return outcome;
  await runAutomationsForEvent(ctx.organizationId, outcome.value.eventId);
  return ok(outcome.value.updated);
}
