---
name: ownflow-architecture
description: Use when designing architecture, module boundaries, abstractions, structural reorganization, or extensibility decisions in OwnFlow.
---

# OwnFlow Architecture

- Core reutilizável é a base; módulos independentes só quando justificável.
- Configuração antes de duplicação.
- Baixo acoplamento, responsabilidades claras.
- Projete pensando em evolução futura, mas sem abstrações prematuras.
- Evite duplicação de lógica entre clientes — prefira parametrizar o Core.
- Evite microservices desnecessários e overengineering.
- Escolha a solução mais simples que preserve qualidade e extensibilidade real.
