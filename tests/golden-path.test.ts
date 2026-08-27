import { beforeAll, describe, expect, it } from "vitest";

process.env.OWNFLOW_DB_DRIVER = "pglite";
process.env.OWNFLOW_PGLITE_DIR = ":memory:";

import { getDatabase } from "@/core/db";
import type { ActorContext } from "@/core/context";
import { runMigrations } from "../scripts/migrate";
import { seed } from "../scripts/seed";
import { createCustomer } from "@/modules/customers/service";
import { createQuote, approveQuote, getQuote } from "@/modules/sales/quotes.service";

let ctx: ActorContext;

beforeAll(async () => {
  await runMigrations();
  await seed();
  const db = getDatabase();
  const org = (await db.query<{ id: string }>("select id from organizations where slug = 'acme-demo'")).rows[0]!;
  const member = (
    await db.query<{ user_id: string; role: ActorContext["role"] }>(
      "select user_id, role from memberships where organization_id = $1 and role = 'owner'",
      [org.id],
    )
  ).rows[0]!;
  ctx = { organizationId: org.id, userId: member.user_id, role: member.role, db };
});

describe("Golden Path: cliente → orçamento → aprovação → operação", () => {
  it("creates a customer", async () => {
    const res = await createCustomer(ctx, { name: "Cliente Teste E2E", status: "active" });
    expect(res.ok).toBe(true);
  });

  it("approving a quote triggers work order, task, receivable and communication", async () => {
    const customer = await createCustomer(ctx, { name: "Golden Cliente", status: "active" });
    if (!customer.ok) throw customer.error;

    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [
        { description: "Serviço de manutenção", quantity: 2, unitPrice: 1500 },
        { description: "Deslocamento", quantity: 1, unitPrice: 300 },
      ],
      discountAmount: 300,
    });
    if (!quote.ok) throw quote.error;
    expect(quote.value.total_amount).toBe("3000.00");

    const approved = await approveQuote(ctx, quote.value.id);
    expect(approved.ok).toBe(true);

    const db = getDatabase();
    const wo = await db.query("select * from work_orders where quote_id = $1", [quote.value.id]);
    expect(wo.rows.length).toBe(1);

    const tasks = await db.query("select * from tasks where quote_id = $1", [quote.value.id]);
    expect(tasks.rows.length).toBeGreaterThanOrEqual(1);

    const receivable = await db.query(
      "select * from finance_entries where source_type = 'quote' and source_id = $1",
      [quote.value.id],
    );
    expect(receivable.rows.length).toBe(1);
    expect((receivable.rows[0] as { amount: string }).amount).toBe("3000.00");

    const messages = await db.query<{ simulated: boolean }>(
      `select m.simulated from comm_messages m
        join comm_conversations cv on cv.id = m.conversation_id
       where cv.customer_id = $1 and m.source_type = 'automation'`,
      [customer.value.id],
    );
    expect(messages.rows.length).toBe(1);
    expect(messages.rows[0]!.simulated).toBe(true);

    const runs = await db.query<{ status: string }>(
      `select r.status from automation_runs r
        join domain_events de on de.id = r.domain_event_id
       where de.entity_id = $1`,
      [quote.value.id],
    );
    expect(runs.rows.every((r) => r.status === "succeeded")).toBe(true);
  });

  it("is idempotent: re-approving an approved quote is rejected", async () => {
    const customer = await createCustomer(ctx, { name: "Idem Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "Item", quantity: 1, unitPrice: 100 }],
    });
    if (!quote.ok) throw quote.error;

    const first = await approveQuote(ctx, quote.value.id);
    expect(first.ok).toBe(true);
    const second = await approveQuote(ctx, quote.value.id);
    expect(second.ok).toBe(false);

    const db = getDatabase();
    const wo = await db.query("select * from work_orders where quote_id = $1", [quote.value.id]);
    expect(wo.rows.length).toBe(1);
  });

  it("viewer role cannot approve", async () => {
    const viewerCtx: ActorContext = { ...ctx, role: "viewer" };
    const customer = await createCustomer(ctx, { name: "Perm Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "Item", quantity: 1, unitPrice: 100 }],
    });
    if (!quote.ok) throw quote.error;
    const res = await approveQuote(viewerCtx, quote.value.id);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("forbidden");
  });
});
