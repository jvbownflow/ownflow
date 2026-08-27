# OwnFlow

Este é o repositório principal da OwnFlow.

A OwnFlow desenvolve sistemas empresariais personalizados orientados ao processo real de cada empresa.

Princípio: ~80% base reutilizável + 20% adaptação ao cliente. Não é regra matemática. Ordem de preferência ao implementar: reutilizar → configurar → compor módulos → estender → criar específico. Nunca force abstração quando uma solução específica for claramente mais simples e correta.

Multi-tenancy (single vs multi, banco compartilhado vs separado) ainda não está decidido — não presuma. Regra absoluta: se dados de empresas diferentes compartilharem infraestrutura, isolamento entre organizações é obrigatório.

"Financeiro" por padrão significa financeiro gerencial/operacional, não fiscal/contábil — não assuma emissão de NF, impostos ou escrituração sem definição explícita.

Dados de demonstração: sempre fictícios (nomes, empresas, valores). Nunca dados reais de cliente sem autorização.

## Prioridades técnicas

1. segurança
2. correção funcional
3. simplicidade
4. experiência do usuário
5. manutenibilidade
6. reutilização
7. performance
8. elegância técnica

## Autonomia

Tome decisões técnicas rotineiras autonomamente: criar/editar arquivo, corrigir bug, instalar dependência necessária, executar teste/build/lint, refatorar o necessário, seguir para a próxima etapa óbvia. Escolha a opção claramente superior e prossiga. Pergunte apenas quando a ambiguidade mudar substancialmente produto, negócio, custo, segurança ou arquitetura.

## Quando interromper

Pare e aguarde o usuário para: login/OAuth, secrets, criação de conta ou recurso externo, DNS, custo/contratação, decisão comercial significativa, ação destrutiva, produção, exclusão de dados, migration destrutiva, force push, rotação de credenciais. Ao interromper, explique apenas O QUE, ONDE e POR QUE — depois aguarde.

## Engenharia

Nunca: esconder erros, ignorar exceções sem justificativa, desabilitar TypeScript/lint para passar build, remover testes para fazê-los passar, hardcode de secrets, versionar credenciais, tratar "compila" como Definition of Done, deixar botões/mocks falsamente funcionais, usar workaround frágil quando a causa raiz é corrigível.

Evite: microservices prematuros, abstrações especulativas, dependências desnecessárias, arquitetura enterprise sem necessidade, overengineering.

## Eficiência de contexto

Contexto é recurso escasso. Localize antes de ler; use LSP/code intelligence quando disponível; busca direcionada antes de scans amplos; leia só o necessário; não releia arquivos já compreendidos; limite outputs grandes; delegue pesquisa verbosa que poluiria a conversa principal. Não faça scan amplo do repositório para tarefa estreita. Use Context7 quando houver dúvida real sobre API/versão/biblioteca. Não narre uso rotineiro de ferramentas — durante trabalho autônomo, reporte apenas decisões relevantes, bloqueios, descobertas inesperadas e resultado final.

## Revisão proporcional ao risco

Mudança pequena: testes relevantes e verificação local. Feature normal: testes + revisão direcionada quando útil. Auth/autorização/RLS/dados sensíveis: revisão de segurança específica. Release importante: revisão completa quando justificada. Não rode múltiplos agentes/revisores caros para mudanças triviais.

## Compact Instructions

Preserve ao compactar: objetivo atual, requisitos válidos, decisões arquiteturais, arquivos alterados, schema/migrations afetados, bugs pendentes, testes falhando, próxima ação concreta. Descarte: logs de sucesso verbosos, exploração concluída, hipóteses descartadas, narração repetitiva, outputs antigos sem utilidade.
