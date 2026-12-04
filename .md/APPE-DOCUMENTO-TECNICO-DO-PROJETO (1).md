# APPE — Documento técnico do projeto

**Documento:** visão técnico-funcional, arquitetura e requisitos operacionais do portal APPE  
**Versão:** 1.1 — documento consolidado e ampliado  
**Estado:** descrição do sistema existente e detalhamento dos comportamentos funcionais e técnicos requeridos  
**Repositório de referência:** `HenrySaless/APPE`, branch `main`  
**Escopo:** contexto institucional, arquitetura, módulos, perfis de acesso, fluxos de uso, regras de negócio, modelo de dados, integrações, segurança, operação e validação do portal.

---

## 0. Objetivo, escopo e leitura das informações

Este documento descreve o portal APPE como produto de software. Reúne a arquitetura identificada no repositório, os fluxos já existentes, as funcionalidades desejadas, as regras de negócio, os requisitos de segurança e as necessidades operacionais. Seu conteúdo diferencia o que foi localizado no código do que representa comportamento solicitado, recomendação técnica ou decisão de negócio ainda não definida.

Use as seguintes classificações ao revisar cada afirmação:

- **[BASELINE CONFIRMADO NO CÓDIGO]** — comportamento ou estrutura identificados nos arquivos e nas migrações do repositório.
- **[REQUISITO NOVO]** — funcionalidade explicitamente solicitada para o produto.
- **[ORIENTAÇÃO TÉCNICA OBRIGATÓRIA]** — controle necessário para implementar o requisito com integridade, segurança ou rastreabilidade.
- **[RECOMENDAÇÃO]** — solução técnica preferencial, sujeita a validação de arquitetura quando houver impacto relevante.
- **[PENDENTE DE DECISÃO]** — regra de negócio cujo impacto precisa ser confirmado antes de implementar o comportamento correspondente.
- **[NÃO IMPLEMENTADO / NÃO COMPROVADO]** — não foi possível confirmar a existência do comportamento nos arquivos analisados. Não declarar como pronto apenas porque há um rótulo, botão, tipo ou referência textual.

A presença de uma função no frontend não comprova que a operação esteja protegida no backend. A presença de uma tabela em uma migration não comprova que ela exista corretamente no banco de produção. A presença de uma variável de configuração não comprova que o serviço externo esteja configurado ou funcional.

A referência para o comportamento implementado é o código versionado; o estado efetivamente implantado depende também do banco de dados, das configurações e dos serviços do ambiente correspondente. Ao identificar divergência entre código, banco e produção, registrar a diferença antes de executar qualquer mudança.

## 0.1. Precisão dos requisitos e tratamento de lacunas

Cada funcionalidade do APPE deve ser descrita por comportamento verificável, e não somente por uma intenção genérica. Ao detalhar qualquer fluxo, identificar explicitamente:

1. **Ator e permissão:** quem pode iniciar a ação e qual papel é exigido.
2. **Pré-condições:** estado da conta, curso, inscrição, sessão e demais condições necessárias.
3. **Fluxo principal:** sequência de ações e resultados observáveis na interface e no backend.
4. **Fluxos alternativos:** estados vazios, duplicidade, concorrência, cancelamento, expiração, indisponibilidade e falhas externas.
5. **Dados envolvidos:** campos recebidos, normalização, validação, persistência, leitura e exposição.
6. **Transições de estado:** estados permitidos, estados proibidos e condições para cada transição.
7. **Efeitos colaterais:** e-mails, atualização de vagas, criação de auditoria, links de calendário e outras operações decorrentes.
8. **Segurança e privacidade:** autorização, ownership, minimização de dados, rate limiting e proteção contra abuso.
9. **Critério de conclusão:** resultado que possa ser verificado por teste, consulta, resposta HTTP ou observação de interface.

Critérios de aceite devem ser objetivos e testáveis. Expressões como “rápido”, “intuitivo”, “seguro”, “completo” ou “bem organizado” não são suficientes isoladamente: devem ser acompanhadas por métricas, limites ou comportamentos observáveis. Quando o valor necessário ainda não estiver definido, registrar como decisão pendente em vez de inventar um número.

Não presumir regras de negócio ausentes. Distinguir claramente uma recomendação técnica de uma regra aprovada pela instituição. Uma hipótese necessária para explorar uma alternativa deve ser identificada como hipótese e não pode ser tratada como requisito confirmado. Perguntas que alterem dados, permissões, comunicação com alunos, retenção ou impacto coletivo devem ser resolvidas pelo responsável do produto antes da ativação do comportamento correspondente.

## 0.2. Complexidade, impacto e delimitação das mudanças

A extensão da solução deve ser proporcional ao risco e à complexidade da mudança. Ajustes visuais isolados podem ter validação localizada; mudanças que atravessem frontend, Edge Functions, PostgreSQL, autenticação ou serviços externos exigem análise de impacto entre todos esses componentes. Mudanças que alterem dados históricos, permissões, capacidade de cursos ou comunicação em massa exigem plano explícito de migração, contingência e reversão.

Uma mudança não deve ser considerada isolada apenas porque foi solicitada em uma única frase. Antes de alterar um comportamento, identificar seus consumidores, dependências, contratos, efeitos laterais e invariantes relacionados. Preservar compatibilidade com fluxos existentes ou descrever e validar uma migração quando a compatibilidade não puder ser mantida.

### 0.1. Princípios de implementação

1. O backend e o banco de dados são a autoridade para autenticação, autorização, inscrições, disponibilidade de vagas, papéis de usuário e operações administrativas.
2. O frontend controla apresentação, experiência de uso e validações preliminares; nunca é a autoridade final de uma regra de negócio.
3. Toda alteração em dados persistentes deve respeitar invariantes, integridade referencial, concorrência e trilha de auditoria.
4. Nenhuma operação administrativa pode ser autorizada somente porque um botão ou link está visível, porque `localStorage` contém `isAdmin: true` ou porque o cliente enviou `role: "admin"`.
5. Toda ação destrutiva ou de impacto coletivo deve apresentar uma prévia do impacto e exigir confirmação explícita antes da execução.
6. Dados apresentados ao usuário devem refletir o estado persistido confirmado pelo backend. Não exibir sucesso antes da confirmação da operação.
7. Dados pessoais devem ser minimizados, protegidos em trânsito e em repouso, e expostos apenas a perfis autorizados e para finalidade operacional legítima.
8. Não introduzir dependências, frameworks, serviços, tabelas, endpoints ou rotas sem justificar sua necessidade e avaliar compatibilidade com a arquitetura atual.
9. Não remover, renomear ou alterar contratos existentes sem mapear consumidores, planejar compatibilidade e documentar a migração.
10. Todo novo comportamento deve ter critérios de aceite observáveis e testes rastreáveis.

---

# 1. Contexto e objetivo do produto

O APPE é o portal institucional da **Academia de Polícia Penal de Pernambuco**, destinado à divulgação, organização, gerenciamento e inscrição em cursos de capacitação para servidores da Polícia Penal de Pernambuco.

O sistema deve atender a três perfis de uso:

- **Visitante não autenticado:** pode consultar as páginas institucionais, o catálogo público de cursos e as respectivas ementas. Não pode realizar inscrição, acessar dados pessoais, consultar inscrições de terceiros ou acessar funcionalidades administrativas.
- **Servidor/aluno autenticado:** pode consultar cursos, inscrever-se em cursos com inscrições abertas, visualizar suas próprias inscrições, consultar e atualizar seus próprios dados cadastrais e encerrar sua sessão.
- **Administrador autenticado:** perfil operacional destinado a instrutores, gestores e ao responsável técnico autorizado. Pode administrar cursos, ementas, inscrições e contas de usuários conforme as permissões atribuídas no backend. O menu administrativo deve ser exibido após a confirmação da sessão e do papel pelo servidor.

O portal deve manter uma separação rigorosa entre **consulta pública** e **operações autenticadas**. A exigência de login é aplicada às operações que modificam dados ou expõem informações privadas, e não à navegação pública do catálogo.

O escopo não inclui funcionalidades de comércio eletrônico, pagamento, Pix, cupons, assinatura premium, estoque de produtos ou fluxo financeiro. Princípios gerais de validação de entrada, autorização e integridade podem ser reaproveitados quando aplicáveis, mas esses módulos não devem ser criados.

---

# 2. Arquitetura e baseline técnico do repositório

## 2.1. Arquitetura identificada

**[BASELINE CONFIRMADO NO CÓDIGO]** O repositório utiliza uma arquitetura de frontend estático com JavaScript nativo e módulos ES, backend hospedado no Supabase e deploy do frontend na Vercel.

- **Frontend:** HTML, CSS e JavaScript nativo; não foi identificado processo obrigatório de build no README.
- **Módulos de frontend:** arquivos ES Modules em `lib/` e scripts de módulo nas páginas HTML.
- **Backend:** Supabase Edge Functions executadas em ambiente Deno/TypeScript.
- **Persistência:** PostgreSQL do Supabase, com migrações versionadas em `supabase/migrations/`.
- **Integrações:** envio transacional de e-mails pela Brevo e geração de links para Google Agenda.
- **Hospedagem:** configuração Vercel em `vercel.json`; funções do Supabase são implantadas separadamente.

Não presumir que exista React, Next.js, Node backend, Express, ORM, API REST própria hospedada na Vercel ou pipeline de compilação. Caso uma mudança exija adicionar uma dessas tecnologias, justificar a necessidade, explicar os impactos arquiteturais e obter validação técnica antes de adotá-la.

## 2.2. Mapa dos arquivos relevantes

| Caminho | Responsabilidade identificada |
|---|---|
| `index.html` | Página institucional, catálogo, filtros, estado de sessão e ação de inscrição |
| `login.html` | Login por matrícula/senha e cadastro de usuário |
| `dashboard.html` | Perfil resumido do servidor e listagem das próprias inscrições |
| `profile.html` | Atualização dos dados cadastrais do usuário autenticado |
| `admin.html` | Painel administrativo, cursos e inscritos |
| `forgot-password/index.html` | Solicitação de recuperação de senha |
| `update-password/index.html` | Definição de nova senha por fluxo de recuperação |
| `appe.config.js` | Configuração pública do frontend para conexão com Supabase e URL de recuperação |
| `lib/supabase.js` | Inicialização do cliente `supabase-js` no frontend |
| `lib/portal-auth.js` | Cliente HTTP para a Edge Function `portal-auth` |
| `lib/portal-session.js` | Persistência da sessão própria do portal no navegador |
| `lib/password-recovery.js` | Fluxo de recuperação, validação e atualização de senha |
| `components/toast.js` | Componente de notificações toast |
| `styles/portal-layout.css` | Estilos compartilhados das páginas internas |
| `styles/auth-recovery.css` | Estilos das páginas de recuperação de acesso |
| `supabase/functions/portal-auth/index.ts` | Autenticação própria, cadastro, sessão, perfil, cursos e operações administrativas |
| `supabase/functions/portal-enroll/index.ts` | Endpoint de inscrição em curso e envio da confirmação |
| `supabase/functions/_shared/db.ts` | Cliente administrativo do banco, hash SHA-256 e resposta JSON |
| `supabase/functions/_shared/cors.ts` | Tratamento de CORS |
| `supabase/functions/_shared/email.ts` | Envio transacional via Brevo e escape HTML de e-mail |
| `supabase/functions/_shared/google-calendar.ts` | Geração de link para adicionar curso ao Google Agenda |
| `supabase/migrations/` | Evolução do schema, autenticação, cursos, capacidade e tokens de recuperação |
| `vercel.json` | Rewrites e cabeçalhos HTTP de segurança |

Antes de alterar um módulo, identificar suas importações, funções consumidoras, contratos HTTP, referências em HTML e dependências de banco. Evitar duplicar lógica de autenticação ou de inscrição em páginas diferentes.

## 2.3. Modelo de dados existente

**[BASELINE CONFIRMADO NAS MIGRAÇÕES]** As migrações analisadas estabelecem, entre outras, as seguintes estruturas:

### `public.portal_users`

Cadastro principal de usuários do portal. Campos identificados:

- `id`: UUID e chave primária;
- `nome_completo`: nome do usuário;
- `email`: e-mail cadastrado;
- `numero`: telefone;
- `matricula`: matrícula institucional;
- `metodo_login`: método de autenticação registrado;
- `password_hash`: hash da senha, adicionado em migração posterior;
- `ultimo_login_em`: data/hora do último login;
- `created_at` e `updated_at`.

**Ponto de modelagem:** não foi identificado campo explícito de estado da conta (`active`/`disabled`) nas colunas atuais. Como a administração precisa consultar se o cadastro está ativo, adicionar estado de conta persistido (por exemplo `account_status` com valores estritamente definidos) ou formalizar que “ativo” significa apenas “registro existente e não excluído”. Preferir estado explícito para permitir suspensão sem apagar dados. O backend deve bloquear login, magic link, OAuth e novas inscrições para conta suspensa, sem depender da interface.

Há índices únicos para e-mail e matrícula. O e-mail possui também índice de unicidade sobre `lower(email)`, de modo a impedir duplicidade apenas por diferença de caixa.

### `public.portal_sessions`

Sessões próprias do portal:

