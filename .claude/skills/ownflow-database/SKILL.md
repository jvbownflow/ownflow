---
name: ownflow-database
description: Use when working with PostgreSQL, Supabase, schema, migrations, queries, auth, authorization, or storage in OwnFlow.
---

# OwnFlow Database

- Modelagem consistente: constraints, foreign keys, indexes justificáveis.
- Migrations reproduzíveis; preserve integridade e use transações quando necessário.
- Considere concorrência e auditoria quando relevante; soft delete só quando necessário.
- Quando múltiplas empresas compartilharem infraestrutura: ownership organizacional explícito, isolamento rígido, RLS apropriado, nenhuma leitura ou escrita cruzada entre organizações.
- Consulte a skill supabase-postgres-best-practices para regras detalhadas de Postgres/Supabase antes de escrever schema, RLS ou migrations.
