<!-- onp-spec:documentation-contract=v1 -->

# ADR: Google calendar date fix
> feature: google-calendar-date-fix
> status: revisado

[PRD](prd.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Identificação e contexto
Corrigir buildGoogleCalendarUrl em supabase/functions/_shared/google-calendar.ts para atender AC-017.

## Restrições e regras anteriores
Preservar formato do link, payload de inscrição e arquitetura de Edge Functions.

## Alternativas consideradas
1. Regex de todos os números: estado atual e incorreto.
2. Extrair e validar somente a data DD/MM/YYYY: escolhida.
3. Construir horário UTC: não suportado pela entrada localizada sem timezone estruturado.

## Decisão e justificativa
Ler apenas o primeiro dia/mês/ano completo, validar a data real e criar evento de dia inteiro com fim exclusivo no dia seguinte.

## Consequências e riscos
Strings inválidas não ganham parâmetro dates. O link ainda não informa horário exato; isso depende de timestamps estruturados.

## Validade, revisão e substituição
Revisar quando a inscrição passar a usar timestamps/sessões estruturados.

## Respostas e aprovação
Correção do defeito está autorizada no pedido e no diagnóstico de 2026-12-04.
