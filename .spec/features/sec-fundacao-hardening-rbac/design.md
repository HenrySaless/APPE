<!-- onp-spec:documentation-contract=v1 -->

# TDD: sec fundacao hardening rbac

> feature: sec-fundacao-hardening-rbac
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## 1. Identificação e responsáveis

- **Autor / Responsável técnico:** Equipe APPE + Agente Antigravity
- **Data:** 2026-12-04
- **Versão:** 1.0
- **Estado da revisão:** Revisado conforme decisões `DEC-003`, `DEC-012` e `DEC-017` aprovadas pelo responsável do produto.

## 2. Contexto e sistema atual

O APPE executa frontend estático multipágina na Vercel (`index.html`, `login.html`, `dashboard.html`, `profile.html`, `admin.html`, `forgot-password/`, `update-password/`) comunicando-se por `POST` JSON com duas Supabase Edge Functions (`portal-auth` e `portal-enroll`), que usam `service_role` sobre tabelas com RLS em `public.*`.
Atualmente:
- `portal_attempt_course_enrollment` (`SECURITY DEFINER`) não revoga `EXECUTE` de `PUBLIC`/`anon`/`authenticated`.
- `portal-auth` e `portal-enroll` duplicam a validação de sessão (`getSessionFromRequest` vs `getSession`).
- Autorização admin usa exclusivamente `PORTAL_ADMIN_EMAILS`.
- `index.html`, `dashboard.html` e `admin.html` montam HTML dinâmico com `innerHTML` e `onclick` inline.
- `index.html` duplica `getStoredSession`/`callPortalFunction`, classifica meses usando fuso local do navegador e embute 3 imagens base64 inline.

## 3. Problema e motivação

Permitir execução anônima de `SECURITY DEFINER`, manter DOM XSS com token em `localStorage`, aceitar CORS `*`, operar sem rate limiting e depender de lista estática de e-mails para privilégios administrativos expõe o portal a sequestro de sessão, escalonamento de privilégio, força bruta e corrupção de integridade antes mesmo da expansão funcional das próximas ondas.

## 4. Escopo e não objetivos

- **Escopo (`AC-001` a `AC-012`):** hardening SQL/RLS/RPC; tabela `portal_user_roles` e coluna `account_status`; `portal_audit_logs` e `portal_rate_limits`; `_shared/auth.ts`, `_shared/audit.ts`, `_shared/rate-limit.ts`, `_shared/cors.ts`; `lib/dom.js`, `lib/date-utils.js`; refatoração DOM segura em `index.html`, `dashboard.html`, `admin.html`, `profile.html`; correção de header admin global e `vercel.json` CSP Report-Only.
- **Não objetivos:** implementar Google OAuth, Magic Link, alteração da política de senha (`DEC-016`), ementa/sessões de curso, redução de capacidade ou exportação `.xlsx` (cobertos nas ondas seguintes).

## 5. Solução e arquitetura

```mermaid
flowchart TB
  FE["HTML Pages (index, dashboard, profile, admin)"] --> LIB["lib/dom.js + lib/date-utils.js + lib/portal-auth.js + lib/portal-session.js"]
  LIB -->|POST JSON + Origin check| FN["portal-auth / portal-enroll"]
  FN --> CORS["_shared/cors.ts (ALLOWED_ORIGINS)"]
  FN --> AUTH["_shared/auth.ts (requireSession, requireAdmin, account_status)"]
  FN --> RL["_shared/rate-limit.ts (portal_rate_limits)"]
  FN --> AUD["_shared/audit.ts (portal_audit_logs)"]
  AUTH -->|service_role| DB["PostgreSQL (RLS + REVOKE EXECUTE FROM PUBLIC)"]
```

### Contratos e módulos novos/atualizados

