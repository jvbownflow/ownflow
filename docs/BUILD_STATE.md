# OwnFlow — Build State

_Registro enxuto para continuidade entre sessões. Não é diário._

## Fase atual

**Fase B — Golden Path** funcional. Iniciando Fase C (expansão do Core).

## Stack / decisões estruturais

- **Next.js 15 (App Router) + React 19 + TypeScript strict + Tailwind v4.**
- **Modular monolith.** `src/core` (kernel) + `src/modules/<domínio>`. Sem microservices.
- **Data layer abstraído** (`src/core/db`): driver **PGlite** (Postgres embarcado, sem Docker/conta) para dev; driver `supabase` reservado para Fase F. Mesmas migrations SQL (`supabase/migrations/*.sql`) valem para os dois.
- **Isolamento organizacional desde o dia 1**: toda tabela de negócio tem `organization_id`. Topologia multi-tenant ainda NÃO decidida; a fronteira já é obrigatória. RLS será adicionada com o driver Supabase.
- **Autorização real server-side** já (`src/core/context.ts` — matriz papel×ação). **Autenticação** é stub de dev (`src/core/session.ts`, cookie `ownflow_dev_user`) até Fase F (Supabase Auth).
- **Automation Engine**: outbox `domain_events` gravado na mesma transação da mudança de estado; dispatcher assíncrono (`src/modules/automation`); execução idempotente por `unique(rule_id, domain_event_id)` em `automation_runs`. Trigger → Conditions → Actions, regras como dados (JSONB).
- **Communication Engine** provider-agnostic (`src/modules/communication`). `devProvider` marca toda mensagem como `simulated`. WhatsApp Cloud = provider futuro, sem `if channel === "whatsapp"` no domínio.
- Financeiro = **gerencial/operacional** (não fiscal). Indicadores do dashboard são **derivados** das tabelas fonte, nunca armazenados.

## Funcional

- Migrations + seed reproduzíveis: `npm run db:seed` / `npm run db:reset`.
- **Golden Path end-to-end**: criar cliente → criar orçamento → **aprovar orçamento** → automação cria ordem de serviço + tarefa + recebível + comunicação (simulada) → tudo rastreável até o orçamento de origem; auditoria e timeline do cliente registram os eventos.
- UI (shell + páginas, SSR): Painel, Clientes (+detalhe agregado), Comercial (pipeline), Orçamentos (+detalhe com aprovação e "operação gerada"), Serviços (+detalhe), Tarefas, Agenda (view unificada tarefas+eventos), Financeiro, Conversas, Automações (regras + execuções).
- Design system sóbrio/denso em `src/app/globals.css` + `src/components/ui.tsx`. Light/dark.

## Validações realizadas

- `npm run typecheck` — limpo.
- `npm run lint` (`next lint`) — limpo.
- `npm test` — 4 testes (`tests/golden-path.test.ts`): fluxo completo, idempotência de re-aprovação, papel `viewer` bloqueado, cálculo de total.
- `npm run build` — produção OK (14 rotas).
- Smoke test runtime: todas as 10 rotas principais + detalhes respondem 200 com dados do seed.

## Bloqueios

Nenhum. Supabase/Vercel/WhatsApp **não** solicitados (correto para a fase).

## Débitos conhecidos / próximas prioridades

1. **Formulários de escrita na UI**: criar cliente, criar/editar orçamento, adicionar itens, registrar pagamento, criar tarefa/evento — hoje só o "Aprovar orçamento" escreve pela UI. Services de domínio já existem para clientes e orçamentos.
2. Guard `server-only` foi removido temporariamente (conflito com tsx nos scripts); reintroduzir via alias de bundler ou subpath import.
3. CRM: transições de estágio como ações de domínio + emissão de eventos (hoje só orçamento emite).
4. Financeiro: ação `registrar pagamento` (tabela `finance_payments` já existe) + recalculo de status.
5. Automações: UI de criação/edição de regras (hoje read-only + seed).
6. Communication: inbound/webhook boundary, handoff humano, thread view.
7. Testes de integração para dashboard/finance e para o Communication Engine.
8. RLS policies (junto com driver Supabase, Fase F).
9. E2E Playwright quando o MCP reconectar (fluxo de aprovação pela UI).

## Comandos

```
npm run db:reset     # recria .data/pglite + seed demo (org "acme-demo")
npm run dev          # localhost:3000
npm run typecheck && npm run lint && npm test && npm run build
```
