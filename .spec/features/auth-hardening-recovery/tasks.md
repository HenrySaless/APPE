<!-- onp-spec:documentation-contract=v1 -->

# Tasks: Auth hardening recovery
> feature: auth-hardening-recovery

## T-019 — Aplicar política de senha sem trim [concluida]
- Refs: US-008, AC-018
- Arquivos: supabase/functions/_shared/password-policy.ts, supabase/functions/portal-auth/index.ts, lib/password-recovery.js, login.html, test/auth-password-policy.spec.test.js

## T-020 — Uniformizar resposta de recuperação e equalizar fluxo [concluida]
- Refs: US-008, AC-019
- Arquivos: supabase/functions/portal-auth/index.ts, test/auth-hardening-recovery.spec.test.js

## T-021 — Consumir token atomicamente e revogar sessões [concluida]
- Refs: US-008, AC-020
- Arquivos: supabase/migrations/20261204195850_portal_auth_atomic_tokens.sql, supabase/functions/portal-auth/index.ts, test/auth-hardening-recovery.spec.test.js

## T-022 — Dar feedback acessível no login e cadastro [concluida]
- Refs: US-008, AC-021
- Arquivos: login.html, test/auth-hardening-recovery.spec.test.js

## Documentos relacionados
[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Pesquisa](research.md)
