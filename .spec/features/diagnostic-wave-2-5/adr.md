<!-- onp-spec:documentation-contract=v1 -->

# ADR: Evolução compatível dos domínios APPE

> feature: diagnostic-wave-2-5
> status: revisado

[PRD](prd.md) · [TDD](design.md) · [Pesquisa](research.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Identificação e contexto

Decisão de arquitetura dos domínios auth, admin, course, enrollment e export, baseada no diagnóstico técnico fornecido em 2026-12-04. Responsável técnico: Codex. Decisões de produto: usuário APPE.

## Restrições e regras anteriores

Preservar sessão própria do portal, RBAC server-side, verificação administrativa, auditoria, APIs existentes e as decisões vigentes nas features `sec-fundacao-hardening-rbac`, `auth-hardening-recovery`, `admin-user-anonymization` e `google-calendar-date-fix`. O usuário autorizou explicitamente evolução dos módulos compartilhados entre ondas 2–5 preservando invariantes 0/1. Não há substituição desses contratos.

## Alternativas consideradas

1. Manter estado atual: menor mudança, porém mantém limitações de histórico, ausência de detalhes/sessões e operação de inscrição sem notificação resiliente.
2. Evoluir com RPCs e migration compatível: adiciona escrita atômica, estado explícito e outbox, com custo de migration/segredos e validação de banco.
3. Refazer autenticação e interface com novo framework: maior custo e quebra desnecessária da arquitetura estática.

## Decisão e justificativa

Adotar opção 2. Tokens de login têm purpose distinto de reset; OAuth aceita somente conta ativa já existente com e-mail Google verificado e igual. Cursos ganham ementa, sessões ordenadas, aliases de slug e capacidade positiva. Inscrições mantêm estados históricos e índice único apenas para ativos. RPCs transacionais executam ações administrativas, auditoria e criação de eventos da outbox. XLSX é produzido no servidor, saneado e autorizado por sessão admin.

Decisões do usuário: DEC-001 revoga ativos quando capacidade cai abaixo do total ativo; DEC-002 arquiva logicamente; DEC-004/014 anonimiza após validação institucional e preserva contagem histórica, limpando tokens/sessões em 30 dias; DEC-005 magic link separado; DEC-006 OAuth apenas para conta existente verificada; DEC-007 edição notifica só após checkbox/preview; DEC-008 inclusão/remoção manual notifica automaticamente; DEC-009/015 múltiplas sessões, carga variável e capacidade positiva; DEC-010 resumo/objetivo/conteúdo/carga obrigatórios; DEC-011 ativos por padrão e cancelados opcionais em XLSX de dez colunas; DEC-013 matrícula por formato/unicidade; DEC-016 senha 8–128. Cursos antigos permanecem publicados, resumo recebe description, campos obrigatórios faltantes ficam pendentes, capacidade NULL vira ativos + 1.

## Consequências e riscos

Ganha integridade transacional, histórico e retry de e-mail; aumenta complexidade SQL e exige configurar Google/Brevo/Vault. XLSX pode conter dados pessoais, então a rota requer admin e registra auditoria sem PII. Migração deve ser aplicada uma vez no ambiente alvo e monitorada. Ver [TDD](design.md).

## Validade, revisão e substituição

Válido enquanto o portal usar Supabase/PostgreSQL, sessão APPE própria e estas regras DEC. Revisar se política institucional de capacidade, retenção, autenticação ou exportação mudar. Não substitui ADRs anteriores.

## Respostas e aprovação

Pergunta: “Autoriza as Ondas 2 a 5 a evoluírem os módulos compartilhados [...] preservando os contratos da Onda 0/1?” Resposta literal: “Sim, prosseguir evoluindo os arquivos compartilhados entre as Ondas 2 a 5 preservando os invariantes da Onda 0/1”. Origem: pedido/resposta do usuário no Codex, 2026-12-04. Aprovações detalhadas das decisões listadas acima foram dadas nos questionários do diagnóstico; arquivos de decisão e revisão registram o escopo. Status revisado em 2026-12-04.
