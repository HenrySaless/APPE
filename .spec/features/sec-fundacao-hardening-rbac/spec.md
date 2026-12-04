<!-- onp-spec:documentation-contract=v1 -->

# Spec: Sec fundacao hardening rbac

> feature: sec-fundacao-hardening-rbac
> status: auditada

## Contexto

Estabelece a fundação de segurança, controle de acesso baseado em papéis (`student` e `admin`), trilha de auditoria, rate limiting, CORS/CSP e renderização DOM segura em `America/Recife` para proteger o portal APPE antes da evolução das demais funcionalidades.

## Histórias

### US-001 — Proteção de funções privilegiadas e acesso ao banco

Como responsável técnico do APPE, quero que funções SQL `SECURITY DEFINER` e tabelas privadas bloqueiem acesso direto de clientes anônimos ou comuns, para que nenhuma regra de negócio seja contornada via chave pública `anon`.

#### AC-001 — Revogação de execução pública em funções SECURITY DEFINER

- **Dado** a migration de hardening aplicada no esquema `public`
- **Quando** inspeciona-se as permissões de execução de `portal_attempt_course_enrollment` e demais funções `SECURITY DEFINER`
- **Então** o privilégio `EXECUTE` está explicitamente revogado de `PUBLIC`, `anon` e `authenticated` e concedido exclusivamente a `service_role`.

#### AC-002 — RLS restritiva e privilégios mínimos em todas as tabelas do portal

- **Dado** todas as tabelas do esquema `public` do portal (`portal_users`, `portal_sessions`, `course_enrollments`, `portal_courses`, `portal_password_reset_tokens`, `portal_user_roles`, `portal_audit_logs`, `portal_rate_limits`)
- **Quando** verifica-se o DDL das migrations
- **Então** todas possuem RLS habilitada, `REVOKE ALL` de `anon` e `authenticated` e política restritiva explícita bloqueando acesso direto.

### US-002 — Controle de acesso por papéis persistidos e estado da conta

Como administrador do APPE, quero que permissões administrativas e bloqueio de contas sejam validados no backend contra o banco de dados, para que manipulações no navegador não concedam privilégios nem permitam acesso a contas suspensas.

#### AC-003 — Autorização administrativa validada contra papéis do banco

- **Dado** um usuário autenticado sem papel `admin` ativo em `portal_user_roles` (ainda que envie `isAdmin: true` ou `role: "admin"` no payload ou `localStorage`)
- **Quando** tenta executar qualquer ação administrativa no backend
- **Então** a requisição é recusada com aviso de acesso restrito a administradores (HTTP 403) e nenhuma alteração é persistida.

#### AC-004 — Contas suspensas ou anonimizadas são bloqueadas no backend

- **Dado** uma conta de usuário com `account_status` diferente de `active` no banco
- **Quando** tenta autenticar, validar sessão ou realizar inscrição
- **Então** o backend nega o acesso (HTTP 401 ou 403) sem criar sessão ou inscrição.

#### AC-005 — Header global exibe Painel do administrador apenas após confirmação do servidor

- **Dado** uma resposta de sessão confirmada pelo backend indicando papel administrativo (`isAdmin: true`)
- **Quando** a navegação global é renderizada em `index.html`, `dashboard.html`, `profile.html` ou `admin.html`
- **Então** o link para `admin.html` aparece para o administrador confirmado e permanece oculto para visitantes e alunos comuns.

### US-003 — Auditoria, rate limiting, CORS e CSP

Como responsável pela segurança operacional, quero trilha de auditoria append-only, limite de requisições abusivas e restrição de origens/scripts, para rastrear ações administrativas e mitigar ataques automatizados e sequestro de sessão.

#### AC-006 — Ações administrativas registram auditoria sem dados secretos

- **Dado** uma ação administrativa executada por um administrador autenticado
- **Quando** a operação conclui (ou é negada)
- **Então** um registro é persistido em `portal_audit_logs` contendo ator, papel, ação, entidade, `request_id` e dados filtrados sem senhas, hashes ou tokens.

#### AC-007 — Rate limiting bloqueia excesso de tentativas em endpoints sensíveis

