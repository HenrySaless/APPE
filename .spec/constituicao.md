# Constituição — v1.1.0

<!--
  Princípios inegociáveis do projeto. Não são estilo: são restrições.
  P-xxx = princípio (código de rastreio, como US/AC/T).
  Níveis: [DEVE] obrigatório · [RECOMENDADO] forte · [PODE] permitido/explícito.
  Todo [DEVE] precisa de verificação executável — senão o audit acusa
  "princípio sem verificação" (PRINCIPIO_SEM_VERIFICACAO). Formatos:
    - verificação(gate): satisfeita pelo próprio audit (só p/ princípios "meta")
    - verificação(teste): @principle:P-xxx
    - verificação(proibido): `regex` em `glob`
    - verificação(obrigatório): `regex` em `glob`
-->

## P-001 [DEVE] Todo requisito tem prova executável

Nenhuma feature é declarada pronta sem o audit em modo CI sair limpo (exit 0).
Este princípio é verificado pelo próprio mecanismo do audit (AC_SEM_TESTE,
AC_SEM_PROVA, TASK_CONCLUIDA_SEM_PROVA) — não precisa de teste extra seu.

- verificação(gate): intrínseca ao audit

## P-002 [RECOMENDADO] Segredos nunca em código

Chaves e senhas vêm de variáveis de ambiente, nunca hard-coded.

- verificação(proibido): `(?:BREVO_API_KEY|SUPABASE_SERVICE_ROLE_KEY|serviceRoleKey)\s*[:=]\s*['"][A-Za-z0-9_.\-]{12,}['"]` em `lib/**/*.js`
- verificação(proibido): `(?:BREVO_API_KEY|SUPABASE_SERVICE_ROLE_KEY|serviceRoleKey)\s*[:=]\s*['"][A-Za-z0-9_.\-]{12,}['"]` em `supabase/functions/**/*.ts`
- verificação(proibido): `SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"][^'"]+` em `lib/**/*.js`

## P-003 [DEVE] Funções privilegiadas e dados privados protegidos no banco

Funções SECURITY DEFINER revogam EXECUTE de PUBLIC, anon e authenticated; acesso administrativo e dados pessoais exigem validação server-side.

- verificação(teste): @principle:P-003

## P-004 [DEVE] Dados pessoais nunca em log nem HTML inseguro

Renderização de dados de usuário ou curso não usa innerHTML ou atributos onclick inline com interpolação de dados dinâmicos.

- verificação(teste): @principle:P-004
