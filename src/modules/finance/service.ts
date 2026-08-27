import "server-only";
import { z } from "zod";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit, appendDomainEvent } from "@/core/events";
import { runAutomationsForEvent } from "@/modules/automation/dispatcher";

export interface FinanceEntry {
  id: string;
  direction: "inflow" | "outflow";
  status: "pending" | "partially_paid" | "paid" | "overdue" | "cancelled";
  description: string;
  amount: string;
  paid_amount: string;
  currency: string;
  due_date: string;
  customer_id: string | null;
  customer_name: string | null;
  category_id: string | null;
  source_type: string | null;
  source_id: string | null;
  created_at: string;
}

export interface FinancePayment {
  id: string;
  amount: string;
  paid_at: string;
  method: string | null;
  note: string | null;
}

export async function listFinanceEntries(ctx: ActorContext): Promise<FinanceEntry[]> {
  return (
    await ctx.db.query<FinanceEntry>(
      `select f.id, f.direction, f.status, f.description, f.amount, f.paid_amount, f.currency,
              f.due_date, f.customer_id, c.name as customer_name, f.category_id,
              f.source_type, f.source_id, f.created_at
         from finance_entries f
         left join customers c on c.id = f.customer_id
        where f.organization_id = $1
        order by f.due_date asc`,
      [ctx.organizationId],
    )
  ).rows;
}

export async function getFinanceEntry(
  ctx: ActorContext,
  id: string,
): Promise<{ entry: FinanceEntry; payments: FinancePayment[] } | null> {
  const entry = (
    await ctx.db.query<FinanceEntry>(
      `select f.id, f.direction, f.status, f.description, f.amount, f.paid_amount, f.currency,
              f.due_date, f.customer_id, c.name as customer_name, f.category_id,
              f.source_type, f.source_id, f.created_at
         from finance_entries f
         left join customers c on c.id = f.customer_id
        where f.organization_id = $1 and f.id = $2`,
      [ctx.organizationId, id],
    )
  ).rows[0];
  if (!entry) return null;
  const payments = (
    await ctx.db.query<FinancePayment>(
      `select id, amount, paid_at, method, note from finance_payments
        where organization_id = $1 and entry_id = $2 order by paid_at asc`,
      [ctx.organizationId, id],
    )
  ).rows;
  return { entry, payments };
}

const createEntrySchema = z.object({
  direction: z.enum(["inflow", "outflow"]),
  description: z.string().trim().min(2).max(240),
  amount: z.coerce.number().positive(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  customerId: z.string().uuid().optional().or(z.literal("")),
  categoryId: z.string().uuid().optional().or(z.literal("")),
});

export async function createFinanceEntry(ctx: ActorContext, input: unknown): Promise<Result<FinanceEntry>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para criar lançamentos."));
  }
  const parsed = createEntrySchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;
  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<FinanceEntry>(
        `insert into finance_entries
           (organization_id, direction, status, description, category_id, customer_id, amount, due_date, created_by_kind)
         values ($1,$2,'pending',$3,$4,$5,$6,$7,'user')
         returning id, direction, status, description, amount, paid_amount, currency, due_date,
                   customer_id, null::text as customer_name, category_id, source_type, source_id, created_at`,
        [ctx.organizationId, d.direction, d.description, d.categoryId || null, d.customerId || null, d.amount, d.dueDate],
      )
    ).rows[0]!;
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "finance_entry",
      entityId: row.id,
      action: "created",
      summary: `Lançamento "${row.description}" criado (${row.direction === "inflow" ? "a receber" : "a pagar"}).`,
    });
    return ok(row);
  });
}

const paymentSchema = z.object({
  amount: z.coerce.number().positive(),
  paidAt: z.string().optional(),
  method: z.string().trim().max(40).optional(),
  note: z.string().trim().max(240).optional(),
});

/**
 * Register a payment against an entry. Recomputes paid_amount + status atomically
 * and emits `finance_entry.paid` when the entry is fully settled (automations can
 * react, e.g. advance a work order).
 */
export async function registerPayment(
  ctx: ActorContext,
  entryId: string,
  input: unknown,
): Promise<Result<FinanceEntry>> {
  if (!can(ctx.role, "update")) {
    return err(new DomainError("forbidden", "Sem permissão para registrar pagamentos."));
  }
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados de pagamento inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;

  const outcome = await ctx.db.transaction(async (tx) => {
    const entry = (
      await tx.query<FinanceEntry & { paid_amount: string; amount: string }>(
        `select f.id, f.direction, f.status, f.description, f.amount, f.paid_amount, f.currency,
                f.due_date, f.customer_id, null::text as customer_name, f.category_id,
                f.source_type, f.source_id, f.created_at
           from finance_entries f where f.id = $1 and f.organization_id = $2 for update`,
        [entryId, ctx.organizationId],
      )
    ).rows[0];
    if (!entry) return err(new DomainError("not_found", "Lançamento não encontrado."));
    if (entry.status === "cancelled") {
      return err(new DomainError("invalid_state", "Lançamento cancelado não aceita pagamento."));
    }

    const already = Number(entry.paid_amount);
    const total = Number(entry.amount);
    const remaining = Math.round((total - already) * 100) / 100;
    if (d.amount > remaining + 0.001) {
      return err(
        new DomainError("validation", `Valor excede o saldo em aberto (${remaining.toFixed(2)}).`),
      );
    }

    await tx.query(
      `insert into finance_payments (organization_id, entry_id, amount, paid_at, method, note, created_by_user_id)
       values ($1,$2,$3, coalesce($4::timestamptz, now()), $5, $6, $7)`,
      [ctx.organizationId, entryId, d.amount, d.paidAt || null, d.method || null, d.note || null, ctx.userId],
    );

    const newPaid = Math.round((already + d.amount) * 100) / 100;
    const newStatus = newPaid >= total - 0.001 ? "paid" : newPaid > 0 ? "partially_paid" : entry.status;

    const updated = (
      await tx.query<FinanceEntry>(
        `update finance_entries set paid_amount = $3, status = $4
          where id = $1 and organization_id = $2
          returning id, direction, status, description, amount, paid_amount, currency, due_date,
                    customer_id, null::text as customer_name, category_id, source_type, source_id, created_at`,
        [entryId, ctx.organizationId, newPaid, newStatus],
      )
    ).rows[0]!;

    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "finance_entry",
      entityId: entryId,
      action: "payment_registered",
      summary: `Pagamento de ${d.amount.toFixed(2)} registrado em "${updated.description}" (${newStatus}).`,
      data: { amount: d.amount, method: d.method ?? null },
    });

    let eventId: string | null = null;
    if (newStatus === "paid") {
      eventId = await appendDomainEvent(tx, {
        organizationId: ctx.organizationId,
        type: "finance_entry.paid",
        entityType: "finance_entry",
        entityId: entryId,
        payload: {
          entryId,
          direction: updated.direction,
          amount: updated.amount,
          sourceType: updated.source_type,
          sourceId: updated.source_id,
        },
      });
    }
    return ok({ updated, eventId });
  });

  if (!outcome.ok) return outcome;
  if (outcome.value.eventId) {
    await runAutomationsForEvent(ctx.organizationId, outcome.value.eventId);
  }
  return ok(outcome.value.updated);
}

export async function listFinanceCategories(
  ctx: ActorContext,
): Promise<{ id: string; name: string; direction: "inflow" | "outflow" }[]> {
  return (
    await ctx.db.query<{ id: string; name: string; direction: "inflow" | "outflow" }>(
      "select id, name, direction from finance_categories where organization_id = $1 order by name",
      [ctx.organizationId],
    )
  ).rows;
}
