<!-- onp-spec:documentation-contract=v1 -->

# PRD: sec fundacao hardening rbac

> feature: sec-fundacao-hardening-rbac
> status: revisado

[ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Pedido original do cliente

> Hardening de banco, RBAC persistido, auditoria, rate limit, CORS/CSP e eliminacao de DOM XSS no portal APPE

## Problema, público e contexto

O portal APPE (Academia de Polícia Penal de Pernambuco) atende visitantes públicos, servidores/alunos autenticados e administradores autorizados. A inspeção técnica do repositório (`main`, commit `a246784`) revelou lacunas críticas de segurança e integridade na camada base que precisam ser resolvidas antes de expandir novas funcionalidades administrativas e de autenticação:

1. A função SQL `SECURITY DEFINER` `public.portal_attempt_course_enrollment` não revoga explicitamente `EXECUTE` de `PUBLIC`, `anon` e `authenticated`.
2. A autorização administrativa depende de uma variável de ambiente (`PORTAL_ADMIN_EMAILS`), sem papéis persistidos nem `account_status` no banco.
3. Não há trilha de auditoria (`portal_audit_logs`) nem rate limiting server-side (`portal_rate_limits`).
4. `index.html`, `dashboard.html` e `admin.html` constroem DOM com `innerHTML` e `onclick` inline usando dados de usuários/cursos enquanto o token de sessão reside em `localStorage`.
5. `cors.ts` aceita `*`, `vercel.json` não define CSP e `index.html` duplica cliente HTTP/sessão além de classificar meses no fuso local do navegador em vez de `America/Recife`.

## Resultados desejados e métricas

- **Resultado esperado:** base segura, auditável e livre de DOM XSS para evoluir autenticação, cursos, administração e exportação sem risco de escalonamento de privilégio ou sequestro de sessão.
- **Linha de base observada:** 0 testes automatizados; 3 páginas com `innerHTML` dinâmico; 1 função `SECURITY DEFINER` sem `REVOKE EXECUTE FROM PUBLIC`; CORS `*`; sem rate limit ou auditoria.
- **Meta:** 100% dos critérios `AC-001` a `AC-012` e princípios `P-001` a `P-004` com prova executável (`node --test`) e `onp-spec audit --ci` com código de saída `0`.

## Requisitos e prioridades

| Requisito | Palavras do cliente / origem | Prioridade | Critérios na spec |
|---|---|---|---|
| Hardening SQL/RLS e revogação de RPC | Documento técnico §2.3, §10.10 e pedido Onda 0/1 | P0 | AC-001, AC-002 |
| RBAC persistido e `account_status` | Documento técnico §3.2 e DEC-003 (aprovado) | P0 | AC-003, AC-004, AC-005 |
| Trilha de auditoria append-only | Documento técnico §11.1 | P0 | AC-006 |
| Rate limiting server-side | Documento técnico §10.8 | P0 | AC-007 |
| CORS allowlist e CSP | Documento técnico §10.9 e DEC-012 (aprovado) | P0 | AC-008 |
| Eliminação de DOM XSS, unificação `lib/` e fuso `America/Recife` | Documento técnico §2.6, §5.1.1, §5.1.2, §10.5 | P0 | AC-009, AC-010, AC-011, AC-012 |

## Escopo e exclusões

- **Inclui:** migrations aditivas de hardening/RBAC/auditoria/rate-limit; módulos compartilhados `_shared/` nas Edge Functions e `lib/` no frontend; refatoração DOM segura em `index.html`, `dashboard.html`, `admin.html` e header global; ajuste de `cors.ts`, `vercel.json` e `supabase/config.toml`; suíte de testes unitários e de contrato/segurança com `node --test`.
- **Exclui (planejado para ondas seguintes):** Google OAuth (`DEC-006`), Magic Link, alteração da política de senha (`DEC-016` / recuperação), ementa e página individual do curso, redução de capacidade e exportação `.xlsx`. Não introduzir BFF Cookie `HttpOnly` nesta fase (`DEC-012`).

## Regras de produto e domínios

- **P-001 a P-004** da [Constituição](../../constituicao.md).
- **DEC-003 (aprovada em 2026-12-04):** apenas papéis `student` e `admin` persistidos no banco na Fase 1 (promoção via SQL/procedimento seguro, sem tela de `super_admin` no painel).
- **DEC-012 (aprovada em 2026-12-04):** manter token em `localStorage` na Fase 1 após eliminar DOM XSS e configurar CSP.
- **Compatibilidade:** preservar contratos existentes de `login`, `register`, `session`, `logout`, `list_courses`, `update_profile`, `portal-enroll` e ações `admin_*` atuais, mantendo fallback de bootstrap administrativo controlado durante a migração.

## Dependências, riscos e suposições

- **Dependência:** execução da migration em produção depende de aprovação explícita e auditoria do banco real via Supabase CLI/dashboard (não executada nesta etapa local).
- **Risco:** CSP muito restritiva quebrar estilos/fontes ou scripts inline existentes; mitigado com rollout inicial via `Content-Security-Policy-Report-Only`.
- **Suposições:** registradas formalmente em [spec.md](spec.md).

## Validação com o cliente

- **DEC-003:** *"Apenas student e admin no banco na Fase 1 (promoção de admin via SQL/procedimento seguro)"* — resposta via `ask_question` e confirmação *"Prossiga com o planejamento"* em 2026-12-04.
- **DEC-012:** *"Fase 1: manter token em localStorage após eliminar DOM XSS e aplicar CSP (sem BFF ainda)"* — resposta via `ask_question` em 2026-12-04.
- **DEC-017:** *"Sim, ajustar os globs do projeto e iniciar Onda 0/1 (Hardening + RBAC + XSS) via onp-spec"* — resposta via `ask_question` em 2026-12-04.
