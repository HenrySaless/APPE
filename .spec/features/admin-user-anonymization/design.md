<!-- onp-spec:documentation-contract=v1 -->

# TDD: Admin user anonymization
> feature: admin-user-anonymization
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## 1. Identificação e responsáveis
Módulo administrativo APPE, 2026-12-04. Revisão Codex.

## 2. Contexto e sistema atual
portal_users tem unique email/matricula; course_enrollments e portal_sessions referenciam user_id com cascade.

## 3. Problema e motivação
Delete físico libera identificadores mas destrói inscrições; não há busca e não há atendimento de conta com e-mail antigo inacessível.

## 4. Escopo e não objetivos
Busca paginada e anonimização auditada. Sem validação de identidade automatizada ou exclusão de matrícula histórica.

## 5. Solução e arquitetura
Endpoint admin_search_users seleciona allowlist de colunas, busca por prefix/substring escapados, limite máximo 50. RPC admin_anonymize_user exige actor, target, code e verified=true; altera PII, status, revoga papéis, marca credenciais purge_after=now()+30d e grava audit. Cron diário remove auth rows vencidas.

## 6. Riscos e mitigação
Atestação do admin pode ser falsa; autorização admin, motivo obrigatório, auditoria por ator e confirmação explícita mitigam. Scheduler deve estar habilitado.

## 7. Plano de implementação
T-023 busca/UI; T-024 migration/RPC, modal com atestação/motivo, validação e auditoria. Sequencial por portal-auth/admin.html.

## 8. Segurança e privacidade
Não retornar password_hash/token; pesquisar somente campos permitidos. Não copiar PII anterior para audit. SECURITY DEFINER, search_path fixo e EXECUTE somente service_role.

## 9. Estratégia de testes
AC-022 verifica limite/campos. AC-023 verifica atestação exigida, placeholders únicos, sessões/tokens com purge_after, ausência de deletes em inscrições e audit sem PII.

## 10. Operação e observabilidade
Registrar falha sem PII; monitorar cron e rows de auth vencidas. Logs usam request_id e action.

## 11. Reversão e recuperação
Não restaurar PII removida; rollback apenas da UI/endpoint, preservar account_status e migration aditiva. A operação é irreversível por design.

## 12. Métricas de sucesso
AC-022/023. Sem medição de adoção; revisar falhas do cron.

## 13. Glossário e domínios
Atestação externa = confirmação pelo admin de validação institucional fora do portal. PII = nome, e-mail, matrícula e telefone.

## 14. Alternativas e decisões
Anonimização transacional escolhida em vez de DELETE CASCADE, conforme DEC-004/014.

## 15. Dependências e compatibilidade
Postgres/Supabase, portal_user_roles, portal_audit_logs, cron extension. Contratos admins_* existentes continuam válidos.

## 16. Performance e capacidade
Busca exige índices existentes e limite 50; execução por id usa updates indexados e deletes por user_id. Benchmark não disponível.

## 17. Migração e implantação
Migration aditiva cria purge_after, função de anonimização e job diário. Publicar migration antes do handler e UI.

## 18. Perguntas e suposições
Nenhuma. Validação externa é explicitamente atribuída ao admin; sem confiança em checkbox público sem RBAC.

## 19. Marcos e acompanhamento
T-023 e T-024; verificar test runner e cron schedule local/staging antes de ativar.

## 20. Revisão e rastreabilidade
PRD→ADR/TDD→AC-022/023→T-023/024→tests. Preserva RBAC/audit da fundação e não altera contrato de login/inscrição.
