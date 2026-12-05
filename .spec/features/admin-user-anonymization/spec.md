<!-- onp-spec:documentation-contract=v1 -->

# Spec: Admin user anonymization
> feature: admin-user-anonymization
> status: pronta

## Contexto
Administradores precisam localizar contas e atender servidores que perderam acesso ao e-mail, preservando histórico agregado sem manter dados identificáveis.

## Histórias
### US-009 — Localizar e anonimizar conta com validação institucional
Como administrador, quero buscar uma conta e anonimizar seus dados após validação institucional externa para liberar novo cadastro sem apagar contagens históricas.

#### AC-022 — Busca paginada sem credenciais
- **Dado** um administrador autenticado pesquisando por nome, e-mail ou matrícula
- **Quando** solicita uma página com limite até 50
- **Então** recebe apenas dados operacionais autorizados, sem hashes de senha, tokens ou sessões

#### AC-023 — Anonimização libera identidade e preserva histórico
- **Dado** um admin que confirma validação institucional externa e informa motivo
- **Quando** anonimiza uma conta
- **Então** e-mail e matrícula ficam disponíveis para novo cadastro, sessões/tokens são revogados, inscrições históricas permanecem contabilizadas e auditoria não copia PII

## Fora de escopo
Exclusão de inscrições ou alteração de limite de retenção da auditoria. A verificação institucional ocorre fora do portal e é atestada pelo admin.

## Suposições
Nenhuma.

## Perguntas em aberto
Nenhuma.

## Documentos relacionados
[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)
