# OwnFlow — Build State

_Registro enxuto para continuidade entre sessões. Não é diário._

## Fase atual

**Fase C — Expansão do Core**, em andamento. Golden Path (Fase B) sólido e operável pela UI.

## Stack / decisões estruturais

- **Next.js 15 (App Router) + React 19 + TS strict + Tailwind v4.** Monólito modular: `src/core` (kernel) + `src/modules/<domínio>`.
- **Banco: sempre via protocolo wire Postgres (`pg`).**
  - Dev: `scripts/db-server.ts` sobe **uma** instância PGlite (Postgres embarcado, sem Docker) e a expõe via `PGLiteSocketServer` em `127.0.0.1:5432`. Necessário porque o `next start` roda vários workers — cada um abriria sua própria PGlite sobre o mesmo diretório (não suportado, causava divergência silenciosa entre escrita e leitura).
  - `npm run dev` = `concurrently` [db-server, next dev]. db-server aplica migrations + seed no boot.
  - Testes: driver `pglite` in-process (`OWNFLOW_PGLITE_DIR=:memory:`).
  - Fase F: trocar `OWNFLOW_DATABASE_URL` pela string do Supabase — nada mais muda.
- **`server-only`** restaurado nos módulos server. Scripts usam `tsx --conditions=react-server` (resolve o marcador para módulo vazio, como o Next em RSC). Vitest usa alias stub.
- Isolamento organizacional: `organization_id` em toda tabela. Multi-tenant topology indefinida. RLS → Fase F.
- Autorização real server-side (`src/core/context.ts`, matriz papel×ação). Autenticação = stub dev (`src/core/session.ts`, cookie `ownflow_dev_user`) até Supabase Auth (Fase F).
- **Automation Engine**: outbox `domain_events` na mesma transação; dispatcher assíncrono; idempotente por `unique(rule_id, domain_event_id)`. Trigger→Conditions→Actions, regras como dados.
- **Communication Engine** provider-agnostic; `devProvider` marca msg como `simulated`.
- Financeiro = gerencial/operacional. Indicadores derivados das tabelas fonte.

## Funcional

- **Golden Path E2E pela UI**: aprovar orçamento → OS + tarefa + recebível + comunicação simulada, rastreável até a origem. Verificado via POST real de server action (create customer + approve quote).
- **Escrita pela UI** (server actions + `useActionState`, validação, redirect, revalidate):
  - Criar cliente (`/customers/new`).
  - Criar orçamento com itens dinâmicos e total ao vivo (`/quotes/new`).
  - Criar lançamento financeiro (`/finance/new`); **registrar pagamento** com recálculo de status e evento `finance_entry.paid` (`/finance/[id]`).
  - Criar tarefa (`/tasks/new`); mudar status da tarefa (transições validadas) inline na lista.
  - Mover oportunidade no pipeline (`/opportunities`) como ação de domínio → eventos `opportunity.stage_changed` / `opportunity.won` / `opportunity.lost`.
- Primitivos de formulário compartilhados: `src/components/form.tsx`.
- Seed demo mais rico: orçamento pronto para aprovar, lançamentos financeiros, tarefas e evento de agenda (tudo fictício).

## Validações realizadas

- `npm run typecheck` — limpo.
- `npm run lint` — limpo.
- `npm test` — 11 testes (2 arquivos): golden path, idempotência, papel bloqueado, rejeição de orçamento, criar/mover oportunidade, pagamentos parcial/total + `finance_entry.paid`, transições de tarefa, equipe/papéis (guardas owner+self).
- `npm run build` — produção OK (19 rotas).
- Smoke test runtime (`next start` + db-server): todas as rotas 200, zero console errors; server actions de criar cliente, aprovar orçamento e criar oportunidade verificados end-to-end (persistência + visibilidade entre workers).

## Bloqueios

Nenhum. Supabase/Vercel/WhatsApp não solicitados (correto).

## Débitos conhecidos / próximas prioridades

1. `typedRoutes` desativado (atrito com `redirect()` dinâmico). Reavaliar.
2. Sem teste automatizado do `pg-driver` + socket server (só verificação manual). Adicionar teste de integração que sobe PGlite+socket.
3. Editar cliente / editar orçamento (rascunho) pela UI.
4. Automações: UI de criação/edição de regras (hoje read-only + seed); condições só suportam ops simples.
5. Communication: inbound/webhook boundary, thread view com histórico, handoff humano.
6. CRM: atividades/notas na oportunidade e no cliente pela UI.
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
