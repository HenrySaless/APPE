<!-- onp-spec:documentation-contract=v1 -->

# Spec: Google calendar date fix

> feature: google-calendar-date-fix
> status: pronta

## Contexto

O link de agenda da inscrição interpretava números de data e horário como dias e gerava intervalos invertidos.

## Histórias

### US-007 — Reservar a data correta do curso

Como servidor inscrito, quero adicionar o curso no dia correto para não perder o encontro.

#### AC-017 — Link de agenda respeita dia, mês e ano

- **Dado** um curso em `07/05/2026, 08:00`
- **Quando** o portal gera o link do Google Calendar
- **Então** o evento começa em 7 de maio de 2026 e termina no dia seguinte, sem inverter dia e mês nem ler a hora como data

## Fora de escopo

- Eventos separados para sessões múltiplas e horário com timezone estruturado.

## Suposições

Nenhuma.

## Perguntas em aberto

Nenhuma.

## Documentos relacionados

[PRD](prd.md) · [ADR](adr.md) · [TDD](design.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)