- `id`: UUID;
- `user_id`: referência a `portal_users(id)`;
- `session_token_hash`: hash SHA-256 do token de sessão;
- `expires_at`: expiração;
- timestamps.

O token em texto puro é entregue ao navegador; o banco armazena seu hash. A validade configurada em `portal-auth/index.ts` é de sete dias.

### `public.portal_courses`

Catálogo persistido de cursos:

- `id`: UUID;
- `title` e `description`;
- `instructor_name`;
- `starts_at`: timestamp com fuso;
- `modality`: `online`, `presencial` ou `ambos`;
- `location`;
- `status`: `aberto` ou `encerrado`;
- `capacity_limit`;
- `created_by`;
- timestamps.

A migração de capacidade admite `capacity_limit` nulo ou positivo, embora o formulário administrativo atual exija valor inteiro positivo para criação. A regra de negócio precisa definir se cursos sem limite de vagas são permitidos; essa decisão não deve ser inferida apenas a partir da nulabilidade da coluna no banco.

### `public.course_enrollments`

Registros de inscrição:

- `id`: UUID;
- `user_id`: referência a `portal_users(id)`;
- `course_id`: atualmente armazenado como `text`;
- snapshots de título, modalidade, data, período, status, local, instrutor e link de calendário;
- timestamps.

Existe unicidade para o par `(user_id, course_id)`. **Ponto técnico relevante:** `course_id` é `text`, enquanto `portal_courses.id` é UUID; a função RPC recebe UUID e converte para texto. Não criar novas relações assumindo que existe uma FK entre essas colunas. Uma futura conversão para UUID/FK deve ser planejada com migração compatível, validação dos valores existentes e tratamento de históricos órfãos.

### `public.portal_password_reset_tokens`

Tokens de redefinição de senha:

- `id`, `user_id`, `token_hash`, `expires_at`, `used_at` e `created_at`.
- A migration habilita RLS e revoga acesso direto de `anon` e `authenticated`.

### Função `public.portal_attempt_course_enrollment`

A migration de capacidade cria uma função PL/pgSQL `SECURITY DEFINER` que:

1. localiza o curso;
2. bloqueia a linha com `SELECT ... FOR UPDATE`;
3. conta inscrições existentes;
4. verifica se o curso está encerrado;
5. verifica duplicidade do usuário naquele curso;
6. compara a quantidade inscrita com o limite de vagas;
7. registra a inscrição;
8. atualiza o status do curso quando a capacidade é atingida;
9. retorna o resultado da operação.

A operação deve continuar centralizada em lógica transacional no banco ou em mecanismo equivalente com garantias de concorrência. Não substituir esse controle por uma contagem feita somente no JavaScript.

**Auditoria de segurança obrigatória:** por ser `SECURITY DEFINER`, a função executa com privilégios elevados e pode contornar RLS. Confirmar no banco efetivo os privilégios de `EXECUTE`; a migration concede execução a `service_role`, mas isso não deve ser interpretado, isoladamente, como prova de que `PUBLIC`, `anon` e `authenticated` não possuam privilégio herdado ou concedido anteriormente. Revogar explicitamente os privilégios que não forem necessários e manter `search_path` fixo. Não expor função privilegiada diretamente ao cliente.

## 2.4. Contratos de backend existentes

A Edge Function `portal-auth` recebe requisições `POST` com um campo `action`. Foram identificadas ações como:

- `login`;
- `register`;
- `session`;
- `logout`;
- `list_courses`;
- `update_profile`;
- `prepare_password_recovery`;
- `verify_password_reset_token`;
- `reset_password_with_token`;
- `sync_recovery_password`;
- `admin_enrollments`;
- `admin_list_courses`;
- `admin_remove_enrollment`;
- `admin_delete_course`;
- `admin_create_course`;
- `admin_update_course_status`;
- `admin_update_course_capacity`.

A Edge Function `portal-enroll` executa a inscrição do usuário autenticado e envia confirmação por e-mail, com link do Google Agenda.

**Diretriz de compatibilidade:** antes de criar, renomear ou remover uma `action`, pesquisar todas as chamadas em `index.html`, `login.html`, `dashboard.html`, `profile.html` e `admin.html`. Manter contratos explícitos de request/response, códigos HTTP e mensagens de erro. Toda operação administrativa nova deve aplicar autorização no backend, ainda que o frontend também oculte a opção.

## 2.5. Configuração e segredos

- `appe.config.js` expõe URL do projeto Supabase, URL base de Edge Functions, chave pública `anon` e URL pública de redirecionamento. A chave `anon` é pública por definição; não é equivalente à `service_role`.
- `SUPABASE_SERVICE_ROLE_KEY`, `BREVO_API_KEY` e demais segredos devem existir apenas no ambiente server-side das Edge Functions/secret manager.
- `.env`, `.env.local` e variantes estão cobertos pelo `.gitignore`; manter essa proteção.
- Nunca adicionar `service_role`, tokens privados, senhas, credenciais de e-mail ou strings de conexão autenticadas ao frontend, documentação versionada, mensagens de log ou histórico Git.
- Não registrar valores reais de segredos em documentação. Descrever somente os nomes das variáveis e suas finalidades.

## 2.6. Limitações identificadas que devem ser consideradas no planejamento

1. **[DÉBITO TÉCNICO] Sessão no `localStorage`:** `appePortalSession` é armazenada pelo frontend e contém o token de sessão. A autorização continua precisando ser revalidada no servidor. O conteúdo local nunca pode ser usado como prova de papel administrativo.
2. **[DÉBITO TÉCNICO] Allowlist administrativa:** a identificação administrativa atual usa `PORTAL_ADMIN_EMAILS`, variável de ambiente. A nova necessidade exige que os papéis administrativos sejam persistidos e administráveis no banco, com migração controlada.
3. **[DÉBITO TÉCNICO] CORS amplo:** `cors.ts` usa `Access-Control-Allow-Origin: *`. Avaliar allowlist explícita de origens de produção e desenvolvimento.
4. **[DÉBITO TÉCNICO] Renderização por `innerHTML`:** `admin.html`, `dashboard.html`, `profile.html` e `index.html` interpolam valores dinâmicos em templates HTML. Dados de nome, e-mail, título, descrição, local e demais campos não podem ser tratados como HTML confiável.
5. **[DÉBITO TÉCNICO] Fallback local de cursos:** `index.html` mantém arrays estáticos de cursos e os utiliza quando o backend falha. Não permitir que esse fallback seja confundido com o catálogo atualizado ou como fonte autorizadora para inscrições.
6. **[DÉBITO TÉCNICO] Datas e horários:** parte da formatação usa timezone local do navegador, enquanto o backend de inscrição utiliza `America/Recife`. Padronizar parsing, armazenamento e exibição considerando o fuso institucional.
7. **[DÉBITO TÉCNICO] Datas de cursos:** o modelo atual possui `starts_at`, mas não modela explicitamente múltiplos encontros, horário final ou sessões de um mesmo curso. Cursos com vários dias podem exigir entidade de sessões.
8. **[DÉBITO TÉCNICO] Snapshot e relacionamento de inscrição:** `course_id` é texto e não há FK declarada para `portal_courses`; título/data são replicados na inscrição. Planejar integridade e política de atualização de snapshots.
9. **[DÉBITO TÉCNICO] Busca e exportação administrativa:** não foi identificada implementação de busca abrangente de usuários nem exportação `.xlsx`.
10. **[NÃO COMPROVADO] Login Google e magic link de login:** foram encontrados rótulos de método de login e um fluxo de redefinição de senha; isso não comprova OAuth Google ou autenticação por link mágico já implantados.
11. **[NÃO COMPROVADO] Testes automatizados:** a árvore examinada não mostrou suíte de testes configurada. Não alegar cobertura sem testes executados.

---

# 3. Modelo de acesso, identidades e autorização

## 3.1. Matriz de acesso

| Recurso/ação | Visitante | Aluno autenticado | Administrador |
|---|---:|---:|---:|
| Página inicial e páginas institucionais | Sim | Sim | Sim |
| Listar cursos publicados | Sim | Sim | Sim |
| Consultar ementa pública | Sim | Sim | Sim |
| Ver dados pessoais do próprio perfil | Não | Sim | Sim |
| Atualizar o próprio perfil | Não | Sim | Sim |
| Ver as próprias inscrições | Não | Sim | Sim |
| Inscrever-se em curso aberto | Não | Sim | Sim, inclusive operação administrativa em nome de aluno |
| Consultar inscrições de terceiros | Não | Não | Sim |
| Criar/editar/arquivar cursos e ementas | Não | Não | Sim |
| Alterar vagas e status | Não | Não | Sim |
| Adicionar/remover inscritos | Não | Não | Sim |
| Pesquisar contas de usuários | Não | Não | Sim |
| Excluir/anonymizar conta de usuário | Não | Não | Sim, mediante controles reforçados |
| Exportar lista de inscritos para Excel | Não | Não | Sim |
| Conceder/revogar papel administrativo | Não | Não | Apenas perfil de maior privilégio, conforme decisão de governança |

A matriz é uma regra de autorização, não uma simples regra visual. Cada endpoint deve validar a sessão e a permissão exigida antes de consultar ou modificar dados.

## 3.2. Modelo RBAC

**[REQUISITO NOVO]** Os administradores devem ser reconhecidos por um papel persistido no banco de dados, e não exclusivamente por uma lista de e-mails no código ou por um atributo controlável no browser.

Adotar controle de acesso baseado em papéis (**RBAC — Role-Based Access Control**). Modelo mínimo recomendado:

- `student` (ou `user`): servidor/aluno padrão;
- `admin`: administrador operacional — instrutores, gestores e responsável técnico autorizados;
- `super_admin`: papel de governança, destinado a conceder/revogar privilégios administrativos e executar ações críticas de governança.

Todos os usuários com papel `admin` devem ter as capacidades operacionais descritas neste documento. O papel `super_admin` é uma camada adicional para operações de governança, não uma forma de restringir as tarefas cotidianas dos administradores.

**[PENDENTE DE DECISÃO]** Confirmar se a distinção `super_admin` deve existir desde a primeira versão ou se a atribuição de administradores será feita exclusivamente por procedimento manual no banco/ambiente. Não permitir autoatribuição de papel privilegiado em qualquer das alternativas.

### 3.2.1. Persistência dos papéis

Recomendação: criar uma estrutura de associação de papéis, por exemplo `portal_user_roles`, com:

- `user_id` referenciando `portal_users.id`;
- `role_key` restrito a valores previamente permitidos;
- `granted_by` identificando o administrador responsável pela concessão;
- `granted_at`;
- `revoked_at` quando aplicável;
- restrição única adequada para impedir atribuições duplicadas.

Uma coluna única `role` em `portal_users` também pode atender ao cenário mais simples; a escolha deve considerar necessidade de múltiplos papéis e auditoria. Não criar simultaneamente modelos redundantes.

A migração da allowlist `PORTAL_ADMIN_EMAILS` deve seguir uma estratégia controlada:

1. inventariar e validar os e-mails atualmente autorizados;
2. identificar cada conta correspondente em `portal_users`;
3. registrar os papéis administrativos no banco por procedimento privilegiado;
4. testar autorização em todas as ações administrativas;
5. manter mecanismo de bootstrap/recuperação para evitar bloqueio de todos os administradores;
6. remover a allowlist antiga somente após confirmação de equivalência e auditoria.

### 3.2.2. Verificação de autorização

Implementar funções server-side reutilizáveis, conceitualmente equivalentes a:

- `requireSession(request)`: valida token, expiração e existência da sessão;
- `requireRole(session, role)`: verifica o papel do usuário recuperado do banco;
- `requireAdmin(request)`: combina autenticação e papel administrativo;
- `requireSuperAdmin(request)`: valida autorização para governança, quando aplicável.

Não aceitar como prova de identidade ou papel:

- `userId`, `profileId`, `role`, `isAdmin`, `isSuperAdmin` ou `createdBy` enviados pelo cliente;
- valores lidos de `localStorage`;
- parâmetros de URL;
- `raw_user_meta_data` editável pelo usuário;
- campos de formulário que representem permissões.

O identificador do usuário deve ser derivado da sessão validada no backend. Para cada operação que envolva terceiros, o servidor deve verificar explicitamente o papel exigido e a relação com o recurso solicitado.

Respostas padrão:

- `401 Unauthorized`: sessão ausente, inválida, revogada ou expirada;
- `403 Forbidden`: usuário autenticado sem permissão suficiente;
- `404 Not Found`: recurso inexistente ou não acessível, conforme a política que evite revelar existência de recursos privados;
- `400 Bad Request` ou `422 Unprocessable Entity`: dados inválidos;
- `409 Conflict`: conflito de estado, duplicidade ou violação de regra de negócio.

### 3.2.3. Painel administrativo no header

**[REQUISITO NOVO]** Quando o servidor autenticar o usuário e confirmar que ele possui papel administrativo, o header global deve apresentar a opção **Painel do administrador**.

Fluxo:

