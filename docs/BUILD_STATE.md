# OwnFlow — Build State

_Registro enxuto para continuidade entre sessões. Não é diário._

## Fase atual

**Fase C — Expansão do Core**, em andamento. Golden Path (Fase B) sólido e operável pela UI.

## Stack / decisões estruturais

- **Next.js 15 (App Router) + React 19 + TS strict + Tailwind v4.** Monólito modular: `src/core` (kernel) + `src/modules/<domínio>`.
- **Banco: sempre via protocolo wire Postgres (`pg`).**
  - Dev: `scripts/db-server.ts` sobe **uma** instância PGlite (Postgres embarcado, sem Docker) e a expõe via `PGLiteSocketServer` em `127.0.0.1:5432`. Necessário porque o `next start` roda vários workers — cada um abriria sua própria PGlite sobre o mesmo diretório (não suportado, causava divergência silenciosa entre escrita e leitura).
  - `npm run dev` = `concurrently` [db-server, next dev]. db-server aplica migrations + seed no boot.
  - Testes: driver `pglite` in-process (`OWNFLOW_PGLITE_DIR=:memory:`). `tests/pg-driver-socket.test.ts` cobre à parte o caminho real (`pg` sobre `PGLiteSocketServer` em porta efêmera): migrations, query e rollback de transação pelo protocolo wire.
  - Fase F: trocar `OWNFLOW_DATABASE_URL` pela string do Supabase — nada mais muda.
- **`server-only`** restaurado nos módulos server. Scripts usam `tsx --conditions=react-server` (resolve o marcador para módulo vazio, como o Next em RSC). Vitest usa alias stub.
- Isolamento organizacional: `organization_id` em toda tabela. Multi-tenant topology indefinida. RLS → Fase F.
- Autorização real server-side (`src/core/context.ts`, matriz papel×ação). Autenticação = stub dev (`src/core/session.ts`, cookie `ownflow_dev_user`) até Supabase Auth (Fase F).
- **Automation Engine**: outbox `domain_events` na mesma transação; dispatcher assíncrono; idempotente por `unique(rule_id, domain_event_id)`. Trigger→Conditions→Actions, regras como dados.
- **Communication Engine** provider-agnostic; `devProvider` marca msg como `simulated`. Boundary de recebimento (`receiveInboundMessage`) resolve cliente por telefone, cria/reabre conversa como `pending` (handoff humano) — é o seam que um webhook real chamará na Fase F; hoje só acessível via ação dev "Simular mensagem recebida" (`/conversations`, oculto em produção).
- Financeiro = gerencial/operacional. Indicadores derivados das tabelas fonte.

## Funcional

- **Golden Path E2E pela UI**: aprovar orçamento → OS + tarefa + recebível + comunicação simulada, rastreável até a origem. Verificado via POST real de server action (create customer + approve quote).
- **Escrita pela UI** (server actions + `useActionState`, validação zod, redirect, revalidate):
  - Cliente: criar (`/customers/new`); editar (`/customers/[id]/edit`); registrar notas na timeline.
  - Orçamento: criar com itens dinâmicos + total ao vivo (`/quotes/new`); revisar rascunho (`/quotes/[id]/edit`, só `draft`); aprovar/rejeitar com motivo (`/quotes/[id]`).
  - Oportunidade: criar (`/opportunities/new`); mover no pipeline (`/opportunities`) → eventos `opportunity.stage_changed` / `.won` / `.lost`.
  - Financeiro: criar lançamento (`/finance/new`); registrar pagamento com recálculo de status + evento `finance_entry.paid` (`/finance/[id]`).
  - Tarefa: criar (`/tasks/new`); mudar status (transições validadas) inline.
  - Usuários (`/users`): adicionar membro, alterar papel, ativar/desativar (guarda owner + self, requer `manage`).
  - Automações (`/automations/new`, `/automations/[id]/edit`): criar/editar regra (gatilho + condições + ações parametrizadas), ativar/desativar.
  - Contatos do cliente: adicionar/editar/remover na página do cliente (`ContactsSection`), com contato principal exclusivo por cliente.
  - Oportunidade → orçamento: link "Converter em orçamento" no pipeline abre `/quotes/new?opportunityId=…` com cliente e item pré-preenchidos.
  - Página de detalhe da oportunidade (`/opportunities/[id]`): resumo, orçamentos vinculados, notas na timeline, linha do tempo de auditoria.
