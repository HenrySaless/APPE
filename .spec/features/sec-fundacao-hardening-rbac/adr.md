<!-- onp-spec:documentation-contract=v1 -->

# ADR: sec fundacao hardening rbac

> feature: sec-fundacao-hardening-rbac
> status: revisado

[PRD](prd.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Identificação e contexto

- **Decisão:** Adotar camada transversal de segurança no backend (`_shared/auth.ts`, `_shared/audit.ts`, `_shared/rate-limit.ts`, `_shared/cors.ts`), RBAC persistido em `public.portal_user_roles`, estado `account_status` em `public.portal_users`, hardening de funções SQL `SECURITY DEFINER`, e camada de renderização segura sem `innerHTML` (`lib/dom.js`, `lib/date-utils.js`) no frontend estático.
- **Data:** 2026-12-04
- **Domínios:** `seguranca`, `rbac`, `auditoria`, `frontend`
- **Requisitos atendidos:** `US-001` a `US-004` (`AC-001` a `AC-012`) definidos no [PRD](prd.md) e [Spec](spec.md).

## Restrições e regras anteriores

- Preservar arquitetura estática (HTML/CSS/ES Modules sem bundler) e Supabase Edge Functions (Deno) + PostgreSQL.
- Preservar todos os contratos HTTP existentes consumidos por `login.html`, `dashboard.html`, `profile.html`, `admin.html` e `index.html`.
- `service_role` nunca exposta no navegador; `P-001` a `P-004` da [Constituição](../../constituicao.md) aplicáveis.

## Alternativas consideradas

1. **Manter arquitetura estática + Edge Functions modularizadas + RBAC em tabela `portal_user_roles` (Escolhida):**
   - *Benefícios:* zero mudança de infra/build, compatível com deploy Vercel + Supabase atual, suporta histórico de concessão/revogação (`granted_by`, `granted_at`, `revoked_at`), fácil evolução futura para `super_admin` sem alterar schema.
   - *Custos/Limitações:* exige cuidado com `localStorage` até eventual adoção de BFF `HttpOnly`, mitigado por eliminação total de DOM XSS e CSP.
2. **Coluna simples `role` em `portal_users`:**
   - *Limitações:* não registra quem concedeu/revogou nem histórico temporal sem tabela adicional.
3. **Introduzir BFF na Vercel com cookies `HttpOnly` já na Fase 1:**
   - *Rejeitada para Fase 1 por decisão do cliente (`DEC-012`)* para preservar simplicidade e evitar proxy adicional neste ciclo.

## Decisão e justificativa

- Persistir papéis em `public.portal_user_roles` (`role_key IN ('student', 'admin')` na Fase 1, preparado para futura inclusão de `'super_admin'`) e `account_status` (`active`, `suspended`, `anonymized`) em `public.portal_users`.
- Centralizar resolução de sessão e papel em `supabase/functions/_shared/auth.ts` (removendo duplicação entre `portal-auth` e `portal-enroll`) com fallback controlado para `PORTAL_ADMIN_EMAILS` **somente se** explicitamente habilitado durante transição/migração (ou sincronizado na migration inicial via variável/seed seguro), garantindo que o banco seja a fonte canônica.
- Substituir toda construção dinâmica de HTML via `innerHTML` e `onclick="..."` por helpers DOM seguros em `lib/dom.js` (`createElement`, `textContent`, `addEventListener`), permitindo adotar CSP restritiva com `Content-Security-Policy-Report-Only` em `vercel.json`.

## Consequências e riscos

- **Positivas:** elimina superfície de DOM XSS, bloqueia invocação anônima de `SECURITY DEFINER`, habilita auditoria rastreável e rate limit persistido em banco.
- **Riscos:** divergência temporária caso `PORTAL_ADMIN_EMAILS` em produção contenha e-mails ainda não populados em `portal_user_roles` após deploy da Edge Function. Mitigação detalhada na seção 17 do [TDD](design.md): função helper faz lookup no banco e, durante janela controlada configurada por flag, sincroniza/consulta apenas se a tabela de papéis não tiver nenhum admin cadastrado (bootstrap seguro) ou mediante script de migração prévio.

## Validade, revisão e substituição

- Esta decisão substitui a autorização exclusivamente por `PORTAL_ADMIN_EMAILS` e substitui o uso de `innerHTML` para dados dinâmicos.
- Deve ser revisitada caso o produto decida adotar `super_admin` no painel (`DEC-003`) ou BFF `HttpOnly` (`DEC-012`).

## Respostas e aprovação

- `DEC-003`: *"Apenas student e admin no banco na Fase 1 (promoção de admin via SQL/procedimento seguro)"* — Usuário via `ask_question`, 2026-12-04.
- `DEC-012`: *"Fase 1: manter token em localStorage após eliminar DOM XSS e aplicar CSP (sem BFF ainda)"* — Usuário via `ask_question`, 2026-12-04.
- `DEC-017`: *"Sim, ajustar os globs do projeto e iniciar Onda 0/1 (Hardening + RBAC + XSS) via onp-spec"* — Usuário via `ask_question`, 2026-12-04.