1. A página inicial consulta a sessão no backend.
2. O backend retorna o perfil e os papéis calculados a partir do banco.
3. Se o papel permitir acesso administrativo, o frontend exibe o item de navegação.
4. Ao clicar, o frontend navega para o painel administrativo.
5. `admin.html` valida novamente a sessão e o papel no backend antes de carregar qualquer dado.
6. Cada ação administrativa realiza nova validação no servidor; a validação feita no carregamento da página não substitui a validação do endpoint.
7. Se a sessão expirar ou o papel for revogado, as ações seguintes devem ser recusadas e a interface deve redirecionar ou solicitar novo login.

O link oculto para visitantes é apenas uma decisão de UX. A segurança deve permanecer mesmo que o usuário digite diretamente `admin.html`, altere o DOM ou chame a Edge Function via HTTP.

---

# 4. Autenticação, cadastro e recuperação de acesso

## 4.1. Princípio geral

O portal deve suportar autenticação segura e coerente com a identidade institucional do servidor. A identidade do usuário deve estar vinculada a uma única conta do portal, com e-mail e matrícula únicos segundo a normalização definida.

**Importante:** o código atual implementa autenticação própria por matrícula/senha e sessões persistidas em `portal_sessions`. Há integração com Supabase Auth em partes do fluxo de recuperação, mas isso não comprova a existência de login Google ou magic link de login. Novas modalidades precisam ser integradas conscientemente ao modelo de identidade existente, sem criar contas paralelas para a mesma pessoa.

## 4.2. Cadastro de novo servidor

### 4.2.1. Campos

O formulário de cadastro deve solicitar:

- nome completo;
- e-mail institucional ou e-mail pessoal autorizado pela regra de negócio;
- telefone;
- matrícula;
- senha;
- confirmação de senha.

A matrícula deve seguir o padrão atualmente utilizado: nove dígitos, barra e dois dígitos (`123456789/01`). A validação de formato não equivale à validação contra uma base oficial da SEAP. Não afirmar que a matrícula foi autenticada institucionalmente se não houver integração comprovada com uma fonte oficial.

### 4.2.2. Fluxo de cadastro

1. O usuário acessa `login.html` e seleciona a aba Cadastro.
2. O frontend valida os campos obrigatórios, formato de e-mail, formato de matrícula e igualdade das senhas.
3. Ao submeter, desabilita o formulário, impede duplo envio e apresenta estado de carregamento acessível.
4. Envia apenas os campos necessários para a Edge Function `portal-auth`.
5. O backend normaliza os dados e repete todas as validações.
6. O backend verifica unicidade de e-mail normalizado e matrícula no banco.
7. Se houver conflito, não cria uma segunda identidade. A resposta deve orientar o usuário a recuperar acesso ou procurar a administração, sem expor desnecessariamente qual conta já existe.
8. Se os dados estiverem disponíveis, o backend calcula o hash da senha com algoritmo de derivação apropriado, salt criptograficamente aleatório e parâmetros documentados.
9. O backend insere o usuário com papel padrão. O cliente não pode definir papel, privilégio, identificador, hash, status administrativo ou método de autenticação privilegiado.
10. A criação de sessão ocorre somente depois de a transação de cadastro ser confirmada.
11. A resposta autenticada fornece o necessário para criar o estado de sessão no cliente.
12. A interface apresenta confirmação e redireciona para o destino apropriado: curso selecionado, quando o cadastro tiver sido iniciado por uma tentativa de inscrição, ou dashboard, no fluxo normal.

### 4.2.3. Unicidade e ativação de conta legada

- E-mail deve ser normalizado com `trim` e `lowercase` antes de qualquer comparação ou persistência.
- Matrícula deve ser normalizada segundo regra definida, removendo espaços externos e preservando o padrão institucional.
- A unicidade deve ser garantida pelo banco, além de validação antecipada no backend. A validação prévia isolada não impede corrida entre duas requisições simultâneas.
- O fluxo atual contém uma exceção de ativação de conta legada quando e-mail e matrícula apontam para o mesmo registro sem hash de senha. Essa exceção só deve ser mantida se a origem e a legitimidade dos registros legados forem confirmadas; não permitir que coincidências parciais ou contas diferentes sejam fundidas automaticamente.
- O conflito de e-mail ou matrícula não deve ser resolvido sobrescrevendo a conta existente.

### 4.2.4. Mass assignment

O backend deve construir explicitamente o objeto persistido a partir de uma allowlist de campos. Campos como `role`, `isAdmin`, `isSuperAdmin`, `user_id`, `id`, `password_hash`, `metodo_login`, `created_by` e equivalentes nunca devem ser aceitos diretamente do payload público.

Teste obrigatório: enviar no cadastro campos adicionais como `role: "admin"`, `isAdmin: true` ou `created_by` deve resultar em campos ignorados ou requisição recusada, mantendo o papel padrão. A conta não pode ganhar privilégio por manipulação do DevTools ou chamada HTTP direta.

## 4.3. Login por matrícula e senha

**[BASELINE CONFIRMADO]** O login atual consulta usuário por matrícula, valida o hash de senha e cria sessão própria do portal.

Critérios:

1. Validar presença de matrícula e senha.
2. Validar o formato da matrícula no frontend e backend.
3. Consultar a identidade correspondente no banco.
4. Verificar a senha por comparação criptográfica segura com o hash armazenado.
5. Responder com mensagem genérica para falha de autenticação, sem distinguir matrícula inexistente de senha incorreta.
6. Atualizar `ultimo_login_em` após autenticação bem-sucedida.
7. Criar token de sessão com gerador criptograficamente seguro.
8. Armazenar no banco somente o hash do token, nunca o token em texto puro.
9. Devolver o token apenas pelo canal necessário para estabelecer a sessão.
10. Não criar conta automaticamente quando a matrícula não existir.

A regra atual de senha mínima de seis caracteres é insuficiente como política definitiva de segurança. Definir formalmente comprimento mínimo, máximo, proteção contra senhas comuns/vazadas e eventual MFA, consultando orientação atual de segurança. Não adotar regras cosméticas de composição sem justificativa; nunca armazenar senha reversível ou em texto puro.

O mecanismo atual usa PBKDF2-HMAC-SHA-256 com salt aleatório e 120.000 iterações. Isso deve ser documentado como estado existente, não presumido como automaticamente adequado para sempre. Qualquer mudança de algoritmo ou custo precisa prever versionamento do hash, rehash após login ou migração controlada, testes e compatibilidade com contas existentes.

## 4.4. Login com Google OAuth

**[REQUISITO NOVO — NÃO COMPROVADO NO CÓDIGO]** Disponibilizar opção de autenticação por conta Google.

Fluxo recomendado:

1. O usuário seleciona “Continuar com Google”.
2. O frontend inicia OAuth pelo provedor configurado no Supabase Auth, com `state`, `nonce` e `redirect_uri` validados pela biblioteca/protocolo adotado.
3. O usuário conclui a autenticação no Google.
4. O callback recebe o resultado do provedor e o cliente encaminha a credencial de acesso ao backend para validação.
5. O backend valida a identidade no Supabase Auth/Google, verifica a validade da credencial e exige e-mail verificado.
6. O backend normaliza o e-mail e procura a conta existente em `portal_users`.
7. Se houver conta correspondente e a regra de vinculação for satisfeita, associa a identidade externa à conta do portal e cria a sessão própria do APPE, ou adota uma sessão unificada após design documentado.
8. Se não houver conta correspondente, não criar silenciosamente uma conta administrativa nem liberar acesso a dados privados. Encaminhar para cadastro ou mensagem genérica de conta não vinculada.
9. Se houver divergência de e-mail, e-mail não verificado, conta já vinculada a outra identidade ou situação ambígua, negar o vínculo automático e encaminhar para recuperação/atendimento administrativo.
10. Nunca confiar em nome, e-mail, `user_metadata` ou papel enviados pelo navegador sem validação criptográfica da identidade no backend.

Não vincular contas apenas porque o usuário digitou o mesmo endereço de e-mail em um formulário. A vinculação deve usar identidade verificada pelo provedor e regras anti-account-takeover.

## 4.5. Acesso por magic link no e-mail

**[REQUISITO NOVO — DIFERENTE DA REDEFINIÇÃO DE SENHA]** Além de login por senha e Google, disponibilizar a opção de enviar um link de autenticação para o e-mail já cadastrado.

O magic link deve autenticar o usuário; não deve alterar a senha. É um fluxo separado de “redefinir senha”.

Fluxo:

1. O usuário escolhe “Receber link de acesso por e-mail”.
2. Informa o endereço de e-mail.
3. O backend normaliza o endereço e aplica controles de rate limit por conta e origem.
4. Se houver conta elegível, gera um token criptograficamente aleatório, com finalidade exclusiva `login`, guarda apenas o hash e define expiração curta (recomendação inicial: até 10 minutos).
5. Envia e-mail com link de uso único para o endereço cadastrado.
6. A interface exibe uma mensagem genérica e idêntica exista ou não uma conta correspondente.
7. Ao abrir o link, o backend valida token, finalidade, validade, estado de uso e associação com o usuário.
8. O consumo do token e a criação da sessão devem ocorrer de forma atômica ou com proteção contra replay/concorrência.
9. O token deve ser invalidado após uso bem-sucedido.
10. O frontend limpa o token da URL após capturá-lo, evitando que ele permaneça no histórico, analytics, referrer ou logs do navegador.
11. O usuário é redirecionado ao dashboard ou ao curso que havia selecionado, conforme contexto seguro previamente preservado.

Não reutilizar indiscriminadamente token de redefinição de senha para autenticação por link. Separar finalidade, escopo, validade e endpoint; ou utilizar uma estrutura genérica de tokens com `purpose` obrigatório e validação estrita.

### 4.5.1. Prevenção de enumeração de contas

O pedido original sugere exibir “este e-mail não está registrado” quando não houver conta. **Essa resposta não deve ser adotada na interface pública**, porque revela a existência de contas e permite enumeração de usuários por e-mail.

Para contas existentes e inexistentes, retornar a mesma mensagem, por exemplo: “Se houver uma conta elegível associada a este e-mail, enviaremos as instruções de acesso”. O tempo de resposta também deve ser suficientemente uniforme para reduzir diferenças observáveis.

A administração pode orientar individualmente um servidor após validar sua identidade por procedimento interno, mas o endpoint público não deve confirmar se o e-mail existe.

## 4.6. Recuperação e redefinição de senha

**[BASELINE CONFIRMADO]** Existe fluxo de recuperação com tabela `portal_password_reset_tokens`, token armazenado como SHA-256, expiração configurada em 45 minutos e envio via Brevo.

Manter a separação de responsabilidades:

- **Magic link:** autentica e cria sessão, sem mudar credencial.
- **Redefinição de senha:** valida token e altera senha, sem autenticar automaticamente uma sessão permanente, salvo decisão explícita de produto.
- **Login Google:** autentica pelo provedor externo e vincula a identidade a uma conta existente conforme regra segura.

Fluxo de redefinição:

1. O usuário solicita redefinição informando e-mail.
2. O frontend valida formato e apresenta estado de carregamento.
3. O backend responde com mensagem genérica, independentemente da existência da conta.
4. Se houver conta, gera token aleatório com finalidade `password_reset`, grava apenas hash, expiração e estado de uso, e envia link por e-mail.
5. O token deve ser longo, imprevisível, de uso único e armazenado apenas como hash.
6. A página `update-password/` valida o token no backend.
7. Se inválido, expirado ou utilizado, não exibe formulário de troca e oferece solicitação de novo link.
8. Se válido, permite informar nova senha e confirmação.
9. O backend repete a validação da política de senha.
10. A atualização do hash e a marcação do token como utilizado devem ocorrer em uma única transação/rotina atômica, evitando que duas requisições concorrentes reutilizem o mesmo token.
11. Após a redefinição, revogar sessões ativas conforme política de segurança e informar claramente o resultado.
12. Nunca registrar token ou senha em logs.

Rate limit obrigatório para solicitações e tentativas de validação. Considerar CAPTCHA/Turnstile ou controle adaptativo quando houver padrão suspeito, sem criar fricção desnecessária para todos os usuários.

## 4.7. Conta com e-mail antigo/inacessível

**[REQUISITO NOVO]** Se o servidor não conseguir acessar o e-mail utilizado originalmente e não puder realizar recuperação, deve existir um fluxo de atendimento por administrador.

Fluxo proposto:

1. O usuário entra em contato com a administração por canal institucional.
2. Administrador autorizado abre a área de gestão de contas.
3. Pesquisa a conta por matrícula, nome ou telefone, com filtros server-side e resultados mínimos.
4. Antes de excluir ou modificar a conta, a administração verifica a identidade do solicitante por procedimento institucional fora do fluxo público do portal. A posse da matrícula ou conhecimento de dados pessoais, isoladamente, não deve ser tratado como prova suficiente.
5. A tela apresenta resumo da conta-alvo e consequências da ação.
6. O administrador seleciona a operação de exclusão/anonimização e informa motivo operacional obrigatório.
7. O backend valida novamente sessão e permissão, solicita confirmação reforçada e executa a operação de forma transacional.
8. Revoga sessões e tokens de autenticação/recuperação.
9. Aplica a política aprovada para inscrições históricas e dados pessoais associados.
10. Registra evento de auditoria sem preservar desnecessariamente e-mail, telefone, matrícula ou outros dados pessoais que deveriam ser apagados.
11. Depois da exclusão efetiva, o usuário poderá iniciar um novo cadastro com os dados liberados, respeitando as regras de unicidade.

