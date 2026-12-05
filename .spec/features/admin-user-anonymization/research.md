<!-- onp-spec:documentation-contract=v1 -->

# Pesquisa: Admin user anonymization
> feature: admin-user-anonymization
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Pergunta e hipótese
É possível liberar e-mail/matrícula e manter contagem histórica sem preservar PII? O modelo tem relações por user_id e campos únicos em portal_users.

## Concorrentes e alternativas
Não aplicável: regra institucional definida pelo usuário, não comparação de produto.

## Evidências e dados
DDL local mostra course_enrollments.user_id com ON DELETE CASCADE e índices únicos em e-mail/matrícula. A remoção física apagaria as inscrições.

## Viabilidade matemática e estatística
Não aplicável: transição transacional de estado. Teste de volume não disponível.

## Proposta e alternativas ao pedido
Substituir PII por valores neutros únicos, manter user_id e enrollment rows, revogar auth. Diferente de apagar conta, preserva agregados.

## Decisão e experimento
DEC-004/014 aprovadas. Testes contratuais verificam ausência de DELETE de inscrições e exclusão de credenciais após 30 dias.
