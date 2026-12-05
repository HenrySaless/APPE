<!-- onp-spec:documentation-contract=v1 -->

# Pesquisa: Google calendar date fix
> feature: google-calendar-date-fix
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md)

## Pergunta e hipótese
A extração genérica de dígitos causa o intervalo inválido. Testar o valor de dates pode confirmar/refutar a hipótese.

## Concorrentes e alternativas
Não aplicável: trata-se de corrigir o parser interno, sem escolha de produto concorrente.

## Evidências e dados
Fonte: teste local e helper existente. Para 07/05/2026, 08:00, antes da correção o helper retornou 20260507/20260506. Após a correção, retorna 20260507/20260508. Não há telemetria da ocorrência em produção.

## Viabilidade matemática e estatística
Não aplicável: resultado determinístico de parsing, sem amostragem ou estimativa estatística.

## Proposta e alternativas ao pedido
Parsing explícito da data completa é menor e mais seguro que extrair dígitos ou interpretar timezone não fornecido.

## Decisão e experimento
Teste automatizado AC-017 reproduz falha antes da alteração e passa após.