A operação deve ser denominada de forma explícita (“Excluir conta” ou “Anonimizar conta”), e não ficar escondida em uma ação genérica. Não realizar exclusão com base apenas em um parâmetro `userId` enviado pelo frontend.

## 4.8. Estados de carregamento e redirecionamento no login/cadastro

**[REQUISITO NOVO]** Ao clicar em Entrar ou Criar conta, a interface deve indicar visualmente que a autenticação/cadastro está sendo processada e que o usuário será redirecionado.

Comportamento:

- Alterar o botão para estado de processamento, com indicador animado discreto e texto como “Validando acesso...” ou “Preparando seu acesso...”;
- desabilitar botão e campos relevantes durante a requisição;
- impedir submissões concorrentes e duplo clique;
- manter a tela atual até o backend confirmar a operação;
- em caso de erro, restaurar o formulário, preservar dados não sensíveis e mostrar mensagem clara;
- somente redirecionar após resposta de sucesso e persistência da sessão;
- utilizar região `aria-live` para leitores de tela;
- respeitar `prefers-reduced-motion` e não depender exclusivamente de animação para comunicar o estado;
- evitar indicar “redirecionando” antes de o backend ter confirmado a autenticação.

Aplicar o mesmo padrão a login por Google e magic link, respeitando que a navegação OAuth depende do retorno do provedor.

---

# 5. Catálogo público, página do curso e ementa

## 5.1. Catálogo público

O catálogo deve ser consultável sem autenticação. O visitante pode:

- alternar entre cursos online e presenciais;
- filtrar por mês;
- visualizar título, modalidade, descrição resumida, instrutor, data/horário, local, status e disponibilidade de vagas quando esses campos forem públicos;
- abrir a página de detalhes/ementa do curso.

O visitante não pode se inscrever. Ao clicar em Inscrever-se sem sessão válida, deve ser encaminhado ao login/cadastro, preservando com segurança o contexto do curso selecionado. Após autenticar, o sistema deve permitir retomar o fluxo sem depender exclusivamente de dados manipuláveis na query string.

### 5.1.1. Fonte de dados

**[BASELINE CONFIRMADO]** `index.html` consulta `portal-auth` com `action: list_courses` e transforma registros do banco em coleções online e presenciais. Quando o backend falha, há arrays locais de fallback.

A fonte oficial do catálogo deve ser `portal_courses` (ou serviço equivalente futuro), não os arrays estáticos embutidos no HTML.

Se a consulta ao backend falhar:

- exibir estado explícito de indisponibilidade/atualização;
- não informar contagem ou disponibilidade como atual se os dados estiverem desatualizados;
- não permitir que o fallback local autorize inscrição;
- se houver fallback visual, identificá-lo como conteúdo estático não atualizado e mantê-lo somente para leitura;
- operações de inscrição sempre consultam o estado atual do backend e do banco.

Não declarar que o catálogo está íntegro apenas porque a página conseguiu renderizar uma lista.

### 5.1.2. Filtros

Manter filtro por modalidade e mês como estado de interface, sem duplicar fonte de dados. O agrupamento “Jun+” deve ser definido como junho a dezembro do ano de referência do calendário, e não como qualquer mês futuro sem ano.

A seleção do mês deve derivar de `starts_at` usando o fuso `America/Recife` e ano explicitamente associado ao curso. Evitar `Date.getMonth()` no fuso local do dispositivo para regras de negócio ou classificação do mês.

Filtros devem operar sobre o conjunto já recebido ou sobre parâmetros server-side quando o volume justificar. Exibir estado vazio com mensagem coerente quando não houver cursos no período.

## 5.2. Página individual de curso

**[REQUISITO NOVO]** Cada curso deve ter uma página de detalhes/ementa acessível ao clicar no título ou no card, conforme definição visual.

A página deve apresentar, quando cadastrado:

- título oficial;
- modalidade;
- data(s), horário(s) e carga horária;
- instrutor(es);
- local ou indicação de ambiente virtual;
- descrição/justificativa;
- objetivo geral;
- objetivos específicos/resultados de aprendizagem;
- público-alvo;
- pré-requisitos;
- conteúdo programático organizado por tópicos/módulos;
- metodologia;
- critérios de frequência/avaliação, quando aplicáveis;
- informações de certificação, quando confirmadas;
- status de inscrição e disponibilidade de vagas.

Não inventar informações pedagógicas, instrutores, carga horária, requisitos ou certificação. Campos não informados devem ser omitidos ou apresentados como “não informado” conforme decisão editorial.

### 5.2.1. Identidade estável e slug

Não utilizar o título como chave primária do curso. A identidade canônica deve continuar sendo um UUID estável (`portal_courses.id`).

Recomendação de URL amigável:

- manter `id` como identificador interno imutável;
- gerar `slug` a partir do título para a URL pública;
- ao alterar título, gerar novo slug;
- guardar o slug anterior como alias/redirect;
- resolver aliases no backend ou no roteamento da aplicação e direcionar para a URL canônica atual;
- impedir que dois cursos ativos tenham slug canônico conflitante;
- preservar referências de inscrição pelo UUID, nunca pelo título.

**[REQUISITO NOVO]** Se o título for alterado, a página antiga deve continuar encaminhando o visitante para a página correta do curso, sem criar curso duplicado e sem perder inscrições históricas.

## 5.3. Modelo de ementa

A ementa deve ser persistida no banco, relacionada ao UUID do curso. Pode ser implementada por colunas estruturadas em `portal_courses` ou por tabela relacionada, conforme análise do schema; evitar campos sem estrutura quando a interface precisar renderizar seções independentes.

Modelo lógico recomendado:

- `summary`: resumo/descrição curta;
- `justification`: justificativa do curso;
- `general_objective`: objetivo geral;
- `specific_objectives`: objetivos específicos;
- `target_audience`: público-alvo;
- `prerequisites`: pré-requisitos;
- `content_outline`: conteúdo programático (lista ordenada de módulos/tópicos);
- `methodology`: metodologia;
- `workload_hours`: carga horária total;
- `certificate_criteria`: critérios de certificação, se aplicáveis;
- `materials_or_requirements`: materiais necessários;
- `published_at` e estado de publicação, quando for necessária aprovação editorial.

Definir se o conteúdo programático será JSON estruturado com validação de schema ou tabelas normalizadas (`course_modules`, `course_topics`). Para conteúdo que exige ordenação, edição e reaproveitamento, preferir estrutura com itens ordenáveis e identificadores estáveis.

A ementa pode ter estado de rascunho e publicado. A página pública só deve exibir versão publicada. A edição de ementa não deve alterar automaticamente inscrições existentes.

## 5.4. Períodos, encontros e horários

O modelo atual tem somente `starts_at`. Isso não representa adequadamente cursos com vários dias/encontros e horário final.

**[RECOMENDAÇÃO]** Avaliar a criação de `portal_course_sessions` com:

- `id` UUID;
- `course_id` UUID com FK;
- `starts_at` e `ends_at` (`timestamptz`);
- `location`/local específico do encontro;
- metadados de acesso remoto, protegendo links privados quando aplicável;
- `sort_order` ou ordenação por data.

Validar `ends_at > starts_at`, encontros coerentes e carga horária total. Se a primeira versão decidir manter somente um evento, documentar expressamente essa limitação e não simular intervalos múltiplos com texto livre.

Armazenar timestamps de forma consistente e exibir datas no fuso institucional `America/Recife`. Links de acesso online, quando privados, não devem ser expostos a visitantes anônimos.

---

# 6. Inscrições de alunos

## 6.1. Regras de negócio

1. Somente usuário com sessão válida pode criar inscrição.
2. O curso deve existir e estar publicado/inscrevível.
3. O status do curso deve permitir inscrição.
4. O usuário não pode possuir duas inscrições ativas no mesmo curso.
5. A inscrição deve respeitar o limite de vagas.
6. A contagem de inscritos deve ser calculada a partir dos registros de inscrição ativos, não informada pelo frontend.
7. A operação deve ser atômica e segura contra requisições concorrentes.
8. Se a vaga for preenchida pela própria inscrição, o backend deve atualizar o estado do curso de maneira consistente.
9. A resposta ao cliente deve distinguir inscrição confirmada, duplicidade, curso encerrado/lotado e falha inesperada.
10. A confirmação por e-mail é efeito posterior à persistência; falha do provedor de e-mail não deve desfazer silenciosamente uma inscrição já confirmada.

## 6.2. Fluxo do aluno

1. O usuário abre o catálogo público.
2. Seleciona um curso.
3. Se não autenticado, é redirecionado para login/cadastro preservando o contexto.
4. Após autenticar, o frontend consulta novamente a sessão e as inscrições do usuário.
5. O usuário solicita inscrição.
6. O backend resolve o usuário pela sessão validada; não aceita `user_id` do navegador.
7. O backend consulta o curso e valida status e limite de vagas.
8. A operação transacional bloqueia o registro do curso ou utiliza mecanismo equivalente para serializar disputas por vagas.
9. Verifica duplicidade de inscrição ativa.
10. Insere a inscrição e atualiza contagem/status dentro da mesma transação.
11. Retorna identificador, resultado, contagem confirmada e estado atualizado.
12. Registra evento de notificação para confirmação por e-mail, com processamento idempotente.
13. Atualiza interface e dashboard com base na resposta confirmada do backend.
14. Se houver falha no envio de e-mail, informar que a inscrição foi persistida e que a notificação está pendente/falhou, sem afirmar que a inscrição falhou.

## 6.3. Concorrência e integridade

Manter a proteção existente de `FOR UPDATE` ou adotar mecanismo equivalente, com prova por teste concorrente.

Não implementar capacidade usando o fluxo inseguro:

`SELECT count(*)` no frontend → comparar com limite → `INSERT` separado sem lock/transação.

Duas requisições simultâneas poderiam enxergar a mesma última vaga e ultrapassar o limite.

A RPC/rotina de inscrição deve validar o identificador real do curso, o usuário derivado da sessão, o status atual, a contagem de inscrições ativas e a duplicidade. Se os parâmetros com título, data, modalidade ou dados do curso forem enviados pelo cliente, não os tratar como verdade: buscar a informação oficial no banco e construir snapshots no backend.

## 6.4. Estado da inscrição

**[RECOMENDAÇÃO]** Evoluir de exclusão física imediata para estados de inscrição, por exemplo:

- `active`;
- `cancelled_by_user`;
- `cancelled_by_admin`;
- `revoked_due_to_capacity_change`.

A contagem de vagas deve considerar apenas inscrições ativas. O aluno deve aparecer no dashboard somente com inscrições ativas, ou com histórico separado se isso for definido.

Se forem mantidas linhas históricas de inscrição, substituir a unicidade atual simples por índice/constraint adequada que garanta no máximo uma inscrição ativa por `(user_id, course_id)` e permita nova inscrição após revogação. Planejar migração de dados antes de alterar a constraint atual.

Não apagar o histórico de forma irreversível apenas para liberar a possibilidade de reinscrição, salvo exigência formal de retenção/eliminação.

## 6.5. Confirmação e lembrete

Após inscrição confirmada:

- enviar e-mail transacional com curso, modalidade, data(s), horário(s), local e status;
- incluir link válido para Google Agenda quando os dados de data/hora forem estruturados;
- não inserir tokens ou dados de sessão no e-mail;
- utilizar escape contextual do conteúdo inserido no HTML;
- manter versão texto (`text/plain`) além do HTML;
- registrar status de envio, provider e identificador de mensagem quando disponível;
- tornar o envio idempotente para evitar e-mails duplicados em retry.

Se houver múltiplas sessões, o evento do calendário deve representar o intervalo ou a sequência de sessões corretamente. Não interpretar datas por extração frágil de texto formatado como `DD/MM` quando o banco possui timestamps estruturados.

---

# 7. Painel administrativo e gestão de cursos

## 7.1. Objetivo

O painel administrativo deve concentrar a gestão operacional do calendário de cursos e de suas inscrições. Deve ser acessível somente após autenticação e validação do papel administrativo no backend.

Todas as ações administrativas devem ser implementadas na Edge Function ou serviço server-side com autorização explícita. O frontend não pode executar alterações diretas em tabelas protegidas nem usar a chave `service_role`.

## 7.2. Cadastro de curso

**[BASELINE CONFIRMADO]** O painel atual já possui formulário de criação com título, descrição, instrutor, data/hora, modalidade, capacidade e local.

**[REQUISITO NOVO]** Expandir o formulário para também suportar a ementa e, quando aplicável, múltiplos encontros/sessões.

Campos mínimos:

- título;
- slug (gerado automaticamente, com opção de ajuste controlado se necessário);
- resumo/descrição;
- ementa estruturada;
- instrutor(es);
- modalidade (`online`, `presencial`, `ambos`);
- data e hora de início;
- data e hora de término ou sessões;
- carga horária;
- local/ambiente;
- limite inicial de vagas;
- status de publicação;
- status de inscrição.

O formulário deve validar campos obrigatórios, formato de data, intervalo temporal, modalidade, carga horária e capacidade positiva. Backend deve repetir as validações; o browser não é barreira de segurança.

