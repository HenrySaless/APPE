---
description: Fluxo obrigatório de Git: sempre criar branch dedicada por tarefa, commitar após validar e pedir permissão antes de dar push.
trigger: always_on
---

# Fluxo Obrigatório de Git (Branch, Commit e Push)

Ao realizar qualquer alteração de código, configuração ou documentação neste repositório:

1. **Nova branch por tarefa:** antes de editar arquivos, crie e troque para uma nova branch dedicada ao problema ou funcionalidade a partir da `main` (ex.: `feat/<nome-curto>` ou `fix/<nome-curto>`). Não trabalhe nem faça commits diretamente na `main`, salvo pedido explícito do usuário.
2. **Validação e commit local:** após concluir a alteração e confirmar que os testes passam (`node --test test/*.test.js`), faça o `git commit` na branch da tarefa.
3. **Permissão obrigatória antes do `push`:** **nunca** execute `git push` (nem mescle na `main`) por conta própria. Apresente o resumo das mudanças, o nome da branch, o hash do commit e o resultado dos testes, e aguarde a aprovação explícita do usuário antes de enviar ao remoto.
