# OwnFlow

Base para sistemas empresariais personalizados — Core reutilizável + adaptação por cliente.

## Requisitos

- Node 20+ (testado em 24)
- Sem Docker: o banco local é PGlite (Postgres embarcado) servido via protocolo wire.

## Rodando

```bash
npm install
cp .env.example .env      # opcional; os defaults já funcionam
npm run dev                # sobe o db server (:5432) + Next dev, em paralelo
```

App em http://localhost:3000. O banco de dev é recriado/migrado/semeado no boot do db server.

Autenticação real ainda não está conectada (Fase F). Em dev, o usuário ativo é o
dono da organização demo; troque pelo cookie `ownflow_dev_user` (e-mail).

## Verificação

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Estrutura

Ver [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) e o estado atual em
[`docs/BUILD_STATE.md`](docs/BUILD_STATE.md). Regras de engenharia em `CLAUDE.md`.
