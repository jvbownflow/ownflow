# OwnFlow — Arquitetura (visão rápida)

Detalhes vivos de estado em [`BUILD_STATE.md`](./BUILD_STATE.md). Regras de trabalho em `CLAUDE.md`.

## Camadas

O app fala com o banco sempre via protocolo wire Postgres (`pg`). Em dev,
`scripts/db-server.ts` sobe uma única instância PGlite e a serve em `:5432`
(vários workers do Next não podem compartilhar uma PGlite em processo). Em
produção (Fase F), `OWNFLOW_DATABASE_URL` aponta para o Supabase.

```
src/
  core/            Kernel: db (pg-driver + pglite-driver), context (autorização), session (auth dev),
                   events (outbox + auditoria), result (Result<T> explícito)
  modules/<x>/     Domínio + casos de uso + acesso a dados de um contexto
    customers/     service.ts
    sales/         quotes.service.ts        (createQuote, approveQuote -> emite quote.approved)
    automation/    dispatcher.ts, actions.ts (Trigger -> Conditions -> Actions)
    communication/ engine.ts, provider.ts   (provider-agnostic; devProvider = simulado)
    dashboard/     queries.ts               (indicadores derivados)
  components/      UI primitives
  app/(app)/       Rotas SSR + server actions
supabase/migrations/  SQL numerado, fonte única do schema (PGlite e Supabase)
scripts/          migrate, seed, reset
tests/            golden-path.test.ts
```

## Fluxo do Golden Path

1. `approveQuote()` abre transação: valida estado → `update quotes status=approved` → `appendAudit` → `appendDomainEvent('quote.approved')`. Commit.
2. Fora da transação: `runAutomationsForEvent()` carrega regras com `trigger_event='quote.approved'`, reivindica `automation_runs` (idempotência), avalia condições, roda as actions numa transação própria.
3. Actions: `create_work_order`, `create_task`, `create_receivable`, `send_communication` — cada uma mantém `source_type/source_id` apontando para o orçamento.
4. Dashboards leem o estado resultante; nenhum número é "atualizado" por uma action.

## Princípios

- Regra de negócio no domínio, nunca em componente React.
- Mudança de estado relevante = ação de domínio + evento, nunca update de campo solto.
- Autorização sempre server-side (`can(role, action)`); esconder UI não é autorização.
- Adaptação por cliente: configuração/labels (`work_orders.kind`, templates, regras JSONB) antes de duplicar. Nada específico de cliente dentro do Core.