- **Automation actions entidade-agnósticas**: `resolveSubject()` normaliza cliente/valor/referência a partir de quote, opportunity ou finance_entry — a mesma ação serve vários gatilhos. UI de condições genérica (campo/operador/valor comparado ao payload do evento); sem condições a regra dispara sempre.
- Primitivos de formulário compartilhados: `src/components/form.tsx`.
- Seed demo mais rico: orçamento pronto para aprovar, lançamentos financeiros, tarefas e evento de agenda (tudo fictício).

## Validações realizadas

- `npm run typecheck` — limpo.
- `npm run lint` — limpo.
- `npm test` — 22 testes (3 arquivos): golden path, idempotência, papel bloqueado, editar cliente + notas, contatos (CRUD + contato principal exclusivo + guarda de papel), revisar rascunho de orçamento, rejeição de orçamento, criar/mover oportunidade, nota na oportunidade, conversão oportunidade→orçamento, pagamentos parcial/total + `finance_entry.paid`, transições de tarefa, equipe/papéis (guardas owner+self), automação entidade-agnóstica em `opportunity.won`, regra desativada inerte, editar regra + condição bloqueando disparo, thread de conversa (automação + resposta manual), recebimento inbound (match por telefone, reabre conversa fechada como pending, canal sem provider falha, guarda de papel), driver `pg` + socket server (migrations/query/rollback pelo protocolo wire).
- `npm run build` — produção OK (27 rotas, incl. `/automations/[id]/edit`, `/opportunities/[id]`).
- Smoke test runtime (`npm run dev`, banco zerado): `/customers`, `/opportunities`, `/opportunities/[id]`, `/quotes`, `/automations`, `/conversations` 200; página do cliente renderiza contatos existentes e formulário de contato; página da oportunidade renderiza orçamentos vinculados e formulário de nota; `/quotes/new?opportunityId=…` pré-preenche cliente e item a partir da oportunidade; `/automations/[id]/edit` carrega nome/gatilho/UI de condições da regra existente; `/conversations` mostra o botão dev "Simular mensagem recebida" (ausente em produção).

## Bloqueios

Nenhum. Supabase/Vercel/WhatsApp não solicitados (correto).

## Débitos conhecidos / próximas prioridades

1. `typedRoutes`: reavaliado nesta sessão — ainda quebra (`href` genérico em `LinkButton`, alvos dinâmicos de `redirect()`). Mantido desativado; exigiria componentes de link genéricos sobre `Route<T>` em vários arquivos.
2. ✔ Teste de integração do `pg-driver` + socket server (`tests/pg-driver-socket.test.ts`).
3. ✔ Editar cliente, revisar rascunho de orçamento, editar contatos do cliente, converter oportunidade → orçamento em um clique.
4. ✔ Automações: editar regra existente + UI de condições (Trigger→**Conditions**→Actions).
5. ✔ Communication: boundary de inbound (`receiveInboundMessage`, seam para webhook real na Fase F), thread view com histórico, handoff humano via status `pending`. Falta: provider real (`whatsapp_cloud`) — depende de credencial externa, fora do escopo local.
6. ✔ CRM: atividades/notas na oportunidade e no cliente pela UI (página de detalhe da oportunidade).
7. `role_permissions` ainda não é consultada — a matriz papel×ação é hardcoded em `context.ts` (fonte única; a tabela fica para customização por org na Fase F).
8. RLS policies (Fase F, com Supabase).
9. E2E Playwright quando o MCP reconectar.
10. DX: primeiro `npm run dev` após `rm .data` leva ~35s (migrate+seed no boot do db server); Next dá retry, mas a 1ª request pode falhar antes disso.

## Comandos

```
npm run dev                       # db-server (:5432) + next dev, concorrentes
npm run db:reset                  # requer db-server no ar: drop schema + migrate + seed
npm run typecheck && npm run lint && npm test && npm run build
```
