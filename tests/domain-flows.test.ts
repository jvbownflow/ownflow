import { beforeAll, describe, expect, it } from "vitest";

process.env.OWNFLOW_DB_DRIVER = "pglite";
process.env.OWNFLOW_PGLITE_DIR = ":memory:";

import { getDatabase } from "@/core/db";
import type { ActorContext } from "@/core/context";
import { runMigrations } from "../scripts/migrate";
import { seed } from "../scripts/seed";
import { createCustomer, updateCustomer, addActivity, createContact, updateContact, deleteContact } from "@/modules/customers/service";
import { createQuote, approveQuote, rejectQuote, updateQuoteDraft, getQuote } from "@/modules/sales/quotes.service";
import { createOpportunity, getOpportunity } from "@/modules/crm/opportunities.service";
import { registerPayment, getFinanceEntry, createFinanceEntry } from "@/modules/finance/service";
import { changeOpportunityStage } from "@/modules/crm/opportunities.service";
import { createTask, changeTaskStatus } from "@/modules/tasks/service";
import { inviteMember, changeMemberRole, setMemberActive, listMembers } from "@/modules/identity/service";
import { createRule, setRuleEnabled, listRules, updateRule, getRule } from "@/modules/automation/rules.service";
import {
  getConversation,
  sendManualMessage,
  listConversations,
  receiveInboundMessage,
  setConversationStatus,
} from "@/modules/communication/service";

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

describe("Finance — pagamentos", () => {
  it("partial then full payment updates status and emits paid event", async () => {
    const customer = await createCustomer(ctx, { name: "Pagador SA", status: "active" });
    if (!customer.ok) throw customer.error;
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "Serviço", quantity: 1, unitPrice: 1000 }],
    });
    if (!quote.ok) throw quote.error;
    await approveQuote(ctx, quote.value.id);

    const db = getDatabase();
    const entry = (
      await db.query<{ id: string }>(
        "select id from finance_entries where source_type = 'quote' and source_id = $1",
        [quote.value.id],
      )
    ).rows[0]!;

    const partial = await registerPayment(ctx, entry.id, { amount: 400 });
    expect(partial.ok).toBe(true);
    if (partial.ok) expect(partial.value.status).toBe("partially_paid");

    const over = await registerPayment(ctx, entry.id, { amount: 999 });
    expect(over.ok).toBe(false);

    const rest = await registerPayment(ctx, entry.id, { amount: 600 });
    expect(rest.ok).toBe(true);
    if (rest.ok) expect(rest.value.status).toBe("paid");

    const full = await getFinanceEntry(ctx, entry.id);
    expect(full?.payments.length).toBe(2);

    const events = await db.query(
      "select 1 from domain_events where type = 'finance_entry.paid' and entity_id = $1",
      [entry.id],
    );
    expect(events.rows.length).toBe(1);
  });

  it("manual entry can be created and paid", async () => {
    const created = await createFinanceEntry(ctx, {
      direction: "outflow",
      description: "Compra de materiais",
      amount: 250,
      dueDate: "2026-09-30",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const paid = await registerPayment(ctx, created.value.id, { amount: 250, method: "PIX" });
    expect(paid.ok).toBe(true);
    if (paid.ok) expect(paid.value.status).toBe("paid");
  });
});

describe("Clientes — edição e notas", () => {
  it("updates a customer and adds a timeline note", async () => {
    const c = await createCustomer(ctx, { name: "Antigo Nome", status: "lead" });
    if (!c.ok) throw c.error;

    const updated = await updateCustomer(ctx, c.value.id, {
      name: "Nome Novo Ltda",
      kind: "company",
      status: "active",
      email: "contato@novo.example",
      phone: "",
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.value.name).toBe("Nome Novo Ltda");
      expect(updated.value.status).toBe("active");
    }

    const note = await addActivity(ctx, { content: "Cliente pediu retorno na semana que vem.", customerId: c.value.id });
    expect(note.ok).toBe(true);

    const db = getDatabase();
    const rows = await db.query<{ content: string }>(
      "select content from activities where organization_id = $1 and customer_id = $2 and kind = 'note'",
      [ctx.organizationId, c.value.id],
    );
    expect(rows.rows.some((r) => r.content.includes("retorno na semana"))).toBe(true);

    const viewer: typeof ctx = { ...ctx, role: "viewer" };
    const denied = await updateCustomer(viewer, c.value.id, {
      name: "x", kind: "company", status: "active", email: "", phone: "",
    });
    expect(denied.ok).toBe(false);
  });
});

