<!-- onp-spec:documentation-contract=v1 -->

# Tasks: Sec fundacao hardening rbac

> feature: sec-fundacao-hardening-rbac
> status: pronta

## T-001 — Alinhar configuração onp-spec e constituição aos arquivos reais do projeto [concluida]

- Refs: US-001, AC-001
- Arquivos: onpspec.config.json, .spec/constituicao.md
- Notas: Sem alteração na skill instalada; ajusta `srcGlobs` e regras `P-002`, `P-003` e `P-004`.

## T-002 — Criar migration de hardening SQL, RBAC, account_status, auditoria e rate limiting [concluida]

- Refs: US-001, US-002, US-003, AC-001, AC-002, AC-003, AC-004, AC-006, AC-007
- Arquivos: supabase/migrations/202606010001_portal_security_rbac_audit.sql
- Notas: Inclui `REVOKE EXECUTE FROM PUBLIC, anon, authenticated` em `portal_attempt_course_enrollment` e novas tabelas com RLS restritiva.

## T-003 — Criar utilitários frontend seguros e remover DOM XSS e duplicações [concluida]

- Refs: US-002, US-004, AC-005, AC-009, AC-010, AC-011, AC-012
- Arquivos: lib/dom.js, lib/date-utils.js, lib/portal-auth.js, lib/portal-session.js, index.html, dashboard.html, profile.html, admin.html
- Notas: Elimina `innerHTML` dinâmico, `onclick` inline, imagens base64 de `index.html`, `<div class="nav-brand">` quebrado e fuso local em `transformCourse`.

## T-004 — Modularizar segurança backend (_shared) e integrar RBAC, auditoria e rate limit [concluida]

- Refs: US-002, US-003, AC-003, AC-004, AC-006, AC-007, AC-008
- Arquivos: supabase/functions/_shared/auth.ts, supabase/functions/_shared/audit.ts, supabase/functions/_shared/rate-limit.ts, supabase/functions/_shared/cors.ts, supabase/functions/_shared/db.ts, supabase/functions/portal-auth/index.ts, supabase/functions/portal-enroll/index.ts
- Notas: Depende de `T-002` para contrato de tabelas/RPCs; `portal-enroll` passa a reutilizar `_shared/auth.ts`.

## T-005 — Configurar CSP Report-Only na Vercel e verify_jwt consistente no Supabase [concluida]

- Refs: US-003, AC-008
- Arquivos: vercel.json, supabase/config.toml
- Notas: Mantém headers atuais da Vercel e adiciona `Content-Security-Policy-Report-Only` além de `[functions.portal-enroll]`.

## Documentos relacionados

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Pesquisa](research.md)
