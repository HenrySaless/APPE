<!-- onp-spec:documentation-contract=v1 -->

# Tasks: Diagnostic wave 2–5
> feature: diagnostic-wave-2-5

## T-025 — Magic link e OAuth vinculado [concluida]
- Status: [concluida]
- Refs: US-010, AC-024, AC-025
- Arquivos: supabase/functions/portal-auth/index.ts, login.html, supabase/migrations/20261204195850_portal_auth_atomic_tokens.sql, supabase/migrations/20261204202828_diagnostic_wave_2_5.sql, test/diagnostic-wave-2-5.spec.test.js

## T-026 — Cursos, ementa, sessões, slugs e migração legada [concluida]
- Status: [concluida]
- Refs: US-011, AC-026, AC-027, AC-030, AC-031, AC-033
- Arquivos: supabase/migrations/20261204202828_diagnostic_wave_2_5.sql, supabase/functions/portal-auth/index.ts, supabase/functions/portal-courses/index.ts, admin.html, curso.html, test/diagnostic-wave-2-5.spec.test.js

## T-027 — Inscrições históricas e outbox transacional [concluida]
- Status: [concluida]
- Refs: US-012, AC-028
- Arquivos: supabase/migrations/20261204202828_diagnostic_wave_2_5.sql, supabase/functions/portal-enroll/index.ts, supabase/functions/portal-auth/index.ts, test/diagnostic-wave-2-5.spec.test.js

## T-028 — Gestão de inscritos, capacidade, avisos e exportação [concluida]
- Status: [concluida]
- Refs: US-012, AC-029, US-013, AC-032
- Arquivos: supabase/migrations/20261204202828_diagnostic_wave_2_5.sql, supabase/functions/portal-auth/index.ts, supabase/functions/portal-export/index.ts, admin.html, test/diagnostic-wave-2-5.spec.test.js

## Documentos relacionados
[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Pesquisa](research.md)