- **Dado** um identificador ou origem que ultrapassa o limite de tentativas na janela configurada
- **Quando** envia uma nova requisição de login ou recuperação
- **Então** o servidor bloqueia a tentativa com aviso de limite excedido (HTTP 429 e cabeçalho `Retry-After`) sem processar credenciais ou envio de e-mail.

#### AC-008 — CORS por allowlist exata e cabeçalho CSP configurado

- **Dado** origens autorizadas configuradas em `ALLOWED_ORIGINS` e configuração da Vercel em `vercel.json`
- **Quando** uma requisição é avaliada pelo helper CORS com origem não listada (inclusive tentativa de substring)
- **Então** o header `Access-Control-Allow-Origin` não autoriza a origem externa e `vercel.json` inclui diretiva `Content-Security-Policy-Report-Only`.

### US-004 — Renderização segura sem DOM XSS e catálogo consistente

Como servidor/visitante do portal, quero que o catálogo e as páginas internas exibam textos com segurança contra scripts injetados, datas corretas no fuso de Pernambuco e feedback claro quando o backend falhar, para navegar e me inscrever com confiança.

#### AC-009 — Renderização DOM segura sem innerHTML nem onclick inline

- **Dado** dados de curso ou usuário contendo marcação HTML ou payload XSS (`<img src=x onerror=alert(1)>` ou `';alert(1);//`)
- **Quando** as telas do portal (`index.html`, `dashboard.html`, `admin.html`) renderizam esses dados
- **Então** todos os valores são exibidos como texto literal via `createElement`/`textContent` sem interpretação HTML nem atributos `onclick` inline.

#### AC-010 — Classificação de mês e filtro Jun+ consistentes em America/Recife

- **Dado** um curso com `starts_at` em `2026-06-01T01:00:00Z` (correspondente a `31/05/2026 22:00` em `America/Recife`) e cursos de anos distintos
- **Quando** o utilitário de datas formata e filtra o catálogo
- **Então** o curso é classificado em `maio` de `2026` e o filtro `Jun+` considera apenas meses de junho a dezembro do ano do calendário.

#### AC-011 — Catálogo sinaliza indisponibilidade real sem permitir inscrição por fallback estático

- **Dado** uma falha ao buscar cursos do backend (`list_courses`)
- **Quando** a página inicial conclui o carregamento
- **Então** exibe aviso explícito de indisponibilidade com opção de tentar novamente e não permite iniciar inscrição sobre dados locais estáticos.

#### AC-012 — Unificação de cliente HTTP/sessão e limpeza estrutural do index.html

- **Dado** a página `index.html` atualizada
- **Quando** inspeciona-se seus scripts e estrutura HTML
- **Então** utiliza `lib/portal-auth.js` e `lib/portal-session.js` sem duplicar `callPortalFunction`/`getStoredSession`, possui `<div class="nav-brand">` válido, não referencia âncora inexistente `#presenciais` e não embute imagens base64 inline no HTML.

## Fora de escopo

- Implementação de Google OAuth (`DEC-006`) e Magic Link (`DEC-005`).
- Alteração de regra de política mínima de 8 caracteres no cadastro/redefinição (`DEC-016` — será entregue na Onda 2 de autenticação).
- Ementa estruturada, página individual do curso, sessões múltiplas, redução de vagas e exportação `.xlsx` (Ondas 3–5).

## Suposições

| ID | Suposição | Status | Resolução |
|---|---|---|---|
| ASM-001 | Na implantação inicial em produção, a tabela `portal_user_roles` iniciará vazia até o seed dos administradores atuais; portanto o bootstrap controlado usando `PORTAL_ADMIN_EMAILS` só atua enquanto não existir nenhum registro `admin` ativo em `portal_user_roles`. | confirmada | Validada no TDD §5 e alinhada com `DEC-003` (aprovada em 2026-12-04). |
| ASM-002 | Testes locais das regras de Edge Functions nesta máquina sem Deno CLI podem executar lógica compartilhada importável em Node.js (`node --test`), complementados por auditoria contratual dos entrypoints Deno. | confirmada | Constatado no ambiente local (`node v24.4.1`, sem `deno` no `PATH`). |

## Perguntas em aberto

Nenhuma.

## Documentos relacionados

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)
