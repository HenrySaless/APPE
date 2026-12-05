<!-- onp-spec:documentation-contract=v1 -->

# Pesquisa técnica: diagnostic wave 2–5

> feature: diagnostic-wave-2-5
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Pergunta e hipótese

Como concluir itens do diagnóstico aproveitando a arquitetura existente e mantendo os contratos das ondas 0/1? Hipótese: migrations compatíveis, RPCs transacionais, estado histórico de inscrição e uma outbox permitem completar os fluxos sem trocar framework. Evidências quantitativas do volume de falhas ou uso não foram fornecidas; a implementação não presume ROI.

## Concorrentes e alternativas

| Alternativa | Comportamento observado / evidência | Fonte primária | Data | Limitações |
|---|---|---|---|---|
| Manter fluxo atual | O diagnóstico descreve Edge Functions próprias, sessão própria, inscrição RPC e e-mail acoplado ao fluxo | Código local APPE e diagnóstico anexado | 2026-12-04 | Não resolve o conjunto de decisões de produto |
| Supabase Cron + Edge Function | Documentação permite agendar chamadas recorrentes a Edge Functions | [Supabase Schedule Functions](https://supabase.com/docs/guides/functions/schedule-functions) | 2026-12-04 | Requer extensões/segredos do ambiente |
| ExcelJS | Tipos oficiais documentam views congeladas, autofilter e escrita de XLSX em memória | [ExcelJS index.d.ts](https://github.com/exceljs/exceljs/blob/master/index.d.ts) | 2026-12-04 | Biblioteca adicional e custo de memória proporcional à exportação |
| Fazer nada | Sem mudança de implantação | Análise local | 2026-12-04 | Mantém problemas identificados no diagnóstico |

## Evidências e dados

O diagnóstico inspecionou branch/commit informados no arquivo, código local e descreveu tabelas, rotas e lacunas. Não foi fornecida amostra de eventos, estatística de entrega, taxa de ocupação ou volume de exportações. Portanto não há teste de significância, benchmark nem estimativa de benefício econômico; os critérios da spec são funcionais e verificáveis.

## Viabilidade matemática e estatística

Sem denominadores observados, taxas e intervalos são inconclusivos. Regra de capacidade é determinística: aceitar inscrição somente quando `ativos < limite`; migração legado atribui `ativos + 1`; redução para `novo_limite < ativos` revoga ativos de acordo com a decisão. Medir p50/p95/p99 e retry após implantação sob carga representativa antes de estabelecer orçamento numérico.

## Proposta e alternativas ao pedido

Usar RPCs para mutações que envolvem curso, inscrição, auditoria e outbox; deixar envio de e-mail assíncrono com retry; manter endpoints e sessão existentes; produzir XLSX no backend. Uma tabela de eventos evita perder e-mails após commit. Alternativas: envio síncrono (acopla latência e falha externa ao cadastro), delete físico (perde história), capacidade NULL (contraria DEC-015). As decisões foram confirmadas pelo usuário; ver ADR.

## Decisão e experimento

Decisão aprovada pelo usuário, Codex, 2026-12-04, conforme respostas DEC-001/002/004/005/006/007/008/009/010/011/013/014/015/016 e governança compartilhada. Validar com testes unitários/contratuais, Deno check e, após provisionamento, migration em staging, concorrência na última vaga, retries do worker, inspeção de planilha no Excel e fluxo de UI. A indisponibilidade de Postgres local impede alegar validação SQL executada nesta sessão.
