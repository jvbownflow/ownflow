/**
 * Development / demo seed. Fictional data only. Never run against production.
 * Idempotent: keyed on the demo organization slug.
 */
import { getDatabase, closeDatabase } from "../src/core/db/index";
import { runMigrations } from "./migrate";

const DEMO_ORG_SLUG = "acme-demo";

export async function seed(): Promise<void> {
  await runMigrations();
  const db = getDatabase();

  const existing = await db.query<{ id: string }>(
    "select id from organizations where slug = $1",
    [DEMO_ORG_SLUG],
  );
  if (existing.rows.length > 0) {
    console.log("Demo data already present — skipping.");
    return;
  }

  await db.transaction(async (tx) => {
    const org = (
      await tx.query<{ id: string }>(
        "insert into organizations (name, slug) values ($1,$2) returning id",
        ["Acme Serviços Industriais", DEMO_ORG_SLUG],
      )
    ).rows[0]!;

    const users = (
      await tx.query<{ id: string; email: string }>(
        `insert into users (email, full_name) values
           ('ana.diretora@acme.example', 'Ana Prado'),
           ('bruno.comercial@acme.example', 'Bruno Salles'),
           ('carla.ops@acme.example', 'Carla Nunes')
         returning id, email`,
      )
    ).rows;
    const byEmail = (e: string) => users.find((u) => u.email === e)!.id;

    await tx.query(
      `insert into memberships (organization_id, user_id, role) values
         ($1,$2,'owner'), ($1,$3,'manager'), ($1,$4,'member')`,
      [org.id, byEmail("ana.diretora@acme.example"), byEmail("bruno.comercial@acme.example"), byEmail("carla.ops@acme.example")],
    );

    const customers = (
      await tx.query<{ id: string; name: string }>(
        `insert into customers (organization_id, name, kind, status, owner_user_id, email, phone) values
           ($1, 'Metalúrgica Horizonte Ltda', 'company', 'active', $2, 'compras@horizonte.example', '+55 11 4002-8922'),
           ($1, 'Construtora Vale Verde', 'company', 'lead', $2, 'contato@valeverde.example', '+55 11 3555-1200'),
           ($1, 'Padaria São João', 'company', 'active', $3, 'joao@saojoao.example', '+55 11 2233-4455')
         returning id, name`,
        [org.id, byEmail("bruno.comercial@acme.example"), byEmail("carla.ops@acme.example")],
      )
    ).rows;
    const cust = (n: string) => customers.find((c) => c.name === n)!.id;

    await tx.query(
      `insert into contacts (organization_id, customer_id, name, role_title, email, phone, is_primary) values
         ($1,$2,'Marcos Lima','Gerente de Compras','marcos.lima@horizonte.example','+55 11 4002-8923', true),
         ($1,$3,'Patrícia Alves','Diretora de Obras','patricia@valeverde.example','+55 11 3555-1201', true)`,
      [org.id, cust("Metalúrgica Horizonte Ltda"), cust("Construtora Vale Verde")],
    );

    await tx.query(
      `insert into opportunities (organization_id, customer_id, title, stage, status, source, owner_user_id, estimated_value, next_step) values
         ($1,$2,'Manutenção preventiva anual','proposal','open','Indicação',$3, 48000, 'Enviar orçamento revisado'),
         ($1,$4,'Instalação de estrutura metálica','qualification','open','Site',$3, 120000, 'Agendar visita técnica')`,
      [org.id, cust("Metalúrgica Horizonte Ltda"), byEmail("bruno.comercial@acme.example"), cust("Construtora Vale Verde")],
    );

    // A quote ready to be approved in the UI — demonstrates the Golden Path.
    const opp = (
      await tx.query<{ id: string }>(
        "select id from opportunities where organization_id = $1 and title = 'Manutenção preventiva anual'",
        [org.id],
      )
    ).rows[0]!;
    const quote = (
      await tx.query<{ id: string }>(
        `insert into quotes
           (organization_id, number, customer_id, opportunity_id, status, owner_user_id,
            discount_amount, subtotal_amount, total_amount, notes, valid_until, sent_at)
         values ($1,'ORC-0001',$2,$3,'sent',$4, 2000, 50000, 48000,
                 'Contrato anual de manutenção preventiva.', current_date + 20, now())
         returning id`,
        [org.id, cust("Metalúrgica Horizonte Ltda"), opp.id, byEmail("bruno.comercial@acme.example")],
      )
    ).rows[0]!;
    await tx.query(
      `insert into quote_items (organization_id, quote_id, position, description, quantity, unit_price, line_total) values
         ($1,$2,0,'Visitas técnicas mensais (12x)',12,3500,42000),
         ($1,$2,1,'Relatórios de inspeção',12,400,4800),
         ($1,$2,2,'Kit de peças de reposição',1,3200,3200)`,
      [org.id, quote.id],
    );

    await tx.query(
      `insert into finance_categories (organization_id, name, direction) values
         ($1,'Serviços prestados','inflow'),
         ($1,'Materiais','outflow'),
         ($1,'Folha','outflow')`,
      [org.id],
    );

    // A few managerial finance entries (fictional) so the module is demoable.
    const matCat = (
      await tx.query<{ id: string }>(
        "select id from finance_categories where organization_id = $1 and name = 'Materiais'",
        [org.id],
      )
    ).rows[0]!;
    await tx.query(
      `insert into finance_entries
         (organization_id, direction, status, description, category_id, customer_id, amount, paid_amount, due_date, competence_date, created_by_kind)
       values
         ($1,'inflow','pending','Serviço avulso — troca de rolamentos', null, $2, 3800, 0, current_date + 12, current_date, 'user'),
         ($1,'inflow','partially_paid','Contrato mensal — Padaria São João', null, $3, 2400, 1200, current_date + 5, current_date, 'user'),
         ($1,'outflow','pending','Compra de aço estrutural', $4, null, 15600, 0, current_date + 8, current_date, 'user'),
         ($1,'outflow','paid','Energia elétrica — galpão', null, null, 2870, 2870, current_date - 3, current_date - 3, 'user')`,
      [org.id, cust("Metalúrgica Horizonte Ltda"), cust("Padaria São João"), matCat.id],
    );

    // Standalone operational tasks + an agenda item.
    await tx.query(
      `insert into tasks (organization_id, title, status, priority, assignee_user_id, due_at, customer_id, created_by_user_id)
       values
         ($1,'Ligar para Construtora Vale Verde sobre visita técnica','todo','high',$2, now() + interval '1 day', $3, $2),
         ($1,'Enviar proposta revisada à Metalúrgica Horizonte','in_progress','urgent',$2, now() + interval '2 days', $4, $2),
         ($1,'Fechar OS do mês anterior','todo','normal',$5, now() - interval '1 day', null, $2)`,
      [
        org.id, byEmail("bruno.comercial@acme.example"), cust("Construtora Vale Verde"),
        cust("Metalúrgica Horizonte Ltda"), byEmail("carla.ops@acme.example"),
      ],
    );
    await tx.query(
      `insert into calendar_events (organization_id, title, description, starts_at, ends_at, owner_user_id, customer_id)
       values ($1,'Visita técnica — Vale Verde','Levantamento para instalação de estrutura metálica',
               now() + interval '3 days' + interval '9 hours', now() + interval '3 days' + interval '11 hours',
               $2, $3)`,
      [org.id, byEmail("bruno.comercial@acme.example"), cust("Construtora Vale Verde")],
    );

    await tx.query(
      `insert into comm_channels (organization_id, kind, provider, display_name, identity) values
         ($1,'whatsapp','dev','WhatsApp Comercial (dev)','+55 11 90000-0000'),
         ($1,'internal','dev','Notas internas', null)`,
      [org.id],
    );

    await tx.query(
      `insert into comm_templates (organization_id, key, channel_kind, body) values
         ($1,'quote_approved','whatsapp','Olá {{contact_name}}, o orçamento {{quote_number}} foi aprovado. Já iniciamos a execução.')`,
      [org.id],
    );

    await tx.query(
      `insert into automation_rules (organization_id, name, description, trigger_event, conditions, actions) values
         ($1,
          'Orçamento aprovado → operação',
          'Ao aprovar um orçamento: cria a ordem de serviço, uma tarefa operacional, o recebível e dispara comunicação ao cliente.',
          'quote.approved',
          '[]'::jsonb,
          $2::jsonb)`,
      [
        org.id,
        JSON.stringify([
          { type: "create_work_order", params: { kind: "service" } },
          { type: "create_task", params: { title: "Planejar execução do serviço", priority: "high", dueInDays: 3 } },
          { type: "create_receivable", params: { category: "Serviços prestados", dueInDays: 30 } },
          { type: "send_communication", params: { templateKey: "quote_approved", channelKind: "whatsapp" } },
        ]),
      ],
    );

    console.log(`Seeded demo org ${org.id} (${DEMO_ORG_SLUG}).`);
  });
}

function isMain(url: string): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return url === new URL(`file://${entry.replace(/\\/g, "/")}`).href;
}

if (isMain(import.meta.url)) {
  seed()
    .then(async () => {
      await closeDatabase();
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
