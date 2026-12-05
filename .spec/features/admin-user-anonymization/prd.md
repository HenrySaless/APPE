<!-- onp-spec:documentation-contract=v1 -->

# PRD: Admin user anonymization
> feature: admin-user-anonymization
> status: revisado

[ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Pedido original do cliente
> Administradores precisam buscar contas de forma paginada e anonimizar conta com e-mail inacessível após validação institucional externa, liberando e-mail e matrícula e preservando contagens históricas; revogar acesso e expurgar tokens/sessões em 30 dias.

## Problema, público e contexto
Não há busca administrativa nem fluxo para servidor que perdeu o e-mail antigo; exclusão física apagaria inscrição histórica por cascade.

## Resultados desejados e métricas
AC-022/023 comprovam busca paginada, liberação dos identificadores, revogação de credenciais e preservação das linhas de inscrição.

## Requisitos e prioridades
| Requisito | Origem | Prioridade | Critério |
|---|---|---|---|
| Busca paginada até 50 sem secrets | Diagnóstico AC-022 | P0 | AC-022 |
| Anonimização após atestação externa com retenção 30 dias | DEC-004/014 aprovadas | P0 | AC-023 |

## Escopo e exclusões
Busca e anonimização. Admin fornece atestação de validação externa e código de motivo; não se implementa verificação de identidade pelo portal.

## Regras de produto e domínios
Manter enrollment rows para contagem histórica; não registrar e-mail, matrícula ou nome anterior na auditoria.

## Dependências, riscos e suposições
Purga precisa de execução diária agendada no Postgres. Retenção de auditoria sem PII conforme política vigente.

## Validação com o cliente
Usuário aprovou anonimização após validação institucional externa e purga de tokens/sessões em 30 dias, 2026-12-04.