describe("Sales — revisar rascunho", () => {
  it("edits a draft's items/discount; blocks editing once approved", async () => {
    const customer = await createCustomer(ctx, { name: "Revisão Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "Item A", quantity: 1, unitPrice: 1000 }],
    });
    if (!quote.ok) throw quote.error;

    const revised = await updateQuoteDraft(ctx, quote.value.id, {
      discountAmount: 100,
      items: [
        { description: "Item A revisado", quantity: 2, unitPrice: 1000 },
        { description: "Item B", quantity: 1, unitPrice: 500 },
      ],
    });
    expect(revised.ok).toBe(true);
    if (revised.ok) expect(revised.value.total_amount).toBe("2400.00");

    const after = await getQuote(ctx, quote.value.id);
    expect(after!.items.length).toBe(2);

    await approveQuote(ctx, quote.value.id);
    const late = await updateQuoteDraft(ctx, quote.value.id, {
      items: [{ description: "x", quantity: 1, unitPrice: 1 }],
    });
    expect(late.ok).toBe(false);
  });
});

describe("Sales — rejeição de orçamento", () => {
  it("rejects a sent quote and blocks approval afterwards; no downstream work", async () => {
    const customer = await createCustomer(ctx, { name: "Rejeitador Ltda", status: "active" });
    if (!customer.ok) throw customer.error;
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "Item", quantity: 1, unitPrice: 500 }],
    });
    if (!quote.ok) throw quote.error;

    const rejected = await rejectQuote(ctx, quote.value.id, "Fora do orçamento do cliente");
    expect(rejected.ok).toBe(true);
    if (rejected.ok) expect(rejected.value.status).toBe("rejected");

    const approve = await approveQuote(ctx, quote.value.id);
    expect(approve.ok).toBe(false);

    const db = getDatabase();
    const wo = await db.query("select 1 from work_orders where quote_id = $1", [quote.value.id]);
    expect(wo.rows.length).toBe(0);
  });
});

describe("CRM — criar oportunidade", () => {
  it("creates an opportunity in qualification and audits it", async () => {
    const customer = await createCustomer(ctx, { name: "Prospecto SA", status: "lead" });
    if (!customer.ok) throw customer.error;
    const opp = await createOpportunity(ctx, {
      customerId: customer.value.id,
      title: "Projeto piloto",
      estimatedValue: 25000,
    });
    expect(opp.ok).toBe(true);
    if (opp.ok) {
      expect(opp.value.stage).toBe("qualification");
      expect(opp.value.status).toBe("open");
    }
  });

  it("adds a note to an opportunity timeline", async () => {
    const customer = await createCustomer(ctx, { name: "Nota Prospecto", status: "lead" });
    if (!customer.ok) throw customer.error;
    const opp = await createOpportunity(ctx, { customerId: customer.value.id, title: "Projeto com nota" });
    if (!opp.ok) throw opp.error;

    const note = await addActivity(ctx, { content: "Ligar na sexta-feira.", opportunityId: opp.value.id });
    expect(note.ok).toBe(true);

    const db = getDatabase();
    const rows = await db.query<{ content: string }>(
      "select content from activities where organization_id = $1 and opportunity_id = $2 and kind = 'note'",
      [ctx.organizationId, opp.value.id],
    );
    expect(rows.rows.some((r) => r.content.includes("Ligar na sexta"))).toBe(true);
  });
});

describe("CRM — transição de estágio", () => {
  it("moving to won closes the opportunity and emits events", async () => {
    const db = getDatabase();
    const opp = (
      await db.query<{ id: string }>(
        "select id from opportunities where organization_id = $1 and status = 'open' limit 1",
        [ctx.organizationId],
      )
    ).rows[0]!;

    const moved = await changeOpportunityStage(ctx, opp.id, "won");
    expect(moved.ok).toBe(true);
    if (moved.ok) {
      expect(moved.value.status).toBe("won");
      expect(moved.value.closed_at).not.toBeNull();
    }

    const again = await changeOpportunityStage(ctx, opp.id, "negotiation");
    expect(again.ok).toBe(false);

    const events = await db.query(
      "select type from domain_events where entity_type = 'opportunity' and entity_id = $1",
      [opp.id],
    );
    const types = events.rows.map((r) => (r as { type: string }).type);
    expect(types).toContain("opportunity.stage_changed");
    expect(types).toContain("opportunity.won");
  });
});