Ao criar, atribuir `created_by` com o ID derivado da sessão autenticada, não do payload. O curso deve receber UUID estável e slug único.

## 7.3. Edição de curso

**[REQUISITO NOVO]** Administradores devem conseguir editar todas as informações relevantes do curso:

- título;
- slug/URL pública;
- descrição e ementa;
- instrutor(es);
- modalidade;
- datas e horários;
- sessões;
- local;
- limite de vagas;
- status/publicação.

Ao salvar:

1. carregar a versão atual do curso;
2. validar permissão e dados no backend;
3. comparar os valores anteriores com os novos;
4. identificar alterações de alto impacto (redução de vagas, mudança de data, mudança de título/slug, encerramento, arquivamento);
5. apresentar uma prévia específica do impacto;
6. exigir confirmação para operações destrutivas ou que afetem inscritos;
7. persistir alteração em transação;
8. criar eventos de notificação necessários;
9. registrar auditoria before/after sem incluir segredos;
10. atualizar UI a partir dos dados retornados.

Mudança de título não pode criar um novo curso nem quebrar links existentes. Atualizar o título no registro canônico e manter alias do slug anterior.

Mudança de data/horário deve ser tratada como alteração relevante. **[PENDENTE DE DECISÃO]** Definir se todos os inscritos recebem notificação automática sempre que houver alteração de data/hora/local ou somente quando uma flag explícita de comunicação for marcada.

## 7.4. Limite de vagas e quantidade ocupada

O painel deve exibir:

- limite de vagas (`capacity_limit`);
- quantidade de inscrições ativas (`enrolled_count`);
- quantidade de vagas restantes (`remaining = max(capacity_limit - enrolled_count, 0)`);
- status de inscrição (`aberto`, `encerrado` ou estado equivalente adotado).

`enrolled_count` é dado derivado do banco. Não deve ser um campo numérico editável manualmente, pois isso permitiria divergência entre capacidade e inscrições reais.

A quantidade ocupada deve ser calculada a partir das inscrições ativas ou mantida por mecanismo transacional confiável. Se houver contador materializado para performance, ele deve ser atualizado atomicamente e periodicamente reconciliado com a tabela de inscrições.

## 7.5. Regra especial de redução de capacidade — impacto coletivo

**[REQUISITO NOVO, CONFORME TEXTO DO SOLICITANTE]** A orientação recebida estabelece que, se o novo limite de vagas for menor que o limite anterior, todas as inscrições já realizadas naquele curso devem ser resetadas/revogadas e os alunos afetados devem receber e-mail informando que a inscrição foi revogada e que precisam realizar nova inscrição.

Essa regra é deliberadamente mais ampla do que “revogar apenas o excedente”: pela redação original, qualquer redução do limite — mesmo que ainda existam vagas suficientes para todos os inscritos — provoca a revogação de todas as inscrições. Não reinterpretar silenciosamente essa regra.

### Fluxo obrigatório para implementar a regra literal

1. Administrador informa o novo limite.
2. Backend recupera o limite anterior e a quantidade atual de inscrições ativas.
3. Se `new_capacity >= old_capacity`, atualizar limite sem revogar inscrições.
4. Se `new_capacity < old_capacity`, não salvar imediatamente.
5. Exibir modal/tela de impacto contendo:
   - limite anterior;
   - novo limite;
   - quantidade de inscrições que serão revogadas;
   - identificação do curso;
   - explicação de que todos os inscritos perderão a inscrição ativa;
   - informação de que cada afetado receberá e-mail;
   - aviso de que os usuários precisarão realizar nova inscrição após a reabertura.
6. Exigir confirmação explícita, além da confirmação normal do formulário. Para risco elevado, exigir digitação de texto de confirmação ou reautenticação do administrador.
7. O frontend envia apenas `courseId`, `newCapacity` e prova/nonce de confirmação de impacto; nunca envia a lista de alunos como fonte da verdade.
8. Backend revalida sessão, papel, curso, limite atual e quantidade de inscrições no instante da execução.
9. Uma única operação transacional bloqueia o curso, altera o estado das inscrições ativas para `revoked_due_to_capacity_change`, atualiza o limite, recalcula vagas e define o estado de inscrição resultante.
10. As inscrições revogadas deixam de contar como ocupação e deixam de aparecer como inscrições ativas no dashboard do aluno.
11. A regra de unicidade deve permitir nova inscrição pelo mesmo aluno após a revogação.
12. Para cada usuário afetado, criar um evento de e-mail em uma fila/outbox transacional, associado à operação e com chave idempotente.
13. Após confirmação da transação, processar os envios via Brevo. Falha temporária deve ser retentada sem duplicar e-mail; falha permanente deve ficar registrada para atuação administrativa.
14. O e-mail deve identificar curso e explicar a revogação, sem afirmar que a inscrição foi removida por falha do aluno. Deve orientar a realizar nova inscrição, desde que o curso esteja aberto.
15. Registrar administrador responsável, curso, limite anterior, novo limite, quantidade afetada, horário e resultado da operação na auditoria.

**[PENDENTE DE DECISÃO CRÍTICA]** Confirmar que a intenção é revogar todas as inscrições em qualquer redução, e não somente quando o novo limite for inferior ao número de inscritos. A diferença operacional é significativa. A implementação desta regra deve permanecer bloqueada até essa confirmação explícita, pois afeta todos os alunos inscritos.

### 7.5.1. Consistência entre banco e e-mail

Não tentar enviar e-mails dentro da mesma transação SQL e não fazer a transação depender da disponibilidade da Brevo. Banco e serviço externo não compartilham transação ACID.

Usar padrão **Transactional Outbox**:

- registrar a revogação e os eventos de notificação na mesma transação;
- processar a outbox separadamente;
- usar idempotency key por evento/destinatário;
- controlar tentativas, próximo retry, falha final e data de entrega;
- evitar duplicidade em reexecuções.

## 7.6. Encerramento, reabertura e arquivamento de cursos

Separar, conceitualmente, status de publicação e status de inscrição quando necessário. Um curso pode estar publicado para consulta e com inscrições encerradas.

Estados mínimos a avaliar:

- rascunho/não publicado;
- publicado e aberto para inscrições;
- publicado e encerrado;
- cancelado;
- arquivado.

Não adicionar estados redundantes sem regra de transição definida. O frontend deve mapear estados internos para rótulos claros.

**[RECOMENDAÇÃO]** A ação “Excluir curso” deve executar arquivamento lógico por padrão, preservando histórico de inscrições e auditoria. Exclusão física deve ser excepcional, com confirmação reforçada e política formal de retenção. Isso evita perda de registros administrativos e quebras de integridade.

Ao reabrir curso, recalcular capacidade e inscrições ativas antes de permitir novas inscrições. Se não houver vagas, não permitir reabertura como “aberto” sem uma regra explícita de capacidade.

---

# 8. Gestão de inscritos e operações administrativas sobre alunos

## 8.1. Visualização de inscritos por curso

O painel deve apresentar, para cada curso:

- título e modalidade;
- data/hora ou sessões;
- instrutor;
- status;
- limite de vagas;
- total de inscrições ativas;
- lista de inscritos ativos.

Cada pessoa deve aparecer com seus dados cadastrais permitidos à administração, por exemplo nome, e-mail, telefone e matrícula, além da data/hora da inscrição. Exibir apenas dados necessários à finalidade administrativa.

Implementar paginação server-side quando o volume puder crescer. Não carregar todos os usuários do banco para o browser apenas para preencher um painel.

## 8.2. Adicionar aluno manualmente a um curso

**[REQUISITO NOVO]** O administrador pode adicionar um aluno já cadastrado a um curso.

Fluxo:

1. Administrador abre o curso e seleciona “Adicionar inscrito”.
2. Pesquisa por matrícula, nome ou e-mail.
3. Backend verifica o papel administrativo e executa busca com parâmetros validados/consultas parametrizadas.
4. Interface exibe somente resultados mínimos necessários para identificação.
5. Administrador seleciona o usuário correto.
6. Backend valida que usuário e curso existem, que o curso permite inscrições, que há vaga e que não existe inscrição ativa duplicada.
7. O backend executa a mesma rotina transacional de inscrição utilizada pelo fluxo do aluno, com origem marcada como `admin_manual` e identificação do administrador que realizou a inclusão.
8. Atualiza contagem e status.
9. Registra auditoria.
10. Envia confirmação ao aluno, identificando que a inscrição foi realizada pela administração, se essa regra de comunicação for aprovada.

Não permitir que o administrador cadastre uma inscrição arbitrária fornecendo diretamente nome, matrícula e e-mail sem uma conta correspondente. Se houver necessidade de inscrição de servidor sem conta, criar fluxo próprio de pré-cadastro com validação institucional, não uma inserção livre em `course_enrollments`.

## 8.3. Remover aluno de um curso

**[BASELINE CONFIRMADO PARCIALMENTE]** O painel já possui ação de remoção de inscrição pelo administrador.

Evoluir para:

1. apresentar confirmação com nome do aluno e curso;
2. exigir motivo/justificativa quando a remoção for administrativa;
3. validar sessão e papel no backend;
4. localizar a inscrição pelo ID e verificar seu estado;
5. alterar o estado para `cancelled_by_admin` ou estado equivalente, em vez de apagar fisicamente, salvo regra aprovada;
6. liberar a vaga por cálculo transacional;
7. enviar notificação ao aluno, se previsto na política;
8. registrar evento de auditoria.

A ação deve ser idempotente: uma segunda tentativa não pode criar efeitos colaterais nem e-mails duplicados.

## 8.4. Busca administrativa de contas

**[REQUISITO NOVO]** Criar área administrativa para localizar cadastros de usuários.

Filtros de busca:

- matrícula exata;
- e-mail normalizado;
- nome completo, com busca parcial controlada;
- telefone, quando necessário.

Controles:

- apenas administradores autorizados;
- consultas server-side e parametrizadas;
- limite máximo por página e paginação;
- não retornar hashes de senha, tokens ou metadados de autenticação;
- registrar acessos e ações administrativas relevantes sem despejar dados pessoais completos em logs;
- evitar endpoints públicos que permitam descoberta de usuários;
- aplicar rate limit e monitorar buscas anômalas.

Resultados devem permitir identificar a conta com segurança e abrir uma tela de detalhes administrativos com ações autorizadas.

## 8.5. Excluir conta de usuário

O requisito original prevê excluir completamente os dados do cadastro para permitir novo cadastro com o mesmo e-mail e matrícula quando o usuário perdeu acesso ao endereço antigo.

A operação deve:

1. exigir autenticação administrativa;
2. exigir permissão apropriada e, preferencialmente, confirmação reforçada;
3. selecionar o usuário por registro validado no backend;
4. exibir a conta-alvo e consequências, sem permitir seleção ambígua;
5. exigir motivo obrigatório;
6. revogar sessões ativas;
7. invalidar tokens de recuperação e magic links;
8. excluir ou anonimizar as informações pessoais da conta e relações dependentes conforme a política aprovada;
9. tratar inscrições históricas e contagem de vagas corretamente;
10. assegurar que e-mail e matrícula estejam efetivamente liberados para novo cadastro quando a exclusão for concluída;
11. registrar auditoria sem reter dados pessoais desnecessários;
12. retornar sucesso somente depois da confirmação transacional.

O schema atual usa `ON DELETE CASCADE` para algumas relações (`portal_sessions`, `course_enrollments` e tokens de recuperação associados). Avaliar exatamente o conjunto de dados afetados antes de executar `DELETE` em `portal_users`.

**[RECOMENDAÇÃO]** Diferenciar “desativar conta”, “anonimizar dados” e “excluir permanentemente”. A exclusão permanente deve remover os dados pessoais da conta e seus vínculos conforme a política institucional e as constraints do banco. O evento de auditoria deve sobreviver sem conservar cópia dos identificadores pessoais removidos. Se a instituição exigir retenção de algum registro específico, documentar a base e o prazo em vez de manter dados por conveniência técnica.

---

# 9. Exportação de inscritos para Excel

## 9.1. Objetivo e representação tabular

**[REQUISITO NOVO]** Cada curso deve possuir uma ação “Exportar inscritos” no painel administrativo, gerando um arquivo Excel `.xlsx` com os dados dos inscritos daquele curso.

A estrutura deve seguir a organização tabular de respostas de formulários:

- **uma linha por pessoa inscrita**;
- **uma coluna por atributo/dado**;
- a primeira linha contém os cabeçalhos;
- todos os dados de uma pessoa permanecem na mesma linha;
- não criar uma coluna por aluno, pois isso dificulta ordenação, filtros, importação e análise.

## 9.2. Colunas mínimas

A planilha deve conter, no mínimo, os dados cadastrais e da inscrição autorizados para a administração:

1. Nome completo;
2. E-mail;
3. Telefone;
4. Matrícula;
5. Data e hora da inscrição;
6. Curso;
7. Modalidade;
8. Data(s)/horário(s) do curso;
9. Instrutor(es);
10. Status da inscrição.

Não exportar `password_hash`, tokens, IDs internos desnecessários, dados secretos ou metadados de sessão. Se houver mais campos de perfil no futuro, revisar finalidade e necessidade antes de incluí-los no arquivo.

## 9.3. Layout e usabilidade

