// server-only: this module must never be imported by a client component.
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