describe("Clientes — contatos", () => {
  it("adds, edits and removes a contact; a second primary demotes the first", async () => {
    const customer = await createCustomer(ctx, { name: "Contatos SA", status: "active" });
    if (!customer.ok) throw customer.error;

    const c1 = await createContact(ctx, customer.value.id, { name: "Fulano", email: "fulano@example.com", isPrimary: true });
    expect(c1.ok).toBe(true);
    if (!c1.ok) return;
    expect(c1.value.is_primary).toBe(true);

    const c2 = await createContact(ctx, customer.value.id, { name: "Ciclana", isPrimary: true });
    expect(c2.ok).toBe(true);

    const db = getDatabase();
    const primaries = await db.query<{ id: string }>(
      "select id from contacts where organization_id = $1 and customer_id = $2 and is_primary",
      [ctx.organizationId, customer.value.id],
    );
    expect(primaries.rows.length).toBe(1);
    expect(primaries.rows[0]!.id).toBe(c2.ok ? c2.value.id : undefined);

    const updated = await updateContact(ctx, c1.value.id, { name: "Fulano de Tal", roleTitle: "Compras" });
    expect(updated.ok).toBe(true);
    if (updated.ok) expect(updated.value.role_title).toBe("Compras");

    const removed = await deleteContact(ctx, c1.value.id);
    expect(removed.ok).toBe(true);

    const viewer: typeof ctx = { ...ctx, role: "viewer" };
    const denied = await createContact(viewer, customer.value.id, { name: "Sem permissão" });
    expect(denied.ok).toBe(false);
  });
});

describe("CRM — converter oportunidade em orçamento", () => {
  it("creates a quote pre-filled from an opportunity, linked by opportunity_id", async () => {
    const customer = await createCustomer(ctx, { name: "Conversão SA", status: "active" });
    if (!customer.ok) throw customer.error;
    const opp = await createOpportunity(ctx, {
      customerId: customer.value.id,
      title: "Reforma completa",
      estimatedValue: 8000,
    });
    if (!opp.ok) throw opp.error;

    const found = await getOpportunity(ctx, opp.value.id);
    expect(found?.customer_id).toBe(customer.value.id);

    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      opportunityId: opp.value.id,
      items: [{ description: found!.title, quantity: 1, unitPrice: Number(found!.estimated_value) }],
    });
    expect(quote.ok).toBe(true);
    if (quote.ok) {
      expect(quote.value.opportunity_id).toBe(opp.value.id);
      expect(Number(quote.value.total_amount)).toBe(8000);
    }
  });
});

describe("Identidade — equipe e papéis", () => {
  it("invites a member, changes role, deactivates; guards owner + self", async () => {
    const invited = await inviteMember(ctx, {
      fullName: "Diego Testador",
      email: "Diego.Testador@acme.example",
      role: "member",
    });
    expect(invited.ok).toBe(true);
    if (!invited.ok) return;
    expect(invited.value.role).toBe("member");
    expect(invited.value.email).toBe("diego.testador@acme.example");

    const dup = await inviteMember(ctx, {
      fullName: "Diego Testador",
      email: "diego.testador@acme.example",
      role: "viewer",
    });
    expect(dup.ok).toBe(false);

    const promoted = await changeMemberRole(ctx, invited.value.user_id, "manager");
    expect(promoted.ok).toBe(true);
    if (promoted.ok) expect(promoted.value.role).toBe("manager");

    const selfChange = await changeMemberRole(ctx, ctx.userId, "viewer");
    expect(selfChange.ok).toBe(false);

    const ownerChange = await changeMemberRole(ctx, invited.value.user_id, "owner" as never);
    expect(ownerChange.ok).toBe(false);

    const off = await setMemberActive(ctx, invited.value.user_id, false);
    expect(off.ok).toBe(true);
    if (off.ok) expect(off.value.is_active).toBe(false);

    const nonAdmin: typeof ctx = { ...ctx, role: "member" };
    const denied = await inviteMember(nonAdmin, {
      fullName: "X", email: "x@acme.example", role: "viewer",
    });
    expect(denied.ok).toBe(false);

    const members = await listMembers(ctx);
    expect(members.some((m) => m.email === "diego.testador@acme.example")).toBe(true);
  });
});