- Nome da planilha claro, por exemplo `Inscritos`.
- Cabeçalho destacado e congelado (`freeze top row`).
- Filtros automáticos habilitados no cabeçalho.
- Largura de colunas ajustada ao conteúdo com limite máximo razoável.
- Datas exportadas como valores de data/hora quando suportados, não apenas texto ambíguo.
- Matrícula e telefone exportados como texto para preservar zeros iniciais e pontuação.
- Cabeçalhos padronizados em português.
- Uma linha por inscrição ativa; se a administração precisar de histórico de cancelados/revogados, oferecer opção separada e explicitamente identificada.
- Quando não houver inscritos, gerar arquivo válido com cabeçalhos e indicar “0 inscritos”, ou bloquear com mensagem clara conforme decisão de UX.
- Incluir, opcionalmente, uma área de metadados com nome do curso, data de exportação, status e total exportado.

Nome de arquivo recomendado:

`APPE_Inscritos_<slug-do-curso>_<YYYY-MM-DD_HHmm>.xlsx`

Sanitizar nome do arquivo e nome da worksheet conforme restrições do formato XLSX. Não inserir caracteres inválidos em nomes de planilha.

## 9.4. Segurança da exportação

1. A operação deve ser protegida por autorização `admin` no backend.
2. O endpoint deve receber somente `courseId` e parâmetros estritamente necessários.
3. O servidor deve consultar os dados associados ao curso e validar acesso antes de devolver os registros.
4. Não aceitar do frontend uma matriz arbitrária de dados de alunos como fonte de exportação.
5. Não enviar a planilha a storage público nem gerar URL pública permanente.
6. O download deve ocorrer em resposta autorizada e com headers apropriados (`Content-Type` de XLSX e `Content-Disposition` seguro), ou por URL temporária protegida se houver justificativa arquitetural.
7. Registrar evento de exportação com ator, curso, quantidade exportada, horário e request ID; não duplicar os dados pessoais no log.
8. Proteger valores que possam ser interpretados como fórmulas por softwares de planilha. Células originadas de usuário devem ser escritas como texto, não como fórmula. Validar a implementação com strings iniciadas por `=`, `+`, `-`, `@`, tab ou newline.
9. Não registrar o conteúdo da planilha em console, logs de função ou telemetria.
10. Definir dependência e versão da biblioteca XLSX somente após verificar compatibilidade com o runtime escolhido; fixar versão e avaliar cadeia de suprimentos.

A geração pode ser realizada no servidor ou no navegador após uma resposta server-side autorizada. A escolha deve considerar volume, limite de memória, proteção de dados e dependência. Se o frontend gerar o arquivo, ainda assim a entrega dos dados deve vir de endpoint que valida a autorização e limita o escopo ao curso solicitado.

## 9.5. Critérios de aceite da exportação

- Administrador consegue exportar curso autorizado.
- Usuário comum e visitante recebem `403`/`401` e não obtêm dados por chamada direta.
- O arquivo abre em Excel/LibreOffice sem corrupção.
- Quantidade de linhas corresponde à quantidade de inscrições incluídas na exportação.
- Cada linha representa exatamente um inscrito.
- Todos os dados de um mesmo inscrito permanecem na mesma linha.
- Não há campos secretos ou hashes.
- Matrícula/telefone preservam zeros e caracteres.
- Filtros e cabeçalho congelado funcionam.
- Conteúdo com caracteres especiais e strings iniciadas por sinais de fórmula não executa fórmula.
- Exportação vazia e exportação de volume maior são tratadas corretamente.

---

# 10. Segurança da aplicação

## 10.1. Modelo de confiança

A regra central do APPE deve ser: **nunca confiar em dados, permissões ou decisões de negócio recebidos do frontend**.

Toda validação que afete identidade, autorização, capacidade de curso, criação/remoção de inscrições, estado administrativo, alteração de perfil ou exclusão de conta deve ser repetida no backend e, quando possível, reforçada por constraints/transações no banco.

O frontend pode fazer validação de experiência do usuário, mas os controles de segurança precisam continuar eficazes se alguém ignorar o HTML e chamar a Edge Function com `curl`, Postman ou script próprio.

## 10.2. Controle de acesso e Broken Access Control

Riscos:

- visitante acessar diretamente `admin.html`;
- usuário comum chamar `admin_list_courses` ou `admin_delete_course` diretamente;
- usuário manipular `isAdmin` no `localStorage`;
- usuário inserir `role: admin` no cadastro;
- endpoint aceitar `userId` arbitrário para excluir ou consultar conta.

Controles obrigatórios:

- checar sessão e papel em cada operação administrativa;
- derivar identidade pela sessão validada;
- negar por padrão quando papel estiver ausente ou inválido;
- manter RBAC no banco/backend;
- exigir autorização reforçada para gestão de papéis e exclusão definitiva;
- registrar ações privilegiadas;
- testar acesso direto às rotas e endpoints.

## 10.3. IDOR/BOLA e isolamento de dados

Nunca usar um ID enviado pelo cliente como prova de propriedade.

Para dados do próprio aluno:

- obter `user_id` pela sessão validada;
- selecionar/atualizar somente registros pertencentes a esse usuário;
- não aceitar `user_id` no payload para determinar quem será alterado;
- validar ownership no endpoint e, quando aplicável, em políticas RLS.

Para operações administrativas sobre terceiros:

- validar papel administrativo antes de consultar o recurso;
- verificar relação entre ID solicitado e recurso real;
- não revelar dados de outros usuários a aluno comum;
- usar UUIDs, reconhecendo que UUID dificulta enumeração, mas não substitui autorização.

### 10.3.1. Particularidade do APPE: sessão própria e RLS

A autenticação própria atual do portal usa `portal_sessions` e não deve ser confundida com uma sessão Supabase Auth convencional. Portanto, exemplos com `auth.uid()` só são aplicáveis se a operação realmente estiver autenticada com JWT de um usuário Supabase associado ao `portal_users.id`.

Nas rotas atuais que utilizam `service_role`, `auth.uid()` não representa automaticamente o usuário do token próprio do APPE. O backend precisa resolver o token `x-portal-session`/Bearer customizado contra `portal_sessions`, obter o `user_id` e então aplicar as regras de negócio.

Não escrever policy RLS baseada em `auth.uid()` e presumir que ela protegerá operações realizadas com `service_role`. A chave de serviço tem privilégio `BYPASSRLS`; portanto, autorização explícita na Edge Function é essencial. Manter RLS habilitado nas tabelas expostas e revogar acesso direto de `anon`/`authenticated` quando a arquitetura de acesso for exclusivamente por Edge Functions.

## 10.4. Segredos e chaves

- `SUPABASE_SERVICE_ROLE_KEY` nunca aparece no browser, HTML, JS, `appe.config.js`, documentação pública ou logs.
- `BREVO_API_KEY` permanece em secret manager/ambiente de Edge Function.
- A chave `anon` pode ser pública, mas isso não substitui RLS e autorização de endpoints.
- Não adicionar segredo em commit.
- Usar GitHub Secret Scanning/Push Protection e scanner de segredo no CI quando disponível.
- Se uma chave privada for exposta, considerar comprometida, revogar e rotacionar; apagar o texto do arquivo atual não elimina exposição do histórico.

## 10.5. XSS e renderização segura

**[DÉBITO TÉCNICO CONFIRMADO POR INSPEÇÃO]** Existem páginas que constroem HTML com template strings e `innerHTML`, interpolando nome de aluno, e-mail, telefone, matrícula, título e descrição de curso. Isso cria superfície de DOM XSS caso conteúdo malicioso seja armazenado e depois exibido.

Diretrizes:

- preferir `document.createElement`, `textContent` e propriedades DOM seguras;
- não inserir dados controlados por usuário em `innerHTML`;
- não interpolar dados em atributos `onclick` ou código JavaScript inline;
- registrar eventos via `addEventListener` e capturar IDs de forma segura;
- quando HTML rico for requisito real, sanitizar com biblioteca mantida, como DOMPurify, com política restritiva;
- aplicar encoding contextual correto para HTML, atributo, URL e JavaScript;
- validar URLs antes de transformá-las em links;
- não considerar validação de entrada como substituta da codificação na saída.

Priorizar `admin.html` e páginas que exibem dados de usuários, pois concentram campos pessoais. O helper `escapeHtml` existente em e-mails não protege automaticamente as renderizações do DOM.

## 10.6. Sessões e armazenamento no navegador

O token atual é armazenado em `localStorage`, acessível a JavaScript. Isso aumenta o impacto de qualquer XSS.

**[RECOMENDAÇÃO DE ARQUITETURA]** Avaliar migração para sessão com cookie `HttpOnly`, `Secure` e `SameSite`, emitido por backend de mesma origem/BFF na Vercel, para impedir leitura do token por JavaScript. Como o frontend chama atualmente Supabase diretamente em outro domínio, não assumir que uma Edge Function no domínio `supabase.co` possa definir cookie para `appe.app.br`; desenhar explicitamente a fronteira de domínio e o proxy necessário.

Se a migração para cookie não for viável na primeira fase:

- documentar o risco residual do token acessível por JS;
- manter expiração curta e revogação server-side;
- considerar rotação de sessão;
- invalidar sessão no logout e em operações críticas;
- não armazenar papel como fonte de autorização;
- corrigir XSS e fortalecer CSP antes de ampliar funcionalidades administrativas;
- nunca guardar senha ou token de recuperação no `localStorage`;
- reduzir exposição do token em URLs, logs e erros.

Não afirmar que `sessionStorage` resolve XSS; ele também é acessível por JavaScript. Apenas altera persistência entre abas/sessões.

## 10.7. Tokens de recuperação e magic link

- Gerar tokens com API criptograficamente segura (`crypto.getRandomValues`/`crypto.randomUUID` combinado conforme desenho aprovado), não `Math.random()`.
- Nunca armazenar token em texto puro no banco.
- Persistir hash, finalidade, expiração, usuário, `used_at` e timestamps.
- Comparar em backend.
- Fazer consumo de uso único de forma atômica.
- Limitar solicitações e tentativas.
- Não incluir token em logs, analytics ou mensagens de erro.
- Limpar URL após capturar token.
- Invalidar tokens antigos quando uma nova solicitação for criada, conforme a regra de negócio.

## 10.8. Rate limiting e proteção contra força bruta

Criar controles server-side para:

- login por matrícula;
- solicitação de magic link;
- solicitação de recuperação de senha;
- validação de token;
- cadastro repetitivo;
- busca de usuários no painel administrativo.

Usar janelas temporais, limite por identificador normalizado e sinais de origem, com cuidado para não armazenar IP/dados adicionais sem finalidade e prazo definidos. Em excesso de tentativas, aplicar atraso progressivo, bloqueio temporário ou desafio adaptativo. Evitar bloqueio permanente que permita negação de serviço contra uma conta.

Não depender de rate limit implementado apenas no browser.

## 10.9. CORS, headers e CSP

**[DÉBITO TÉCNICO]** `cors.ts` autoriza `*`. Em produção, preferir lista exata de origens autorizadas (`appe.app.br` e subdomínios estritamente necessários), com configuração separada para desenvolvimento. Não fazer comparação por substring.

Manter os headers atuais da Vercel (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS) e avaliar CSP.

A CSP precisa considerar a implementação existente: scripts inline, estilos inline, imagens `data:`, fontes Google e biblioteca `supabase-js` via CDN. Não aplicar uma política que quebre a aplicação sem antes mapear dependências e realizar rollout em `Report-Only`. Preferir retirar scripts inline e fixar dependências externas conforme política de segurança.

CSP é defesa em profundidade; não substitui correção de DOM XSS.

## 10.10. Banco de dados, RLS e funções privilegiadas

- Habilitar RLS em todas as tabelas de schemas expostos.
- Revogar privilégios de `anon`/`authenticated` quando o acesso deve ocorrer exclusivamente por Edge Function.
- Nunca conceder leitura ampla apenas para fazer uma tela funcionar.
- Políticas de UPDATE devem restringir tanto `USING` quanto `WITH CHECK` quando o usuário puder alterar linhas próprias.
- Views devem ser avaliadas para bypass de RLS; usar `security_invoker` quando aplicável e compatível com a versão de PostgreSQL.
- Revisar todas as funções `SECURITY DEFINER`, schema, `search_path`, ACL e validação de identidade.
- Conceder `EXECUTE` somente a roles necessárias.
- Não usar `SECURITY DEFINER` como atalho para resolver erro de permissão sem analisar a causa.
- Rodar Database Advisors/Linter e revisar warnings de segurança após mudanças de schema.

## 10.11. Exclusão, privacidade e LGPD

O portal trata nome, e-mail, telefone, matrícula, sessões e histórico de inscrição. Toda nova coleta precisa ter finalidade e necessidade justificadas.

- Exibir política de privacidade e informações pertinentes ao tratamento de dados.
- Definir base legal, finalidade, retenção, canal de contato e procedimento de atendimento com a instituição responsável.
- Não presumir que um checkbox genérico de consentimento resolva todos os requisitos legais.
- Restringir acesso a dados de alunos aos administradores com finalidade operacional.
- Minimizar dados exportados e logs.
- Estabelecer retenção para tokens, sessões expiradas, notificações e registros de auditoria.
- Garantir que exclusão/anonimização siga política definida, incluindo backups e integrações quando aplicável.
- Não afirmar conformidade LGPD apenas porque existe uma página de privacidade; é necessária validação institucional/jurídica.

