<!-- onp-spec:documentation-contract=v1 -->

# PRD: Google calendar date fix
> feature: google-calendar-date-fix
> status: revisado

[ADR](adr.md) · [TDD](design.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## Pedido original do cliente
> Corrigir o link do Google Calendar para respeitar a data do curso e não inverter dia/mês nem interpretar a hora como dia.

## Problema, público e contexto
O inscrito recebe link de agenda gerado na inscrição. O helper extraía todos os dígitos da data localizada, interpretando mês, ano e horário como dias. O teste reproduziu fim anterior ao início.

## Resultados desejados e métricas
Meta: AC-017 passa e a data do evento é válida. Linha de base observada no teste: 20260507/20260506; resultado esperado: 20260507/20260508. Incidência em produção não é medida.

## Requisitos e prioridades
| Requisito | Origem | Prioridade | Critério |
|---|---|---|---|
| Interpretar DD/MM/YYYY sem confundir hora ou ano com dia | Diagnóstico técnico §3.2 | P0 | AC-017 |

## Escopo e exclusões
Parser validado e teste de regressão. Horário exato e eventos de sessões múltiplas ficam fora do escopo.

## Regras de produto e domínios
Preservar payload e fluxo HTTP existente. Alteração restrita ao link de calendário.

## Dependências, riscos e suposições
Entrada vem do formatador existente como DD/MM/YYYY, HH:mm. Datas incompletas ou impossíveis não recebem intervalo dates.

## Validação com o cliente
A correção do bug foi solicitada no diagnóstico anexado em 2026-12-04.
