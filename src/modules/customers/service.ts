import "server-only";
import { z } from "zod";
import type { ActorContext } from "@/core/context";
import { can } from "@/core/context";
import { DomainError, err, ok, type Result } from "@/core/result";
import { appendAudit } from "@/core/events";

export interface Customer {
  id: string;
  name: string;
  kind: "company" | "person";
  status: "lead" | "active" | "inactive" | "archived";
  owner_user_id: string | null;
  email: string | null;
  phone: string | null;
  created_at: string;
}

export async function listCustomers(ctx: ActorContext): Promise<Customer[]> {
  const res = await ctx.db.query<Customer>(
    `select id, name, kind, status, owner_user_id, email, phone, created_at
       from customers
      where organization_id = $1
      order by name asc`,
    [ctx.organizationId],
  );
  return res.rows;
}

export async function getCustomer(ctx: ActorContext, id: string): Promise<Customer | null> {
  const res = await ctx.db.query<Customer>(
    `select id, name, kind, status, owner_user_id, email, phone, created_at
       from customers where organization_id = $1 and id = $2`,
    [ctx.organizationId, id],
  );
  return res.rows[0] ?? null;
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(200),
  kind: z.enum(["company", "person"]).default("company"),
  status: z.enum(["lead", "active", "inactive", "archived"]).default("lead"),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
});

export async function createCustomer(
  ctx: ActorContext,
  input: unknown,
): Promise<Result<Customer>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para criar clientes."));
  }
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<Customer>(
        `insert into customers (organization_id, name, kind, status, owner_user_id, email, phone)
         values ($1,$2,$3,$4,$5,$6,$7)
         returning id, name, kind, status, owner_user_id, email, phone, created_at`,
        [ctx.organizationId, d.name, d.kind, d.status, ctx.userId, d.email || null, d.phone || null],
      )
    ).rows[0]!;
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "customer",
      entityId: row.id,
      action: "created",
      summary: `Cliente "${row.name}" criado.`,
    });
    return ok(row);
  });
}

const updateSchema = z.object({
  name: z.string().trim().min(2).max(200),
  kind: z.enum(["company", "person"]),
  status: z.enum(["lead", "active", "inactive", "archived"]),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
});

export async function updateCustomer(
  ctx: ActorContext,
  id: string,
  input: unknown,
): Promise<Result<Customer>> {
  if (!can(ctx.role, "update")) {
    return err(new DomainError("forbidden", "Sem permissão para editar clientes."));
  }
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) {
    return err(new DomainError("validation", "Dados inválidos.", { issues: parsed.error.flatten() }));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    const row = (
      await tx.query<Customer>(
        `update customers set name = $3, kind = $4, status = $5, email = $6, phone = $7
          where id = $1 and organization_id = $2
          returning id, name, kind, status, owner_user_id, email, phone, created_at`,
        [id, ctx.organizationId, d.name, d.kind, d.status, d.email || null, d.phone || null],
      )
    ).rows[0];
    if (!row) return err(new DomainError("not_found", "Cliente não encontrado."));
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: "customer",
      entityId: id,
      action: "updated",
      summary: `Cliente "${row.name}" atualizado.`,
    });
    return ok(row);
  });
}

const noteSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  customerId: z.string().uuid().optional(),
  opportunityId: z.string().uuid().optional(),
});

/** Adds a free-text activity/note to a customer and/or opportunity timeline. */
export async function addActivity(ctx: ActorContext, input: unknown): Promise<Result<{ id: string }>> {
  if (!can(ctx.role, "create")) {
    return err(new DomainError("forbidden", "Sem permissão para registrar notas."));
  }
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success || (!parsed.data.customerId && !parsed.data.opportunityId)) {
    return err(new DomainError("validation", "Nota inválida."));
  }
  const d = parsed.data;

  return ctx.db.transaction(async (tx) => {
    if (d.customerId) {
      const owns = await tx.query("select 1 from customers where id = $1 and organization_id = $2", [
        d.customerId,
        ctx.organizationId,
      ]);
      if (owns.rows.length === 0) return err(new DomainError("not_found", "Cliente não encontrado."));
    }
    const row = (
      await tx.query<{ id: string }>(
        `insert into activities (organization_id, customer_id, opportunity_id, kind, content, actor_user_id)
         values ($1,$2,$3,'note',$4,$5) returning id`,
        [ctx.organizationId, d.customerId ?? null, d.opportunityId ?? null, d.content, ctx.userId],
      )
    ).rows[0]!;
    await appendAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      entityType: d.opportunityId ? "opportunity" : "customer",
      entityId: (d.opportunityId ?? d.customerId)!,
      action: "note_added",
      summary: `Nota: ${d.content.slice(0, 80)}${d.content.length > 80 ? "…" : ""}`,
    });
    return ok(row);
  });
}