---

# 11. Auditoria, notificações e consistência operacional

## 11.1. Trilha de auditoria

**[REQUISITO TÉCNICO]** Registrar operações sensíveis em estrutura própria, por exemplo `portal_audit_logs`.

Campos recomendados:

- `id` UUID;
- `actor_user_id` (administrador que executou);
- `actor_role` no momento da ação;
- `action` (`course_created`, `course_updated`, `capacity_reduced`, `enrollment_revoked`, `account_deleted`, `export_generated`, etc.);
- `entity_type` e `entity_id`;
- `occurred_at`;
- `request_id`/correlation ID;
- `reason`/justificativa;
- `before_data` e `after_data` com allowlist de campos não secretos;
- resultado e código de falha, se necessário.

Não registrar senha, hash de senha, token de sessão, token de recuperação, chave API ou arquivo exportado. Evitar guardar cópias completas de dados pessoais nos snapshots da auditoria. A tabela deve ser append-only para perfis operacionais; alterações/correções de auditoria devem ser restritas e rastreadas.

Ações mínimas a auditar:

- concessão/revogação de papel administrativo;
- criação, edição, arquivamento ou exclusão de curso;
- redução de capacidade e revogação em massa;
- inclusão/remoção manual de inscrito;
- exclusão/anonimização de conta;
- exportação de planilha;
- alterações relevantes de ementa/data/horário.

## 11.2. Outbox de notificações

Recomendação: utilizar `portal_notification_outbox` ou estrutura equivalente para e-mails que dependem de operação de banco.

Campos conceituais:

- destinatário/identidade de referência;
- tipo do evento;
- payload mínimo necessário;
- chave idempotente;
- status (`pending`, `processing`, `sent`, `retry`, `failed`);
- tentativas;
- `next_attempt_at`;
- resultado do provedor/message ID;
- timestamps.

O payload deve conter somente dados necessários para a mensagem. Dados pessoais não devem ser expostos em logs de processamento.

## 11.3. Mensagens e tratamento de erros

- Mensagens públicas não devem revelar se uma conta existe, se um token está associado a determinado e-mail ou se um usuário tem privilégios.
- Erros técnicos completos devem ser registrados no servidor com correlation ID, sem segredos/PII desnecessária.
- O usuário recebe mensagem orientada à ação, não stack trace ou SQL error.
- Diferenciar falha de persistência de falha de notificação.
- Nunca apresentar mensagem de sucesso antes da confirmação do banco.
- Estados de carregamento devem finalizar corretamente mesmo em erro (`finally`/equivalente).

---

# 12. Requisitos não funcionais

## 12.1. Integridade e disponibilidade

- Operações de inscrição e redução de vagas devem ser transacionais.
- Operações repetidas devem ter comportamento idempotente quando apropriado.
- Falha de e-mail não deve corromper estado de inscrição.
- Falha de backend deve produzir estado explícito na interface.
- Não usar dados locais obsoletos como verdade para capacidade.

## 12.2. Desempenho e escalabilidade

- Paginar listas administrativas de usuários e inscritos.
- Limitar tamanho de página e filtros.
- Evitar carregar todas as contas do banco para pesquisa no browser.
- Usar índices compatíveis com consultas frequentes por matrícula, e-mail normalizado, curso, status e data.
- Evitar N+1 queries ao compor painel de cursos/inscritos.
- Contagens de vagas devem ser obtidas com consultas eficientes e consistentes.
- Exportações grandes devem ter estratégia de memória e timeout compatível com Edge Functions.
- Definir metas de desempenho mensuráveis somente após medir o ambiente real; não inventar SLA sem baseline.

## 12.3. Acessibilidade e experiência de uso

- Todos os campos devem ter label associado.
- Erros devem ser anunciados por tecnologia assistiva.
- Estados de processamento devem usar `aria-live` quando adequado.
- Botões devem ter texto descritivo e estados disabled coerentes.
- Modais de confirmação devem controlar foco, permitir navegação por teclado e retornar foco ao elemento chamador.
- Animações devem respeitar `prefers-reduced-motion`.
- Status de vagas não deve depender apenas de cor.
- Layout deve funcionar em viewport mobile e desktop.

## 12.4. Consistência visual

Manter a identidade visual atual (paleta institucional, tipografia, padrões de cards, botões, espaçamento e estados) salvo orientação visual posterior. Novas telas não devem parecer um produto separado. Reutilizar estilos e componentes existentes quando tecnicamente adequado; evitar criar estilos duplicados e CSS conflitante.

---

# 13. Contratos de API a acrescentar ou evoluir

Os nomes abaixo são propostas semânticas. A definição técnica de cada funcionalidade deve estabelecer se a operação será implementada como `action` de `portal-auth`, endpoint próprio ou função especializada. Não criar endpoints duplicados com responsabilidades iguais.

| Operação | Autorização | Responsabilidade |
|---|---|---|
| `request_magic_link` | Pública com rate limit | Solicitar link de autenticação por e-mail; resposta genérica |
| `consume_magic_link` | Token de uso único | Validar link e criar sessão |
| `auth_google_callback`/equivalente | Credencial OAuth validada | Vincular identidade Google a conta existente e criar sessão |
| `admin_search_users` | `admin` | Buscar contas com paginação e dados mínimos |
| `admin_add_enrollment` | `admin` | Inscrever usuário existente em curso, usando rotina transacional comum |
| `admin_remove_enrollment` | `admin` | Cancelar inscrição com motivo/auditoria |
| `admin_update_course` | `admin` | Atualizar dados do curso e ementa |
| `admin_archive_course` | `admin` | Arquivar curso preservando histórico |
| `admin_reduce_capacity`/equivalente | `admin` + confirmação | Aplicar regra de redução e revogação em massa |
| `admin_delete_user`/equivalente | `admin` com controle reforçado | Excluir/anonimizar conta mediante procedimento institucional |
| `admin_export_course_enrollments` | `admin` | Gerar exportação Excel autorizada |

Todos os contratos devem documentar:

- método HTTP;
- schema de entrada;
- campos obrigatórios/opcionais;
- normalização;
- validações;
- autenticação exigida;
- autorização exigida;
- regras transacionais;
- códigos HTTP;
- schema de resposta;
- erros de negócio;
- efeito colateral e notificações;
- idempotência;
- auditoria;
- testes associados.

Não retornar `password_hash`, tokens em hash, `service_role`, segredo de provedor ou campos internos que não sejam necessários.

---

# 14. Estratégia de migração de dados e compatibilidade

Alterações propostas não devem ser executadas diretamente em produção sem plano de migração, backup/recuperação e verificação.

Sequência recomendada por feature:

1. Inspecionar migrations atuais e schema efetivo do ambiente alvo.
2. Confirmar divergências entre banco de produção e histórico versionado.
3. Planejar mudanças aditivas e compatíveis sempre que possível.
4. Criar migration versionada pelo fluxo padrão do projeto/Supabase CLI; não inventar nome ou sequência fora do padrão da ferramenta.
5. Adicionar colunas/tabelas/índices primeiro, preencher dados e validar.
6. Atualizar Edge Functions para ler formato antigo e novo durante a transição, quando necessário.
7. Atualizar frontend e contratos.
8. Executar testes de regressão.
9. Aplicar constraints finais depois de limpar/validar dados existentes.
10. Remover campos/fluxos antigos somente em etapa posterior e documentada.
11. Validar migration list, advisors e consultas de integridade.

Migrações relevantes a planejar em features futuras:

- papéis administrativos persistidos e mecanismo seguro de bootstrap;
- ementas e slugs/aliases;
- sessões múltiplas de curso;
- estado de inscrição e unicidade de inscrições ativas;
- outbox de e-mails;
- trilha de auditoria;
- tokens de magic link com finalidade própria;
- rate limiting/tentativas de autenticação;
- normalização de `course_id` para UUID e FK, se aprovada.

Não criar todas as tabelas de uma vez sem histórias e critérios de aceite correspondentes. O design deve incluir estratégia de rollback e impacto sobre dados históricos.

---

# 15. Estratégia de testes e validação

Não declarar tarefa concluída por análise estática, aparência de sucesso ou afirmação do implementador. A conclusão exige execução dos testes pertinentes e resultado verificável.

## 15.1. Testes unitários

Criar testes para:

- normalização de e-mail e matrícula;
- validação de campos e formatos;
- política de senha;
- verificação de hash em versões diferentes;
- geração/validação de slug;
- resolução de alias de slug;
- classificação de mês no fuso `America/Recife`;
- transformação de curso do banco para DTO;
- cálculo de vagas restantes;
- estados e transições de inscrição;
- escape/renderização de dados;
- geração de nome de arquivo e nome de worksheet;
- sanitização de células de Excel.

## 15.2. Testes de integração de backend/banco

Cobrir pelo menos:

- cadastro válido;
- cadastro com e-mail duplicado;
- cadastro com matrícula duplicada;
- tentativa de mass assignment de papel;
- login válido e inválido;
- token expirado, inexistente e já utilizado;
- magic link de uso único;
- OAuth com e-mail verificado, não verificado, inexistente e já vinculado;
- consulta de sessão expirada/revogada;
- atualização de perfil com conflito;
- inscrição válida;
- inscrição duplicada;
- curso encerrado;
- limite atingido;
- duas inscrições simultâneas tentando ocupar a última vaga;
- adição manual de usuário por admin;
- remoção administrativa e liberação de vaga;
- redução de capacidade com revogação em massa;
- falha/retry de notificação;
- arquivamento de curso;
- exclusão/anonimização de usuário e efeitos de cascata;
- autorização admin/super_admin;
- exportação de curso e bloqueio para usuário comum.

## 15.3. Testes de segurança

Executar cenários adversariais explícitos:

1. Abrir `admin.html` sem login.
2. Chamar endpoint administrativo sem token.
3. Chamar endpoint administrativo com sessão de aluno.
4. Alterar `isAdmin`/`role` no `localStorage`.
5. Enviar `role: "admin"` no cadastro.
6. Substituir `userId`/`courseId` por ID de outro usuário/curso.
7. Tentar consultar inscrição de outro aluno.
8. Inserir nome/título/descrição contendo HTML ou payload XSS e verificar renderização.
9. Tentar executar ação em função SQL privilegiada com papel `anon`/`authenticated`.
10. Verificar que chave `service_role` e chaves de e-mail não estão no bundle/repositório.
11. Solicitar magic link/recuperação repetidamente.
12. Reutilizar token consumido ou expirado.
13. Tentar descobrir se e-mail existe comparando mensagem e tempo de resposta.
14. Enviar payload com capacidade zero, negativa, fracionária ou excessiva.
15. Disputar última vaga com múltiplas requisições concorrentes.
16. Tentar exportar dados com usuário comum e manipular `courseId`.
17. Inserir conteúdo começando com `=`, `+`, `-` e `@` e validar segurança da planilha.
18. Testar CORS com origem não autorizada.

Para cenários de ownership, autenticar usuário A e tentar consultar/alterar dados de B. Resultado deve ser negado sem vazamento de dados.

## 15.4. Testes end-to-end e navegador

Verificar visualmente e por automação os fluxos:

- visitante → catálogo → ementa;
- visitante → tentativa de inscrição → login → retorno ao curso;
- cadastro → processamento animado → dashboard;
- login por senha → dashboard;
- login Google;
- magic link;
- recuperação de senha;
- edição de perfil;
- aluno consulta inscrições;
- admin abre painel pelo header;
- admin cria/edita/arquiva curso;
- admin inclui/remove inscrito;
- admin reduz vagas e confirma impacto;
- admin exporta Excel;
- admin pesquisa e exclui/anonimiza conta.

Verificar estados loading, vazio, sucesso, erro, sessão expirada e ausência de permissão. Não validar somente o caminho feliz.

## 15.5. Evidência de conclusão

Para cada critério de aceite, registrar:

- teste correspondente;
- comando executado;
- resultado/exit code;
- evidência relevante (log sanitizado, screenshot ou relatório);
- commit/arquivos envolvidos;
- limitações ou testes não executados.

Não registrar tokens, senhas ou informações pessoais reais nas evidências.

## 15.6. Portões de qualidade para mudanças

Uma mudança só pode ser considerada concluída quando passar pelos controles aplicáveis ao seu impacto. A validação não pode consistir apenas em reler o código recém-escrito ou aceitar a afirmação de que a implementação está pronta. Sempre que possível, os testes devem ser definidos a partir dos critérios de aceite antes da implementação do comportamento, permitindo verificar que falham quando o comportamento ainda não existe e passam após a correção.

### Portão A — consistência funcional

- Cada critério de aceite possui pelo menos um teste ou procedimento de verificação identificado.
- Os testes cobrem fluxo principal, alternativas relevantes, erros e limites.
- Os estados e transições persistidos correspondem às regras de negócio aprovadas.
- Não há regressão nos fluxos existentes que compartilham o mesmo módulo, endpoint, tabela ou função.

### Portão B — consistência técnica

