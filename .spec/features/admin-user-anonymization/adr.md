<!-- onp-spec:documentation-contract=v1 -->

# ADR: Admin user anonymization
> feature: admin-user-anonymization
> status: revisado

[PRD](prd.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Identificação e contexto
Nova operação privilegiada para atender DEC-004/014 e AC-022/023.

## Restrições e regras anteriores
RBAC admin em portal_user_roles, auditoria PII-safe, conta bloqueada quando account_status não é active e histórico em course_enrollments preservado.

## Alternativas consideradas
Exclusão física em cascata perde inscrições. Manter PII impede liberação de identificadores. Anonimização transacional foi escolhida.

## Decisão e justificativa
Admin deve atestar validação externa e escolher motivo controlado. Uma RPC em transação anonimiza os campos, revoga roles e credenciais, agenda purge_after e registra auditoria apenas com ator, ação e status. Busca sempre limita resultados a 50.

## Consequências e riscos
O portal não comprova identidade por si; processo institucional é pré-condição. Execução agendada purga auth artifacts após 30 dias.

## Validade, revisão e substituição
Revisar se a instituição publicar integração oficial de identidade ou prazo legal diferente.

## Respostas e aprovação
DEC-004/014: usuário aprovou validação externa, anonimização, preservação de contagens e purga de tokens/sessões após 30 dias em 2026-12-04.
