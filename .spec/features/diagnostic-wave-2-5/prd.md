<!-- onp-spec:documentation-contract=v1 -->

# PRD: Evolução das ondas 2–5 do Portal APPE

> feature: diagnostic-wave-2-5
> status: revisado

[ADR](adr.md) · [TDD](design.md) · [Pesquisa](research.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Pedido original do cliente

> Use as skills (que você achar mais eficientes e uteis para essas tarefas) para concluir esses problemas do diagnóstico. Sabendo que se alguma tarefa já foi feita, coloque nos teste ( com skill ou com oque já tem de testes no projeto) e passe para a proxima. Revisando se está de acordo com a spec do arquivo [.spec](.spec/) [.agents](.agents/) [APPE-DOCUMENTO-TECNICO-DO-PROJETO (1).md](<.md/APPE-DOCUMENTO-TECNICO-DO-PROJETO (1).md>).

Fonte: pedido no Codex, 2026-12-04. O diagnóstico anexado identifica os itens por DEC-001 a DEC-017.

## Problema, público e contexto

Administradores precisam manter cursos, vagas, inscritos e ementas sem perder histórico; servidores precisam autenticar-se e receber notificações confiáveis; visitantes precisam de detalhes e agenda corretos. A arquitetura existente é HTML/ES modules, Supabase Edge Functions/PostgreSQL e sessão própria APPE.

## Resultados desejados e métricas

Critérios observáveis: operações administrativas atômicas/auditadas; nenhuma vaga além da capacidade; notificações persistidas antes do envio; histórico preservado; critérios AC-024–033 passando. Linha de base quantitativa de falhas e entregabilidade não foi fornecida. Após implantação, medir taxa de falha/retry da outbox e erros das Edge Functions por evento, sem registrar PII ou tokens; definir metas após coleta inicial.

## Requisitos e prioridades

| Requisito | Origem | Prioridade | Critérios |
|---|---|---|---|
| Magic link separado e OAuth Google vinculado a conta existente verificada | DEC-005/006 aprovadas | Alta | AC-024/025 |
| Ementa estruturada, sessões múltiplas, slug estável e migração compatível | DEC-009/010/015 aprovadas | Alta | AC-026/027/030 |
| Histórico, capacidade, operações administrativas e outbox transacional | DEC-001/002/007/008 aprovadas | Alta | AC-028/029/031 |
| XLSX ativo por padrão, cancelados opcionais e validação matrícula por formato/unicidade | DEC-011/013 aprovadas | Alta | AC-032 |
| Conta anonimizada após verificação institucional e expurgo dos artefatos de autenticação em 30 dias | DEC-004/014 aprovadas; implementação na feature anterior | Alta | testes admin-user-anonymization |
| Agenda recebe início/fim estruturados em UTC | diagnóstico e correção de regressão observada | Alta | AC-033 |

## Escopo e exclusões

Inclui evolução de migrations e funções/páginas compartilhadas entre ondas 2–5, mantendo contratos de segurança e sessão própria das ondas 0/1. Exclui deploy, aplicação em banco remoto, configuração de credenciais OAuth Google, base oficial SEAP e política institucional de guarda além do prazo expressamente decidido.

## Regras de produto e domínios

Capacidade positiva; redução abaixo dos ativos revoga inscrições ativas com motivo. Arquivamento lógico preserva inscrições. Campos obrigatórios de publicação: resumo, objetivo geral, conteúdo programático e carga horária; extras são opcionais. Legados permanecem publicados, description vira resumo, pendências bloqueiam edição até completar, capacidade NULL migra para inscritos ativos + 1. Matrícula é validada por formato e unicidade. Exportação inclui dez colunas mínimas e ativos por padrão. Regras anteriores de RBAC, allowlist, sessão própria, auditoria e recuperação de senha continuam válidas; decisões detalhadas no [ADR](adr.md).

## Dependências, riscos e suposições

Supabase Auth configurado com Google, Brevo, Supabase Vault/pg_cron/pg_net para processamento periódico e variáveis de ambiente de produção. O worker também acorda após operações; agendamento recorrente depende dos segredos nomeados na documentação operacional. Risco de migração é mitigado por backfill compatível e transações. Não se presume base institucional para validar matrícula.

## Validação com o cliente

Decisões aprovadas pelo usuário em 2026-12-04: DEC-001, 002, 004/014, 005, 006, 007/008, 009/015, 010, 011/013, 016 e governança compartilhada. Cursos atuais continuam publicados; cursos antigos sem capacidade recebem ativos + 1. Registro literal adicional e impacto estão em [ADR](adr.md) e `decision-*.json`.