describe("Automações — configuração e disparo entidade-agnóstico", () => {
  it("a rule created for opportunity.won fires a task on that trigger", async () => {
    const rule = await createRule(ctx, {
      name: "Oportunidade ganha → tarefa de kickoff",
      triggerEvent: "opportunity.won",
      actions: [{ type: "create_task", params: { title: "Agendar kickoff", priority: "high", dueInDays: 2 } }],
    });
    expect(rule.ok).toBe(true);
    if (!rule.ok) return;

    const customer = await createCustomer(ctx, { name: "Kickoff Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const opp = await createOpportunity(ctx, {
      customerId: customer.value.id,
      title: "Projeto grande",
      estimatedValue: 90000,
    });
    if (!opp.ok) throw opp.error;

    const won = await changeOpportunityStage(ctx, opp.value.id, "won");
    expect(won.ok).toBe(true);

    const db = getDatabase();
    const tasks = await db.query<{ title: string }>(
      "select title from tasks where organization_id = $1 and customer_id = $2",
      [ctx.organizationId, customer.value.id],
    );
    expect(tasks.rows.some((t) => t.title === "Agendar kickoff")).toBe(true);
  });

  it("disabled rule does not fire", async () => {
    const rule = await createRule(ctx, {
      name: "Regra desligada",
      triggerEvent: "quote.approved",
      isEnabled: false,
      actions: [{ type: "create_task", params: { title: "Não deveria existir", priority: "low", dueInDays: 1 } }],
    });
    if (!rule.ok) throw rule.error;
    await setRuleEnabled(ctx, rule.value.id, false);

    const customer = await createCustomer(ctx, { name: "Desligada Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "x", quantity: 1, unitPrice: 100 }],
    });
    if (!quote.ok) throw quote.error;
    await approveQuote(ctx, quote.value.id);

    const db = getDatabase();
    const bad = await db.query("select 1 from tasks where organization_id = $1 and title = 'Não deveria existir'", [
      ctx.organizationId,
    ]);
    expect(bad.rows.length).toBe(0);

    const rules = await listRules(ctx);
    expect(rules.some((r) => r.name === "Regra desligada" && !r.is_enabled)).toBe(true);
  });

  it("edits a rule's trigger/actions/conditions; a failing condition skips the run", async () => {
    const rule = await createRule(ctx, {
      name: "Editável",
      triggerEvent: "opportunity.won",
      actions: [{ type: "create_task", params: { title: "Original", priority: "low", dueInDays: 1 } }],
    });
    if (!rule.ok) throw rule.error;

    const updated = await updateRule(ctx, rule.value.id, {
      name: "Editável",
      triggerEvent: "opportunity.won",
      conditions: [{ field: "estimatedValue", op: "gte", value: "999999" }],
      actions: [{ type: "create_task", params: { title: "Só se grande", priority: "high", dueInDays: 1 } }],
    });
    expect(updated.ok).toBe(true);

    const fetched = await getRule(ctx, rule.value.id);
    expect(fetched?.conditions).toEqual([{ field: "estimatedValue", op: "gte", value: "999999" }]);

    const customer = await createCustomer(ctx, { name: "Condição Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const opp = await createOpportunity(ctx, {
      customerId: customer.value.id,
      title: "Projeto pequeno",
      estimatedValue: 500,
    });
    if (!opp.ok) throw opp.error;
    await changeOpportunityStage(ctx, opp.value.id, "won");

    const db = getDatabase();
    const bad = await db.query(
      "select 1 from tasks where organization_id = $1 and title = 'Só se grande'",
      [ctx.organizationId],
    );
    expect(bad.rows.length).toBe(0);

    const viewer: typeof ctx = { ...ctx, role: "viewer" };
    const denied = await updateRule(viewer, rule.value.id, {
      name: "x", triggerEvent: "opportunity.won", actions: [{ type: "create_task", params: { title: "x", priority: "low", dueInDays: 1 } }],
    });
    expect(denied.ok).toBe(false);
  });
});

