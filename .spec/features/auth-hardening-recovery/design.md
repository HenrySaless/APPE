<!-- onp-spec:documentation-contract=v1 -->

# TDD: Auth hardening recovery
> feature: auth-hardening-recovery
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## 1. Identificação e responsáveis
APPE auth, 2026-12-04. Revisão Codex.

## 2. Contexto e sistema atual
portal-auth recebe cadastro e recuperação; portal_sessions armazena hash de sessão e portal_password_reset_tokens guarda hash de uso único.

## 3. Problema e motivação
Validação diverge no cliente/servidor, resposta delivered enumera contas e reset usa operações separadas sem revogar sessões.

## 4. Escopo e não objetivos
Senha nova, resposta uniforme, consumo atômico e revogação. OAuth, Magic Link e mudança do mecanismo de sessão ficam fora.

## 5. Solução e arquitetura
Helper puro de política importado pela Edge Function. RPC transacional valida token hash/expiração/used_at, atualiza senha, consome token e apaga sessões antigas. Retorno público não indica existência.

## 6. Riscos e mitigação
Falha do envio Brevo: resposta genérica preservada; log operacional sem e-mail. RPC não aplicada em produção nesta tarefa.

## 7. Plano de implementação
T-019 política + teste; T-020 resposta; T-021 migration/RPC e teste contratual. Arquivos compartilhados executados em sequência.

## 8. Segurança e privacidade
Não registrar senha/token/e-mail em log. RPC SECURITY DEFINER revoga EXECUTE de PUBLIC, anon e authenticated; concede somente service_role.

## 9. Estratégia de testes
Node testa limites de senha, payload uniforme e restrições da RPC. Teste real concorrente exige Supabase local/staging.

## 10. Operação e observabilidade
Erros internos de e-mail são registrados sem PII; métricas de resposta 429 existentes continuam.

## 11. Reversão e recuperação
Migration é aditiva. Reverter handler mantém coluna e função sem invocação; não se reativa o consumo não atômico.

## 12. Métricas de sucesso
AC-018–020 passam. Sem teste de banco local, concorrência fica pendente de staging.

## 13. Glossário e domínios
Token: segredo de reset em texto só no link, hash no banco. Sessão: token APPE de sete dias.

## 14. Alternativas e decisões
RPC escolhida para transação. DEC-016 especifica política de nova senha.

## 15. Dependências e compatibilidade
Node 18+ no teste, PostgreSQL/Supabase em produção. Login legado continua aceitando hashes existentes.

## 16. Performance e capacidade
Uma RPC por redefinição; nenhuma carga de I/O nova além das operações transacionais essenciais. Sem benchmark disponível.

## 17. Migração e implantação
Aplicar migration antes de publicar Edge Function. Atualizar frontend junto; rollback da função se RPC estiver ausente.

## 18. Perguntas e suposições
Nenhuma.

## 19. Marcos e acompanhamento
Fechar cada T após teste; verify da feature e audit --ci ao final.

## 20. Revisão e rastreabilidade
Revisados PRD/ADR/spec da fundação; preservados contratos de login, recovery e sessão. DEC-016 foi aprovado. Nenhuma regra de domínio foi substituída.
