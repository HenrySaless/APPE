<!-- onp-spec:documentation-contract=v1 -->

# Spec: Auth hardening recovery
> feature: auth-hardening-recovery
> status: pronta

## Contexto
Cadastro e recuperação de senha precisam aplicar a regra aprovada, ocultar existência de contas e impedir reuso de tokens/sessões.

## Histórias
### US-008 — Proteger credenciais e recuperação
Como servidor cadastrado, quero que minha senha e recuperação sejam tratadas com segurança para proteger minha conta.

#### AC-018 — Política de senha preserva espaços intencionais
- **Dado** uma senha nova com 8 a 128 caracteres
- **Quando** cadastro ou recuperação valida a senha
- **Então** aceita sem remover espaços e rejeita menos de 8 ou mais de 128 caracteres

#### AC-019 — Recuperação não revela se a conta existe
- **Dado** pedidos de recuperação para e-mail cadastrado e não cadastrado
- **Quando** a API responde
- **Então** ambos retornam o mesmo status e payload público, sem campo delivered

#### AC-020 — Token de redefinição é de uso único e revoga sessões
- **Dado** um token válido e sessões anteriores do usuário
- **Quando** duas trocas concorrentes usam o token
- **Então** somente uma troca é aceita e todas as sessões anteriores são revogadas

#### AC-021 — Login e cadastro mostram processamento acessível

- **Dado** um visitante enviando login ou cadastro
- **Quando** a requisição está em andamento
- **Então** o formulário impede envios duplicados, informa o estado via tecnologia assistiva e reabilita os controles se houver erro

## Fora de escopo
Magic Link e Google OAuth têm decisões próprias e ficam em features dedicadas. Não migra sessão para cookie.

## Suposições
Nenhuma.

## Perguntas em aberto
Nenhuma.

## Documentos relacionados
[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)