- A alteração respeita os contratos e padrões arquiteturais existentes ou documenta a razão da mudança.
- Migrações são repetíveis de forma controlada, não descartam dados inadvertidamente e possuem estratégia de rollback ou recuperação.
- Operações concorrentes críticas são validadas em nível de banco/transação, não apenas em testes de interface.
- Tipos, validações e tratamento de erros são coerentes entre frontend, Edge Functions e PostgreSQL.

### Portão C — segurança e privacidade

- Testes negativos confirmam que usuários sem permissão não conseguem executar a operação diretamente pela API.
- Ownership é verificado no servidor, inclusive quando IDs são substituídos manualmente.
- Nenhum segredo ou dado pessoal desnecessário aparece em logs, mensagens de erro, bundles públicos ou artefatos de teste.
- Operações de impacto coletivo têm prévia, confirmação, auditoria e comportamento transacional definido.

### Portão D — experiência real no navegador

- Validar o fluxo no navegador em ambiente de desenvolvimento ou homologação, quando disponível.
- Verificar loading, sucesso, erro, estado vazio, sessão expirada, ausência de permissão e navegação após a ação.
- Confirmar que a interface não apresenta sucesso antes da persistência confirmada.
- Quando o teste automatizado de navegador estiver disponível, associar a execução aos critérios correspondentes e guardar evidência sanitizada.

### Portão E — conclusão e comunicação

- Informar quais testes foram executados, quais passaram, quais falharam e quais não puderam ser executados.
- Informar os arquivos, funções, migrations e contratos afetados.
- Não marcar como concluído um critério que tenha apenas implementação parcial ou validação manual incompleta.
- Não implantar em produção, executar exclusões reais ou enviar notificações em massa sem autorização expressa e validação do ambiente.

Uma falha em um portão bloqueia a declaração de conclusão da parte afetada. O relatório deve identificar o bloqueio, seu impacto e a evidência que o demonstra; não deve ocultar uma falha substituindo-a por uma justificativa textual.

## 15.7. Registro de decisões técnicas e prevenção de regressões

Decisões que afetem arquitetura, segurança, modelo de dados, contratos de API ou compatibilidade devem manter histórico consultável. Registrar, no mínimo, a data, o contexto, a decisão adotada, alternativas relevantes, justificativa, componentes afetados, migração necessária, testes de proteção e eventual decisão anterior que tenha sido substituída. Não apagar o histórico de uma regra alterada: registrar que a regra anterior foi substituída e a partir de quando a nova regra é válida.

Problemas recorrentes só devem ser transformados em orientação técnica permanente quando houver evidência verificável, como falha reproduzível, teste de regressão, log sanitizado, incidente ou análise técnica confirmada. Registrar o sintoma, a causa comprovada, a correção e o teste que impede a recorrência. Não registrar suposições ou opiniões como fatos técnicos do projeto.

---

# 16. Rastreabilidade dos componentes e requisitos do sistema

Utilizar IDs estáveis para requisitos e critérios. Sugestão de domínios:

- `US-PUB-*`: visitante e catálogo;
- `US-AUTH-*`: login, cadastro, OAuth e recuperação;
- `US-USER-*`: perfil e dashboard;
- `US-COURSE-*`: curso e ementa;
- `US-ENROLL-*`: inscrição;
- `US-ADMIN-*`: administração;
- `US-EXPORT-*`: Excel;
- `NFR-SEC-*`: segurança;
- `NFR-DATA-*`: integridade e privacidade;
- `NFR-UX-*`: acessibilidade e experiência;
- `OPS-*`: operação, observabilidade e migrações.

Formato de cadeia de rastreabilidade:

`História → Requisito → Critério de aceite → Tarefa → Teste → Arquivo/função/migration → Evidência`.

Todo requisito funcional deve estar associado a pelo menos um componente identificável do sistema — interface, endpoint, tabela, função ou teste — para que sua implementação e validação sejam rastreáveis.

## 16.1. Cadeia de evidências e ausência de itens órfãos

A rastreabilidade deve permitir responder objetivamente:

- Qual comportamento de usuário justifica esta alteração?
- Qual critério define o resultado correto?
- Qual tarefa ou mudança técnica implementa esse critério?
- Qual teste demonstra que o critério foi atendido?
- Qual componente, migration ou contrato foi alterado?
- Qual evidência comprova o resultado?

Evitar requisitos sem implementação planejada, testes sem comportamento associado e código novo sem justificativa funcional ou técnica identificável. Testes exploratórios e controles internos podem existir sem uma história de usuário direta, mas sua finalidade deve ser documentada. Mudanças que afetem um requisito já existente devem apontar a regra anterior, explicar a alteração e atualizar os testes de regressão correspondentes.

---

# 17. Invariantes funcionais e técnicos do APPE

O projeto não deve ser considerado funcionalmente completo enquanto os seguintes invariantes não forem satisfeitos:

1. Visitantes conseguem consultar somente conteúdo público.
2. Alunos autenticados conseguem consultar e modificar somente os próprios dados, salvo exceções administrativas explícitas.
3. Ações administrativas são verificadas no backend em toda requisição.
4. Papéis administrativos não podem ser atribuídos por payload público ou manipulação de armazenamento local.
5. Cadastro impede identidade duplicada por e-mail normalizado ou matrícula.
6. Login não cria contas implicitamente.
7. Magic link e recuperação de senha têm finalidades separadas, token de uso único e rate limiting.
8. Mensagens públicas de autenticação/recuperação não permitem enumeração de contas.
9. Cursos e ementas possuem identidade estável; mudança de título não quebra links nem inscrições.
10. Limite e ocupação de vagas refletem dados do banco.
11. Inscrição é transacional e segura contra concorrência.
12. Inclusão/remoção administrativa utiliza as mesmas regras de integridade da inscrição normal.
13. Redução de capacidade apresenta impacto, exige confirmação e mantém notificações/auditoria consistentes.
14. Exclusão/arquivamento preserva a integridade e segue política definida de histórico e privacidade.
15. Exportação Excel é restrita a administradores e não expõe credenciais ou tokens.
16. Dados de usuários são renderizados sem DOM XSS.
17. Chaves secretas permanecem exclusivamente no ambiente server-side.
18. RLS e permissões de funções SQL foram auditadas no banco efetivo.
19. Erros de backend e e-mail são distinguidos; UI não declara sucesso falso.
20. Todos os critérios relevantes possuem testes executados e evidência rastreável.
21. Critérios de aceite são observáveis e não dependem de interpretações vagas como “rápido” ou “intuitivo”.
22. Mudanças de alto impacto possuem análise de dependências, plano de migração/recuperação e validação dos efeitos sobre dados existentes.
23. Cada mudança relevante possui testes e evidências proporcionais ao risco, sem autodeclaração de conclusão.
24. Decisões técnicas substituídas mantêm histórico suficiente para evitar reintroduzir comportamentos antigos inadvertidamente.
25. Nenhuma lacuna de negócio com impacto em dados, permissões, vagas ou notificações é preenchida silenciosamente por conveniência técnica.

---

# 18. Decisões de negócio e parâmetros operacionais em aberto

As decisões abaixo representam regras de negócio ainda não definidas. Precisam ser resolvidas antes da implementação dos comportamentos correspondentes; não preencher lacunas por conveniência técnica.

| ID | Decisão | Proposta técnica inicial | Bloqueia |
|---|---|---|---|
| `DEC-001` | Reduzir limite de vagas: qualquer redução revoga todos os inscritos ou somente quando o novo limite fica abaixo da quantidade ocupada? | A redação recebida solicita revogação de todos em qualquer redução; manter como regra proposta, mas exigir confirmação expressa devido ao impacto coletivo. | Redução de capacidade |
| `DEC-002` | Exclusão de curso é física ou lógica? | Arquivar por padrão, preservando inscrições e auditoria; exclusão física excepcional. | Implementação de excluir curso |
| `DEC-003` | Haverá `super_admin` para conceder/revogar papéis? | Sim; administradores têm gestão operacional completa, super-admin governa privilégios. | Gestão de papéis |
| `DEC-004` | Como será feita a comprovação de identidade quando o usuário perdeu o e-mail? | Procedimento institucional fora do portal, com registro de responsável e motivo. | Exclusão/liberação de conta |
| `DEC-005` | Magic link deve autenticar sem alterar senha? | Sim; tratar como fluxo de login separado da redefinição. | Magic link |
| `DEC-006` | Login Google deve permitir somente contas já cadastradas no portal ou poderá iniciar cadastro? | Por segurança, somente vincular conta existente com e-mail Google verificado; cadastro inicial permanece separado. | OAuth |
| `DEC-007` | E-mails de alteração de data, horário, local e instrutor serão automáticos? | Notificar inscritos quando a alteração afetar participação; permitir política por tipo de alteração. | Edição de curso |
| `DEC-008` | A remoção manual de aluno deve enviar e-mail automático? | Sim, com mensagem neutra e motivo quando apropriado. | Remoção de inscrito |
| `DEC-009` | Curso terá múltiplos encontros/sessões e carga horária variável? | Recomenda-se modelar sessões; não presumir que todos os cursos terão uma única data ou 16h. | Modelagem de calendário |
| `DEC-010` | Quais campos exatos compõem a ementa obrigatória? | Usar o modelo estruturado da seção 5.3, com campos opcionais conforme preenchimento pedagógico. | Ementas |
| `DEC-011` | Quais dados pessoais devem constar na exportação? | Nome, e-mail, telefone, matrícula e metadados de inscrição/curso; confirmar necessidade institucional. | Excel |
| `DEC-012` | Como deve ser armazenada a sessão no navegador? | Preferir cookie HttpOnly via BFF de mesma origem; se mantiver token acessível a JS, registrar risco e mitigações. | Redesenho de sessão |
| `DEC-013` | Matrícula será validada com base oficial da SEAP ou somente por formato e unicidade? | Não afirmar validação institucional sem integração/fonte oficial. | Cadastro |
| `DEC-014` | Qual o prazo de retenção para inscrições canceladas, auditoria, logs e notificações? | Definir com a instituição e política LGPD; preservar o mínimo necessário. | Exclusão e histórico |
| `DEC-015` | Cursos sem limite de vagas são permitidos? | Preferir limite obrigatório se todos os cursos tiverem controle de capacidade; caso contrário, definir explicitamente sem limite. | Cadastro de curso |

---

# 19. Fontes técnicas e componentes de referência

## 19.1. Código-fonte do APPE

A arquitetura e os comportamentos identificados no código podem ser conferidos prioritariamente nos arquivos do branch `main`, especialmente:

- [README.md](https://github.com/HenrySaless/APPE/blob/main/README.md)
- [index.html](https://github.com/HenrySaless/APPE/blob/main/index.html)
- [login.html](https://github.com/HenrySaless/APPE/blob/main/login.html)
- [admin.html](https://github.com/HenrySaless/APPE/blob/main/admin.html)
- [dashboard.html](https://github.com/HenrySaless/APPE/blob/main/dashboard.html)
- [profile.html](https://github.com/HenrySaless/APPE/blob/main/profile.html)
- [lib/portal-auth.js](https://github.com/HenrySaless/APPE/blob/main/lib/portal-auth.js)
- [lib/portal-session.js](https://github.com/HenrySaless/APPE/blob/main/lib/portal-session.js)
- [lib/password-recovery.js](https://github.com/HenrySaless/APPE/blob/main/lib/password-recovery.js)
- [portal-auth Edge Function](https://github.com/HenrySaless/APPE/blob/main/supabase/functions/portal-auth/index.ts)
- [portal-enroll Edge Function](https://github.com/HenrySaless/APPE/blob/main/supabase/functions/portal-enroll/index.ts)
- [shared database client](https://github.com/HenrySaless/APPE/blob/main/supabase/functions/_shared/db.ts)
- [shared email helper](https://github.com/HenrySaless/APPE/blob/main/supabase/functions/_shared/email.ts)
- [Google Calendar helper](https://github.com/HenrySaless/APPE/blob/main/supabase/functions/_shared/google-calendar.ts)
- [migrations](https://github.com/HenrySaless/APPE/tree/main/supabase/migrations)
- [Vercel configuration](https://github.com/HenrySaless/APPE/blob/main/vercel.json)

A árvore e os arquivos foram inspecionados no repositório. O banco de produção, configurações de provedores, ACLs efetivas, registros reais e variáveis secretas não foram auditados por este documento; verificar no ambiente autorizado antes de concluir qualquer conclusão sobre produção.

## 19.2. Referências de segurança

- OWASP — [Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html): mensagens consistentes para contas existentes/inexistentes, resposta temporal uniforme, tokens aleatórios, armazenados com segurança, de uso único e com expiração.
- OWASP — [Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html): evitar mensagens que permitam enumeração de contas em autenticação, recuperação e cadastro.
- OWASP — [Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): codificação contextual de saída, uso seguro de APIs DOM e sanitização quando HTML rico for realmente necessário.
- Supabase — [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): RLS, privilégios de papéis e comportamento de chaves privilegiadas que podem contornar RLS.

Consultar documentação atual do Supabase antes de qualquer implementação que altere Auth, Edge Functions, RLS, grants, policies, funções SQL ou migrações. As práticas e configurações específicas de plataforma podem mudar.

---