describe("Communication — thread manual", () => {
  it("automation opens a conversation; a manual reply lands in the same thread", async () => {
    const customer = await createCustomer(ctx, { name: "Conversa Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const db = getDatabase();
    await db.query(
      `insert into contacts (organization_id, customer_id, name, phone, is_primary)
       values ($1,$2,'Contato',' +55 11 90000-1111', true)`,
      [ctx.organizationId, customer.value.id],
    );
    const quote = await createQuote(ctx, {
      customerId: customer.value.id,
      items: [{ description: "Serviço", quantity: 1, unitPrice: 800 }],
    });
    if (!quote.ok) throw quote.error;
    await approveQuote(ctx, quote.value.id); // seed rule sends the automated message

    const convs = await listConversations(ctx);
    const conv = convs.find((c) => c.customer_id === customer.value.id);
    expect(conv).toBeTruthy();

    const before = await getConversation(ctx, conv!.id);
    const countBefore = before!.messages.length;
    expect(countBefore).toBeGreaterThanOrEqual(1);
    expect(before!.messages[0]!.source_type).toBe("automation");

    const sent = await sendManualMessage(ctx, conv!.id, { body: "Podemos agendar a visita para terça?" });
    expect(sent.ok).toBe(true);
    if (sent.ok) expect(sent.value.simulated).toBe(true);

    const after = await getConversation(ctx, conv!.id);
    expect(after!.messages.length).toBe(countBefore + 1);
    const last = after!.messages[after!.messages.length - 1]!;
    expect(last.direction).toBe("outbound");
    expect(last.source_type).toBe("manual");
    expect(last.sender_name).toBeTruthy();

    const empty = await sendManualMessage(ctx, conv!.id, { body: "   " });
    expect(empty.ok).toBe(false);

    const bogus = await sendManualMessage(ctx, "00000000-0000-0000-0000-000000000000", { body: "oi" });
    expect(bogus.ok).toBe(false);
  });
});

describe("Communication — recebimento inbound (boundary de webhook)", () => {
  it("matches an existing contact by phone, reopens a closed thread as pending", async () => {
    const customer = await createCustomer(ctx, { name: "Inbound Cliente", status: "active" });
    if (!customer.ok) throw customer.error;
    const db = getDatabase();
    await db.query(
      `insert into contacts (organization_id, customer_id, name, phone, is_primary)
       values ($1,$2,'Contato Inbound','+55 11 98888-2222', true)`,
      [ctx.organizationId, customer.value.id],
    );

    const first = await receiveInboundMessage(ctx, {
      channelKind: "whatsapp",
      fromIdentity: "+55 11 98888-2222",
      body: "Oi, ainda estão atendendo?",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const opened = await getConversation(ctx, first.value.conversationId);
    expect(opened?.conversation.customer_id).toBe(customer.value.id);
    expect(opened?.conversation.status).toBe("pending");
    expect(opened?.messages[0]?.direction).toBe("inbound");
    expect(opened?.messages[0]?.simulated).toBe(true);

    const closed = await setConversationStatus(ctx, first.value.conversationId, "closed");
    expect(closed.ok).toBe(true);

    const second = await receiveInboundMessage(ctx, {
      channelKind: "whatsapp",
      fromIdentity: "+55 11 98888-2222",
      body: "Voltei, alguém pode me ajudar?",
    });
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.value.conversationId).toBe(first.value.conversationId);

    const reopened = await getConversation(ctx, first.value.conversationId);
    expect(reopened?.conversation.status).toBe("pending");
    expect(reopened?.messages.length).toBe(2);

    const unknownChannel = await receiveInboundMessage(ctx, {
      channelKind: "sms",
      fromIdentity: "+55 11 98888-2222",
      body: "canal sem provider ativo",
    });
    expect(unknownChannel.ok).toBe(false);

    const viewer: typeof ctx = { ...ctx, role: "viewer" };
    const denied = await receiveInboundMessage(viewer, {
      channelKind: "whatsapp",
      fromIdentity: "+55 11 98888-2222",
      body: "sem permissão",
    });
    expect(denied.ok).toBe(false);
  });
});

describe("Tarefas", () => {
  it("create and walk through valid transitions; rejects invalid ones", async () => {
    const t = await createTask(ctx, { title: "Revisar contrato", priority: "high" });
    expect(t.ok).toBe(true);
    if (!t.ok) return;

    const bad = await changeTaskStatus(ctx, t.value.id, "cancelled");
    expect(bad.ok).toBe(true); // todo -> cancelled is allowed

    const reopen = await changeTaskStatus(ctx, t.value.id, "todo");
    expect(reopen.ok).toBe(true);

    const start = await changeTaskStatus(ctx, t.value.id, "in_progress");
    expect(start.ok).toBe(true);
    const done = await changeTaskStatus(ctx, t.value.id, "done");
    expect(done.ok).toBe(true);
    if (done.ok) expect(done.value.completed_at).not.toBeNull();

    const illegal = await changeTaskStatus(ctx, t.value.id, "cancelled");
    expect(illegal.ok).toBe(false); // done -> cancelled not allowed
  });
});