1. **Migration SQL (`supabase/migrations/202606010001_portal_security_rbac_audit.sql`):**
   - `REVOKE ALL ON FUNCTION public.portal_attempt_course_enrollment(uuid, uuid, text, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;` e `GRANT EXECUTE ... TO service_role;`.
   - Políticas restritivas explícitas `as restrictive for all to anon, authenticated using (false) with check (false)` em `portal_courses` e `portal_password_reset_tokens` + `GRANT` a `service_role`.
   - `ALTER TABLE public.portal_users ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'anonymized'));`.
   - `CREATE TABLE public.portal_user_roles (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.portal_users(id) on delete cascade, role_key text not null check (role_key in ('student', 'admin')), granted_by uuid references public.portal_users(id) on delete set null, granted_at timestamptz not null default timezone('utc', now()), revoked_at timestamptz, reason text)` com índice único parcial `(user_id, role_key) WHERE revoked_at IS NULL`.
   - `CREATE TABLE public.portal_audit_logs (id uuid primary key default gen_random_uuid(), actor_user_id uuid references public.portal_users(id) on delete set null, actor_role text not null, action text not null, entity_type text not null, entity_id text, request_id text not null, reason text, before_data jsonb, after_data jsonb, outcome text not null check (outcome in ('success', 'denied', 'error')), occurred_at timestamptz not null default timezone('utc', now()))`.
   - `CREATE TABLE public.portal_rate_limits (bucket_key text primary key, attempts integer not null default 0, window_started_at timestamptz not null, blocked_until timestamptz, updated_at timestamptz not null default timezone('utc', now()))`.
   - Todas as novas tabelas com RLS habilitada, `REVOKE ALL FROM anon, authenticated`, política restritiva `using (false)` e `GRANT ... TO service_role`.
   - Função SQL `public.portal_check_rate_limit(p_bucket_key text, p_window_seconds integer, p_max_attempts integer, p_block_seconds integer)` (`SECURITY DEFINER`, `set search_path = public`, `REVOKE ALL FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE TO service_role`) para incremento atômico sem condição de corrida.

2. **Backend `_shared/`:**
   - `_shared/auth.ts`:
     - `resolveSession(req)` valida token em `portal_sessions`, verifica `account_status === 'active'` e consulta papéis ativos em `portal_user_roles`.
     - **Compatibilidade na transição `PORTAL_ADMIN_EMAILS` -> `portal_user_roles`:** se o usuário ainda não possuir registro `admin` em `portal_user_roles`, mas seu e-mail normalizado constar em `PORTAL_ADMIN_EMAILS` **e** ainda não existir nenhum registro `admin` ativo na tabela (bootstrap seguro) ou enquanto `PORTAL_ADMIN_EMAILS` estiver configurado como fallback transitório controlado, retorna papel `admin` e promove/registra ou documenta alerta. *(Para evitar lock-out no deploy antes do seed manual de admins, `isUserAdmin` considera papel `admin` ativo em `portal_user_roles` como autoridade primária e aceita `PORTAL_ADMIN_EMAILS` apenas se a tabela `portal_user_roles` ainda não tiver registros `admin` — bootstrap automático seguro de primeira execução, registrando log sem vazar PII).*
     - `requireSession(req)` retorna `{ session, errorResponse }`; `requireAdmin(req)` exige `isAdmin === true` (403 caso contrário).
   - `_shared/audit.ts`: `recordAuditLog(...)` sanitiza `beforeData`/`afterData` por allowlist removendo chaves sensíveis (`password`, `password_hash`, `token`, `session_token_hash`, `token_hash`).
   - `_shared/rate-limit.ts`: `enforceRateLimit(req, scope, identifier, options)` usa `portal_check_rate_limit` (ou fallback em memória apenas quando em teste unitário isolado) retornando HTTP `429` + `Retry-After`.
   - `_shared/cors.ts`: lê `ALLOWED_ORIGINS` (lista separada por vírgula). Compara origem exata (`new URL(origin).origin`). Se `ALLOWED_ORIGINS` estiver vazia em ambiente local/legado não configurado, fallback explícito controlado; quando configurada, nunca ecoa origem não autorizada nem usa comparação por substring.

