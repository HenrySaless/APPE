<!-- onp-spec:documentation-contract=v1 -->

# Pesquisa de produto: sec fundacao hardening rbac

> feature: sec-fundacao-hardening-rbac
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Pergunta e hipótese

- **Pergunta:** Como eliminar os riscos imediatos de segurança (RPC `SECURITY DEFINER` exposta a `PUBLIC`, DOM XSS com token em `localStorage`, CORS `*`, ausência de rate limit/auditoria e autorização via env var) preservando a arquitetura estática + Supabase Edge Functions sem adicionar frameworks?
- **Hipótese:** Utilizando helpers DOM nativos (`createElement`/`textContent`), extração de módulos `_shared/` no Deno, tabela dedicada de papéis (`portal_user_roles`), `REVOKE EXECUTE FROM PUBLIC` no PostgreSQL e tabela `portal_rate_limits`, alcançamos os controles OWASP/Supabase recomendados com zero dependências externas adicionais no frontend.

## Concorrentes e alternativas

| Produto / alternativa | Comportamento observado | Fonte primária | Data da consulta | Limitações |
|---|---|---|---|---|
| Estado atual do APPE (`main`) | `innerHTML` com interpolação, `cors: *`, `PORTAL_ADMIN_EMAILS`, `SECURITY DEFINER` sem `REVOKE FROM PUBLIC` | Código local (`index.html`, `admin.html`, `portal-auth`, `20260522`) | 2026-12-04 | Superfície de XSS, abuso de RPC e falta de auditoria |
| DOMPurify + `innerHTML` | Sanitiza HTML antes de inserir no DOM | OWASP XSS Prevention Cheat Sheet | 2026-12-04 | Adiciona dependência externa desnecessária quando os dados são texto puro |
| APIs DOM nativas (`createElement` + `textContent`) + CSP | Trata dados como texto literal e bloqueia scripts inline/não autorizados no browser | OWASP XSS Prevention Cheat Sheet | 2026-12-04 | Requer remover `onclick="..."` inline dos templates |
| PostgreSQL `REVOKE EXECUTE FROM PUBLIC` + `SECURITY DEFINER` + `search_path` fixo | Impede `anon`/`authenticated` de invocar funções privilegiadas via PostgREST | Documentação Supabase RLS / PostgreSQL `GRANT` | 2026-12-04 | Exige auditoria também no banco em produção |

## Evidências e dados

- Inspeção direta do repositório (2026-12-04):
  - `supabase/migrations/20260522_portal_course_capacity.sql#L125-L136`: apenas `GRANT EXECUTE ... TO service_role`, sem `REVOKE ALL ... FROM PUBLIC, anon, authenticated`.
  - `index.html#L786-L806`, `admin.html#L292-L359`, `dashboard.html#L69-L93`: 3 pontos de construção via `innerHTML` com dados de banco.
  - `index.html#L473-L491`: `startsAt.getMonth()` depende do fuso local do dispositivo.
  - `index.html#L270,L341,L378`: ~300 KB de imagens inline em base64 no HTML.
- Dados quantitativos de tráfego/latência de produção não coletados nesta fase (sem telemetria local conectada).

## Viabilidade matemática e estatística

- Custo de implementação adicional de dependências frontend: **0 bytes** de bibliotecas externas (uso exclusivo de APIs padrão do navegador e Deno/Web Crypto).
- Redução estimada de tamanho do `index.html` ao mover imagens base64 para arquivos estáticos em `IMG/`: de ~345 KB para ~45 KB (medição exata será verificada após a edição).

## Proposta e alternativas ao pedido

- Recomendação mantida: corrigir primeiro a fundação de segurança e XSS mantendo `localStorage` com CSP em `Report-Only` na Fase 1, deixando eventual BFF `HttpOnly` para decisão/fase posterior conforme `DEC-012`.

## Decisão e experimento

- Decisões `DEC-003`, `DEC-012` e `DEC-017` respondidas e aprovadas pelo responsável em 2026-12-04 via `ask_question`.
- Validação executável: suíte `node --test` cobrindo `AC-001` a `AC-012` e princípios `P-001` a `P-004`, mais verificação visual no navegador.
