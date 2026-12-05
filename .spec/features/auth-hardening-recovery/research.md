<!-- onp-spec:documentation-contract=v1 -->

# Pesquisa: Auth hardening recovery
> feature: auth-hardening-recovery
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Pergunta e hipótese
A recuperação pode revelar contas e aceitar reuso concorrente. Testes contratuais e RPC provam uniformidade e atomicidade.

## Concorrentes e alternativas
Não aplicável: correção dos fluxos existentes, sem seleção de fornecedor.

## Evidências e dados
Diagnóstico de 2026-12-04 observou delivered diferenciador, senha mínima 6, ausência de revogação e consumo em queries separadas.

## Viabilidade matemática e estatística
Não aplicável: regras determinísticas e transação atômica, sem estimativa populacional.

## Proposta e alternativas ao pedido
Manter hash/token atual e adicionar RPC atômica; evita dependência de nova plataforma.

## Decisão e experimento
DEC-016 aprovado. Testes Node cobrem limites de senha e contratos SQL/handler; staging necessário para concorrência de banco.
