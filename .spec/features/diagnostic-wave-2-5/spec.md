<!-- onp-spec:documentation-contract=v1 -->

# Spec: Diagnostic wave 2–5
> feature: diagnostic-wave-2-5
> status: pronta

## Contexto
Concluir as decisões aprovadas nas ondas 2–5 do diagnóstico APPE e preservar contratos de segurança, sessão própria, RBAC e APIs já aprovados nas ondas 0/1.

## Histórias
### US-010 — Autenticação por link e Google
Como servidor cadastrado, quero autenticação sem senha sem criar contas paralelas.

#### AC-024 — Magic link separado da recuperação
- **Dado** um e-mail cadastrado ou não cadastrado
- **Quando** solicitar um link de login e consumir seu token
- **Então** a resposta pública não revela existência; o token é de uso único e curta duração; a senha não muda.

#### AC-025 — OAuth só para conta existente verificada
- **Dado** uma credencial Google validada pelo Supabase Auth com e-mail verificado
- **Quando** o e-mail não corresponder exatamente a uma conta APPE ativa
- **Então** nenhuma conta é criada/vinculada; contas existentes recebem sessão própria do portal.

### US-011 — Cursos com encontros e ementa
Como visitante, quero abrir uma página estável com detalhes; como admin, manter e publicar ementa completa.

#### AC-026 — Migração compatível com cursos legados
- **Dado** cursos publicados sem limite e sem dados pedagógicos estruturados
- **Quando** a migration for aplicada
- **Então** continuam publicados, description vira resumo, dados obrigatórios ausentes ficam pendentes, e capacidade vira inscrições ativas + 1.

#### AC-027 — Sessões, slugs e detalhe público
- **Dado** um curso publicado com carga horária e sessões ordenadas válidas
- **Quando** o visitante consulta slug canônico ou alias antigo
- **Então** recebe o mesmo UUID, detalhes com fuso America/Recife e sessões sem quebrar inscrições existentes.

### US-012 — Inscrições e notificações
Como servidor e administrador, quero operações de inscrição consistentes, históricas e notificáveis.

#### AC-028 — Histórico, concorrência e outbox
- **Dado** disputa por última vaga ou falha do provedor de e-mail
- **Quando** inscrição/remoção administrativa for confirmada
- **Então** apenas inscrições ativas contam, histórico é preservado, e notificações são gravadas na outbox transacional com idempotência.

#### AC-029 — Gestão de inscritos e redução de vagas
- **Dado** admin adicionando/removendo inscritos ou reduzindo capacidade
- **Quando** a operação ocorrer
- **Então** o limite é bloqueado transacionalmente, remoção é idempotente, capacidade abaixo do total ativo revoga os ativos segundo DEC-001, com justificativa, auditoria e notificação conforme DEC-008.

### US-013 — Edição, arquivamento e exportação
Como administrador, quero editar/arquivar cursos preservando histórico e exportar inscritos em XLSX.

#### AC-030 — Edição e publicação
- **Dado** um curso com ementa incompleta
- **Quando** tentar publicar/editar dados de curso
- **Então** resumo, objetivo geral, conteúdo programático e carga horária devem estar preenchidos; campos adicionais são opcionais; curso legado continua publicado mas sua edição fica bloqueada até completar esses campos.

#### AC-031 — Arquivamento lógico e notificações de edição
- **Dado** curso com inscrições
- **Quando** for arquivado ou tiver campos relevantes alterados
- **Então** o histórico é preservado e notificações de edição só são enfileiradas após confirmação/checkbox na prévia.

#### AC-032 — Exportação XLSX
- **Dado** administrador exportando inscritos
- **Quando** escolhe inscritos ativos e opcionalmente cancelados
- **Então** recebe arquivo XLSX com as 10 colunas mínimas, matrícula/telefone em texto, sem credenciais, fórmula injetável ou conteúdo de curso sem autorização.

#### AC-033 — Google Agenda usa intervalo estruturado
- **Dado** um encontro com `starts_at` e `ends_at` ISO válidos
- **Quando** o link Google Agenda for montado
- **Então** o intervalo UTC contém início e término reais, sem data final anterior nem regex sobre texto localizado.

## Fora de escopo
Integração a base oficial SEAP; credenciais/configuração do OAuth no painel Supabase; deploy e aplicação de migrations em produção.

## Suposições
- Cursos legados permanecem publicados, `description` é resumo e dados pedagógicos pendentes bloqueiam edição/publicação até preenchimento.
- Limite de vagas legado passa a inscrições ativas + 1.
- O projeto Supabase terá provider Google configurado pelo responsável operacional.

## Perguntas em aberto
Nenhuma decisão de produto aberta.

## Documentos relacionados
[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)