3. **Frontend `lib/` e HTMLs:**
   - `lib/dom.js`: `el(tag, attrs, children)`, `clearChildren(node)`, `setSafeText(node, value)` (sem `innerHTML`, bloqueando URLs não `http:`/`https:`/relativas em `href`).
   - `lib/date-utils.js`: `PORTAL_TIMEZONE = "America/Recife"`, `formatRecifeDateTime`, `formatRecifeMonthYear`, `formatRecifeTime`, `getRecifeMonthKey`, `getRecifeYear`, `filterCoursesByMonthAndYear`.
   - `lib/portal-auth.js`: garante envio consistente de headers e suporta chamada a `portal-enroll` além de `portal-auth` (`callPortalFunction(functionName, body, options)`), eliminando a cópia inline em `index.html`.
   - `index.html`, `dashboard.html`, `profile.html`, `admin.html`: substituem `innerHTML` e `onclick` inline por `lib/dom.js` + `addEventListener`, exibem link "Painel do administrador" no `<nav>` global somente após confirmação do backend, corrigem `<div class="nav-brand">` e `#presenciais`, removem as 3 imagens base64 inline de `index.html` apontando para `IMG/APPE LOGO.png`, e exibem estado explícito de indisponibilidade quando `list_courses` falha (bloqueando inscrição pelo fallback local).

## 6. Riscos e mitigação

| Risco | Evidência / hipótese | Probabilidade | Impacto | Mitigação | Responsável |
|---|---|---|---|---|---|
| Lock-out de admins atuais ao migrar de `PORTAL_ADMIN_EMAILS` | Produção pode não ter linhas em `portal_user_roles` imediatamente após deploy | Média | Alto | Bootstrap automático quando `portal_user_roles` tem 0 admins ativos + script SQL documentado | Técnico |
| CSP bloquear scripts/estilos inline ou fontes Google | Páginas atuais usam `<script type="module">` inline e `<style>` inline | Alta | Médio | Rollout inicial via `Content-Security-Policy-Report-Only` em `vercel.json` | Técnico |
| CORS bloquear preview deployments da Vercel | URLs de preview mudam por branch | Média | Médio | Suportar lista exata em `ALLOWED_ORIGINS` nos secrets da Edge Function | Operação |

## 7. Plano de implementação

Sequência ordenada em [tasks.md](tasks.md):
1. `T-001` (config/constituição — concluída na preparação).
2. `T-002` (migration SQL de hardening, RBAC, `account_status`, auditoria e rate limit).
3. `T-003` (módulos frontend `lib/dom.js`, `lib/date-utils.js`, `lib/portal-auth.js` e refatoração de `index.html`, `dashboard.html`, `profile.html`, `admin.html` — arquivos disjuntos do backend).
4. `T-004` (módulos backend `_shared/auth.ts`, `_shared/audit.ts`, `_shared/rate-limit.ts`, `_shared/cors.ts` e integração em `portal-auth` + `portal-enroll`).
5. `T-005` (`vercel.json` CSP Report-Only + `supabase/config.toml` `portal-enroll`).
6. Testes automatizados (`tests/*.test.mjs`) gerados via `onp-spec scaffold` antes das alterações de código e verificados via `onp-spec verify` e `onp-spec audit --ci`.

## 8. Segurança e privacidade

- **Confiança:** nunca confiar em `isAdmin`, `role`, `userId` do navegador.
- **PII / Logs:** `portal_audit_logs` usa allowlist de campos sem senhas/hashes/tokens; chaves de rate limit para e-mail/IP usam hash SHA-256 com prefixo de escopo para não armazenar PII desnecessária.
- **Anti-XSS:** zero `innerHTML` para conteúdo dinâmico, zero `onclick="..."` inline, validação de esquemas de URL.

## 9. Estratégia de testes

- Testes unitários (`node --test`) cobrindo `@spec:AC-001`..`AC-012` e `@principle:P-003`, `@principle:P-004`:
  - Inspeção estática/estrutural e parsing das migrations SQL (`AC-001`, `AC-002`).
  - Testes unitários de RBAC, `account_status`, allowlist de auditoria, rate limit e CORS exact-match (`AC-003`, `AC-004`, `AC-006`, `AC-007`, `AC-008`).
  - Testes unitários com DOM simulado/verificação AST-regex de `lib/dom.js` e páginas HTML contra XSS e `innerHTML` (`AC-003`/`AC-009`, `AC-012`, `P-004`).
  - Testes de fuso `America/Recife` e filtro `Jun+` com ano (`AC-010`).
  - Verificação no navegador local (servidor HTTP local) para checar renderização sem erros de console.

