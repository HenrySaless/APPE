<!-- onp-spec:documentation-contract=v1 -->

# PRD: Auth hardening recovery
> feature: auth-hardening-recovery
> status: revisado

[ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Pedido original do cliente
> Endurecer cadastro, recuperação e troca de senha: senha de 8 a 128 caracteres sem trim; respostas uniformes; consumo atômico de token e revogação de sessões após redefinição.

## Problema, público e contexto
Cadastro aceita seis caracteres; recuperação retorna delivered diferenciando existência; token não é consumido atomicamente e sessões não são revogadas.

## Resultados desejados e métricas
AC-018–020 verificáveis por testes; tokens de recuperação são indivisíveis e respostas públicas idênticas.

## Requisitos e prioridades
| Requisito | Origem | Prioridade | Critério |
|---|---|---|---|
| Senha de 8 a 128 sem trim | DEC-016 aprovado em 2026-12-04 | P0 | AC-018 |
| Resposta de recuperação uniforme | Diagnóstico §3.1 | P0 | AC-019 |
| Consumo único e revogação de sessões | Diagnóstico §3.1 | P0 | AC-020 |
| Loading acessível e prevenção de duplo envio | Diagnóstico §2.2 | P0 | AC-021 |

## Escopo e exclusões
Cadastro e recuperação existente. Magic Link, OAuth e cookie HttpOnly ficam fora.

## Regras de produto e domínios
Preservar login de contas legadas com senha curta; nova senha precisa cumprir regra atual. Preservar sessões próprias APPE.

## Dependências, riscos e suposições
Atomicidade requer RPC PostgreSQL e Edge Function; sem acesso ao banco de produção nesta tarefa.

## Validação com o cliente
DEC-016: aprovada pelo usuário em 2026-12-04, mínimo 8, máximo 128 e sem trim.
