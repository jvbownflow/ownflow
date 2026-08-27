---
name: ownflow-context-efficiency
description: Manual workflow to audit and optimize context usage for a task or session. Invoke explicitly for large investigations or when asked to optimize context consumption.
disable-model-invocation: true
---

# OwnFlow Context Efficiency

Ao ser invocada manualmente, analise a tarefa/sessão atual e recomende:

- Escopo mínimo necessário para a tarefa.
- Uso de LSP/code intelligence em vez de leitura ampla.
- Buscas direcionadas em vez de scans amplos.
- Quais arquivos são realmente necessários.
- Possibilidade de delegar pesquisa verbosa a um subagente/fork.
- Outputs grandes que devem ser filtrados ou resumidos.
- Se `/compact` ou `/clear` é apropriado agora.
- Ferramentas ou MCPs carregados sem necessidade.

Esta skill não deve ser acionada automaticamente durante tarefas normais.
