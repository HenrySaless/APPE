<!-- onp-spec:documentation-contract=v1 -->

# TDD: Evolução das ondas 2–5 do Portal APPE

> feature: diagnostic-wave-2-5
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [Pesquisa](research.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## 1. Identificação e responsáveis

Autor/revisor técnico: Codex; solicitante e aprovador de produto: Henrique (usuário APPE); data: 2026-12-04; versão: 1; estado: implementado localmente, aguardando rollout. Escopo auth/admin/course/enrollment/export.

## 2. Contexto e sistema atual

Frontend multipágina HTML/ES modules sem build; Supabase Edge Functions Deno; PostgreSQL; sessão própria guardada pelo cliente; auditoria e RBAC server-side. `portal-auth` concentra dispatch administrativo, `portal-enroll` processa inscrições, funções compartilhadas contêm calendário/e-mail. Restrições detalhadas nos PRDs/ADRs anteriores vinculados no ADR.

## 3. Problema e motivação

O diagnóstico aponta lacunas de login sem senha e OAuth vinculado, modelagem de encontros/ementas, capacidade, histórico de inscrição, e-mail resiliente, arquivo XLSX e agenda. Sem as mudanças, múltiplas transições continuam frágeis ou não representadas. Objetivo é atender decisões explícitas mantendo os contratos Onda 0/1.

## 4. Escopo e não objetivos

Implementar AC-024–033 e requisitos do PRD: tokens separados, OAuth restrito; migration compatível; sessões e slugs; estado histórico; RPCs administrativas; outbox; edição/arquivamento; XLSX; calendário UTC. Anonimização, hardening e base de calendário já são cobertos por features correlatas. Fora de escopo: deploy, execução remota de migration, integração SEAP, provisionamento de credenciais OAuth/Brevo e redesenho do frontend.

## 5. Solução e arquitetura

```mermaid
flowchart LR
  UI[HTML / módulos ES] --> Auth[portal-auth]
  UI --> Courses[portal-courses]
  UI --> Export[portal-export]
  Auth --> RPC[(Postgres RPCs)]
  Enroll[portal-enroll] --> RPC
  RPC --> Outbox[(notification outbox)]
  Auth --> Wake[portal-notifications]
  Cron[pg_cron + pg_net] --> Wake
  Wake --> Brevo[Brevo]
```

`portal-auth` mantém o contrato de ação e sessão APPE. Magic link usa purpose `login`, expiração curta e consumo atômico; reset usa `password_reset`. Callback OAuth valida access token via Supabase Auth, provedor Google, e-mail verificado e correspondência exata com conta ativa antes de emitir sessão própria. `portal-courses` retorna apenas cursos publicados/não arquivados e sessões ordenadas; slugs antigos resolvem via tabela de aliases. `portal-enroll` chama RPC protegida e acorda worker após commit. RPCs administrativas fazem mutação, auditoria e outbox na mesma transação. Worker exige service role, reivindica lote com `SKIP LOCKED`, envia Brevo e persiste retry/terminal. Export valida sessão admin e gera XLSX em memória.

Dados novos: campos de ementa, publicação/arquivamento e slug em `portal_courses`; `portal_course_sessions`; aliases históricos; `status`, origem e razão em `course_enrollments`; `portal_notification_outbox`; `purpose` em token de reset/login. Único ativo é parcial por usuário/curso. IDs e inscrições anteriores são preservados.

Contratos principais: admin create/update recebe sessões com `startsAt`, `endsAt`, localização opcional e ordem; datas ISO com offset. Export aceita inclusão explícita de cancelados; padrão somente ativos. Worker é interno e não aceita JWT de aluno. Links do calendário recebem timestamps estruturados e geram datas UTC.

## 6. Riscos e mitigação

| Risco | Evidência / hipótese | Probabilidade | Impacto | Mitigação | Responsável |
|---|---|---|---|---|---|
| Migration incompatível com dados reais | Só leitura remota anterior, sem clone local | Média | Alto | staging/backup, validar constraints e contagens antes de produção | Operação APPE |
| E-mail fica pendente sem cron | Vault/pg_cron/pg_net variam por projeto | Média | Médio | wake no request e cron opcional; alarmar estados retry/failed | Operação APPE |
| OAuth não configurado | Credenciais externas não fornecidas | Média | Médio | setup Supabase Auth antes de habilitar botão em produção | Operação APPE |
| Export expõe PII | XLSX contém contato/matrícula | Baixa com RBAC | Alto | admin obrigatório, auditoria sem conteúdo, transporte HTTPS | Engenharia APPE |
| Exportação grande consome memória | XLSX construído em memória | Desconhecida | Médio | medir volume e impor limite/paginação se necessário | Engenharia APPE |

## 7. Plano de implementação

T-025 tokens login/OAuth e frontend; T-026 migração e experiência de cursos/sessões; T-027 estados de inscrições/outbox; T-028 operações administrativas/export. Foram executadas localmente nesta sequência lógica; tarefas dependem do schema comum e não devem ser divididas em migrações conflitantes. Configuração operacional e deploy são posteriores.

## 8. Segurança e privacidade

Não expor service role no cliente; actions admin sempre usam sessão válida + RBAC. RPCs SECURITY DEFINER têm search_path fixo e execução revogada de public/anon/authenticated, liberada a service_role. Magic tokens são hash, purpose-bound, single-use e rate-limited. OAuth não auto-provisiona conta. Logs não devem conter token/credenciais. Export tem PII e deve ser minimizada, autenticada e auditada. Fórmulas e controles são neutralizados. Anonimização guarda contagens e histórico sem e-mail/matrícula conforme DEC-004/014.

## 9. Estratégia de testes

`node --test` para critérios `@spec:AC-024` a `AC-033`, política de senha, anonimização e calendário; testes incluem prefixos de fórmula e estrutura do link. `npx --yes deno check --node-modules-dir=auto` verifica Edge Functions e imports. Testes Node não substituem SQL real: requer Supabase local/staging para corrida de última vaga, RLS/RPC grants, transações/auditoria/outbox, dados de migration, export XLSX lido por Excel e envio/retry. Verificar navegação e ações admin em navegador antes do rollout. Manter testes existentes da Onda 0/1.

## 10. Operação e observabilidade

Edge Functions registram request ID e erro sem PII; outbox conta `pending/retry/failed/sent`, tentativas e idade do item. Alertar quando eventos falham após 5 tentativas ou pendências envelhecem além do SLA institucional (a definir com dados). Confirmar `BREVO_API_KEY`, URL/chave de Supabase, Google provider e, para cron, Vault `appe_project_url`/`appe_service_role_key`, pg_cron e pg_net. Worker batch 25, agenda a cada 5 minutos se condições existirem; retry exponencial limitado a 24h.

## 11. Reversão e recuperação

Migration é aditiva exceto alteração deliberada do índice de unicidade ativa; não apagar histórico. Antes de produção, backup e rehearsal. Em erro funcional, desabilitar novas rotas/worker e restaurar código; preservar outbox. DDL destrutivo requer migration corretiva, não rollback cego. Reprocessar `retry` de forma idempotente; eventos em `failed` exigem triagem. Gatilho: qualquer perda de inscrição ou duplicidade ativa; rollback do rollout e reconciliação com snapshot.

## 12. Métricas de sucesso

Critérios funcionais AC-024–033 aprovados e zero regressão nos testes da Onda 0/1. Após implantação medir concorrência recusada por capacidade, idade da outbox, falhas de entrega/tentativa, erros por action e duração/pico de memória de export. Linha de base e metas numéricas não existem; definir após 30 dias de observação com denominadores e ambiente registrados.

## 13. Glossário e domínios

Ativo: inscrição que ocupa vaga. Alias: slug anterior apontando ao UUID canônico. Outbox: evento persistido transacionalmente antes de integração externa. Magic link: token de autenticação distinto de reset de senha. Domínios: auth, admin, course, enrollment, export.

## 14. Alternativas e decisões

Escolhidos: outbox versus envio síncrono; arquivamento lógico versus exclusão física; múltiplas sessões e capacidade positiva; e-mail por preview/ação conforme DEC; magic link purpose separado; OAuth sem auto-criação. Trade-offs e aprovações constam no [ADR](adr.md). Nenhuma decisão de produto está aberta.

## 15. Dependências e compatibilidade

Deno Edge Runtime, Supabase Auth/Postgres, `npm:exceljs@4.4.0`, Brevo, navegador com fetch/Blob/download. Cron opcional depende de pg_cron+pg_net+Vault. Campos novos têm backfill; contratos antigos de sessão/action preservados. Login Google requer redirect/provider configurado externamente. Não suportar Excel legado sem XLSX; export atende Excel moderno.

## 16. Performance e capacidade

Não existe benchmark nem orçamento de tráfego. RPCs agregam concorrência no lock da linha do curso; claim usa índice e `SKIP LOCKED`, lote 25. XLSX cresce com linhas e é armazenado na memória da função. Antes de definir limites, medir população real; testar concorrência e export no maior curso existente com heap/tempo registrados. Não alegar percentis sem amostra adequada.

## 17. Migração e implantação

Migration adiciona campos, preenche `summary = description`, marca `syllabus_pending`, mantém publicação, define capacidade nula como total ativo + 1, gera slugs, cria sessões/tabelas/índices/RPCs. Validar cursos contados, capacity > ativos, slugs únicos, nenhuma perda de enrollment. Aplicar primeiro em staging com backup, publicar funções/UI em sequência compatível, configurar secrets/provider e então produção. A migration local não foi aplicada remotamente nesta tarefa.

## 18. Perguntas e suposições

Decisões de produto foram respondidas e estão registradas no ADR/PRD. Assumimos fuso institucional America/Recife (-03:00), Google provider será provisionado, e autenticação externa institucional para anonimização é executada pelo operador. Questão operacional ainda necessária antes do deploy: quais credenciais e URLs de produção serão provisionadas; não bloqueia o código local.

## 19. Marcos e acompanhamento

M1 especificação e decisões revisadas; M2 implementação/migration; M3 testes Node/Deno e auditoria onp-spec; M4 staging com Supabase real, navegador e XLSX/worker; M5 rollout e métricas. M1–M3 foram concluídos localmente. M4–M5 dependem de infraestrutura e credenciais fora do workspace.

## 20. Revisão e rastreabilidade

Revisão Codex em 2026-12-04 comparou constituição, documentação técnica e features anteriores. Fluxo: PRD → ADR → TDD → AC-024–033 → T-025–028 → `test/diagnostic-wave-2-5.spec.test.js` e suíte completa. A revisão onp-spec e auditoria CI são executadas após todas as edições. Status revisado, com limite explícito de validação de banco real.