## 10. Operação e observabilidade

- Logs estruturados de erro com `requestId` (`crypto.randomUUID()`), sem imprimir tokens, senhas ou PII completa.
- `portal_audit_logs` consultável para diagnóstico de ações administrativas e negações (`outcome = 'denied'`).

## 11. Reversão e recuperação

- Todas as alterações de banco são aditivas (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`).
- Em caso de falha de CORS/CSP em produção: `ALLOWED_ORIGINS` pode ser ajustada nos secrets sem redeploy de código; `Content-Security-Policy-Report-Only` apenas reporta violações sem bloquear usuários enquanto validado.
- Rollback de Edge Functions pode ser feito para a versão anterior preservando as novas tabelas/colunas intactas.

## 12. Métricas de sucesso

- `onp-spec audit --ci` sai com código `0`.
- `onp-spec verify sec-fundacao-hardening-rbac` reporta 100% PASS nos critérios `AC-001` a `AC-012` e princípios `P-003`/`P-004`.
- Redução medida no tamanho de `index.html` após remoção de base64 inline.

## 13. Glossário e domínios

- **RBAC:** Role-Based Access Control (`student`, `admin`).
- **Outbox/Auditoria:** registro persistente em PostgreSQL separado de logs voláteis de console.
- **Domínios atingidos:** `seguranca`, `rbac`, `auditoria`, `frontend`.

## 14. Alternativas e decisões

Analisadas no [ADR](adr.md). Decisões `DEC-003`, `DEC-012` e `DEC-017` aprovadas; nenhuma decisão bloqueante pendente para esta feature.

## 15. Dependências e compatibilidade

- Mantém Deno `@supabase/supabase-js@2.52.0` (`supabase/functions/deno.json`) e ES Modules nativos no browser.
- **Limitação do ambiente local:** `deno` e `supabase` CLI não estão instalados no `PATH` desta máquina; testes das Edge Functions são validados via módulos TS/JS compatíveis com Node (`node --test`) + auditoria estática de contratos, e deploy/execução SQL em produção ficam pendentes de ambiente com Supabase CLI/acesso autorizado.

## 16. Performance e capacidade

- Remoção das 3 strings base64 de `index.html` reduz significativamente o payload HTML inicial.
- `portal_rate_limits` usa chave primária direta (`bucket_key`) para lookup O(1) via índice B-tree sem varredura de tabela.
- Limitação: sem benchmark de carga real contra o Postgres remoto nesta fase; latência alvo depende da rede Supabase.

## 17. Migração e implantação

1. Aplicar `202606010001_portal_security_rbac_audit.sql` em ambiente alvo.
2. Popular `portal_user_roles` para os e-mails atualmente em `PORTAL_ADMIN_EMAILS` (com suporte a bootstrap automático caso a tabela comece vazia).
3. Implantar Edge Functions `portal-auth` e `portal-enroll` configurando `ALLOWED_ORIGINS`.
4. Implantar frontend na Vercel e monitorar violações de `Content-Security-Policy-Report-Only` antes de promover para enforcement.

## 18. Perguntas e suposições

Vinculadas em [spec.md](spec.md) (`ASM-001` a `ASM-003` e seção Perguntas em aberto).

## 19. Marcos e acompanhamento

- Marco 1: Spec/TDD revisados + testes `scaffold` falhando.
- Marco 2: Migration + Backend `_shared/` + `portal-auth`/`portal-enroll` implementados.
- Marco 3: Frontend DOM seguro + unificação `lib/` + verificação no navegador + `audit --ci` limpo.

## 20. Revisão e rastreabilidade

- **Cadeia:** `PRD` → `ADR` → `TDD` → `spec.md (US-001..004, AC-001..012)` → `tasks.md (T-001..T-005)` → `tests/` (`@spec:AC-xxx`, `@principle:P-xxx`).
- **Status:** Revisado em 2026-12-04.
