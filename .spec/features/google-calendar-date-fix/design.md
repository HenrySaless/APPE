<!-- onp-spec:documentation-contract=v1 -->

# TDD: Google calendar date fix
> feature: google-calendar-date-fix
> status: revisado

[PRD](prd.md) · [ADR](adr.md) · [Spec](spec.md) · [Tarefas](tasks.md) · [Pesquisa](research.md)

## 1. Identificação e responsáveis
Correção local APPE, 2026-12-04. Revisão Codex.

## 2. Contexto e sistema atual
portal-enroll formata starts_at e chama helper _shared/google-calendar.ts.

## 3. Problema e motivação
O parser tratava números de mês, ano e hora como dias; o link acabava em dia anterior ao início.

## 4. Escopo e não objetivos
Corrigir extração/validação da data e testar. Não implementar horário ou múltiplas sessões.

## 5. Solução e arquitetura
Extrair o primeiro padrão DD/MM/YYYY, validar seus componentes em UTC e usar o dia seguinte como fim exclusivo. URLSearchParams continua codificando os dados.

## 6. Riscos e mitigação
Risco de data localizada inválida; mitigação: validar round-trip de ano, mês e dia e omitir dates em caso inválido.

## 7. Plano de implementação
T-018 adiciona teste RED, corrige helper, depois roda suíte e gates. Apenas helper e arquivo de teste.

## 8. Segurança e privacidade
Não acessa nem persiste dados pessoais; codificação de URL existente é preservada.

## 9. Estratégia de testes
AC-017 usa implementação real, falha primeiro com fim em 6 de maio e passa com fim em 8 de maio.

## 10. Operação e observabilidade
Sem novos logs. Regressão monitorada pelo teste.

## 11. Reversão e recuperação
Reverter o helper desfaz a correção. Sem dados ou migrations afetados.

## 12. Métricas de sucesso
AC-017 e suíte passam; incidência real não mensurada.

## 13. Glossário e domínios
dates é o intervalo do Google Calendar. Domínio: enrollment/calendar.

## 14. Alternativas e decisões
Regex genérica foi rejeitada; parsing de data completa foi escolhido. Ver ADR.

## 15. Dependências e compatibilidade
Node test runner e runtime Deno já usados. Contrato HTTP inalterado.

## 16. Performance e capacidade
Parsing O(1), sem I/O ou impacto mensurável.

## 17. Migração e implantação
Sem migração. Deploy da Edge Function corrige links gerados depois; links já enviados não mudam.

## 18. Perguntas e suposições
Nenhuma.

## 19. Marcos e acompanhamento
T-018 concluída após verify registrar prova AC-017.

## 20. Revisão e rastreabilidade
PRD → ADR/TDD → AC-017 → T-018 → teste. Revisão comparou o contrato de inscrição e helper vigente; alteração limita-se à montagem de dates, sem conflito.
