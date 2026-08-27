---
name: ownflow-client-adapter
description: Use only when adapting OwnFlow for a specific client's business process.
---

# OwnFlow Client Adapter

Processo de adaptação:

1. Entender a operação real do cliente.
2. Mapear entrada → processo → saída.
3. Identificar usuários e seus papéis.
4. Identificar dados envolvidos.
5. Identificar gargalos e repetição.
6. Identificar indicadores relevantes.
7. Separar necessidade real de pedido superficial.
8. Mapear a necessidade para módulos existentes do Core.
9. Configurar antes de duplicar; reutilizar sempre que possível.
10. Estender a estrutura existente quando necessário.
11. Criar implementação específica apenas quando justificável.

Preserve a evolução do Core — mudanças específicas de cliente não devem degradar a base reutilizável. Nunca use dados pessoais reais em demos sem autorização explícita.
