---
name: ownflow-qa
description: Use to define Definition of Done and verification steps before considering OwnFlow work complete.
---

# OwnFlow QA

Definition of Done é proporcional ao risco da mudança. Quando aplicável, verifique: typecheck, lint, build, testes unitários, integração, E2E, comportamento em runtime, console do navegador, formulários, persistência, refresh, loading/error/empty states, autenticação, autorização, RLS, responsividade, acessibilidade, regressão.

Código que compila não significa feature concluída.

Quando existir aplicação executável, use Playwright para validar fluxos importantes quando isso trouxer valor real.

Use code-review/pr-review-toolkit proporcionalmente ao risco — não rode revisão multi-agente cara para mudanças triviais.
