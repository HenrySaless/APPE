<!-- onp-spec:documentation-contract=v1 -->

# ADR: Auth hardening recovery
> feature: auth-hardening-recovery
> status: revisado

[PRD](prd.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Identificação e contexto
Hardening de cadastro e recuperação, critérios AC-018–020.

## Restrições e regras anteriores
Preservar senha PBKDF2, formato do token hash, contratos das ações HTTP e suporte a login de credenciais legadas.

## Alternativas consideradas
Manter recuperação em várias queries não é atômico. RPC transacional com token hash oferece consumo único e revogação coerente; escolhido.

## Decisão e justificativa
Senha nova usa comprimento literal 8–128, sem trim. Recuperação sempre responde mensagem uniforme. RPC bloqueia/consome token e remove sessões numa transação.

## Consequências e riscos
Senha antiga curta continua válida apenas para login. Sem migração automática. Falha de e-mail não revela conta.

## Validade, revisão e substituição
Revisar se o portal migrar para Supabase Auth ou cookie BFF.

## Respostas e aprovação
DEC-016 aprovado em 2026-12-04. DEC-012 mantém localStorage nesta fase. Controles de formulário são desabilitados com aria-busy durante chamadas e restaurados ao falhar.
