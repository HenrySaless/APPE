<!-- onp-spec:documentation-contract=v1 -->

# Tasks: Admin user anonymization
> feature: admin-user-anonymization

## T-023 — Implementar busca paginada de usuários [concluida]
- Refs: US-009, AC-022
- Arquivos: supabase/functions/portal-auth/index.ts, admin.html, test/admin-user-anonymization.spec.test.js

## T-024 — Anonimizar conta e reter auth artifacts por 30 dias [concluida]
- Refs: US-009, AC-023
- Arquivos: supabase/migrations/20261204201008_admin_user_anonymization.sql, supabase/functions/portal-auth/index.ts, admin.html, test/admin-user-anonymization.spec.test.js

## Documentos relacionados
[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Pesquisa](research.md)
