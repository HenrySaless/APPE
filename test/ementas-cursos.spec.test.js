import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  buildCourseSyllabusPayload,
  computeCourseAvailability,
  extractTurmaNumber,
  filterCourses,
  findEmentaCourseForTitle,
  formatCourseTitleWithTurma,
  getNextTurmaNumber,
  matchRemoteCoursesForEmenta,
  mergeEmentasCatalog,
  normalizeEmentaRecord,
  normalizeSearchText,
  parseSpecificObjectivesInput,
  slugifyEmentaId,
  sortCoursesAlphabetically,
  stripTrailingDot,
} from '../lib/ementas.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('ementas.html e lib/ementas.js não incorporam nem linkam PDF', () => {
  const html = readText('ementas.html');
  const js = readText('lib/ementas.js');

  for (const content of [html, js]) {
    assert.equal(/PLANOS_UNIFICADOS\.pdf/i.test(content), false);
    assert.equal(/\.pdf\b/i.test(content), false);
    assert.equal(/<iframe|<embed|<object/i.test(content), false);
    assert.equal(/pdf\.js|pdfjs/i.test(content), false);
    assert.equal(/abrir pdf/i.test(content), false);
  }

  execFileSync(process.execPath, ['--check', path.join(ROOT, 'lib/ementas.js')], { stdio: 'pipe' });
});

test('data/cursos.json contém os 32 cursos completos e sem ponto final nos nomes', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  assert.equal(Array.isArray(cursos), true);
  assert.equal(cursos.length, 32);

  const ids = new Set();
  for (const curso of cursos) {
    assert.ok(curso.id && typeof curso.id === 'string');
    assert.equal(ids.has(curso.id), false, `ID duplicado: ${curso.id}`);
    ids.add(curso.id);

    assert.ok(curso.nome && typeof curso.nome === 'string');
    assert.equal(curso.nome.endsWith('.'), false, `Nome com ponto final: ${curso.nome}`);
    assert.ok(curso.ementa && typeof curso.ementa === 'string');
    assert.ok(curso.objetivoGeral && typeof curso.objetivoGeral === 'string');
    assert.ok(curso.objetivosEspecificos && typeof curso.objetivosEspecificos === 'object');
    assert.ok(Array.isArray(curso.objetivosEspecificos.itens) && curso.objetivosEspecificos.itens.length >= 1);
  }
});

test('Curso LGBTI tem ementa, objetivo geral e 3 objetivos específicos idênticos ao PDF', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  const lgbti = cursos.find(
    (c) => c.nome === 'Procedimentos na Atenção à População LGBTI no Sistema Prisional',
  );
  assert.ok(lgbti);
  assert.match(lgbti.ementa, /Nota Técnica nº 60\/2019\/DIANGE\/CGCAP\/DIRPP\/DEPEN\/MJ/);
  assert.match(lgbti.ementa, /Boletim Interno nº 25\/19-SERES\/PE/);
  assert.match(lgbti.objetivoGeral, /^Garantir os direitos da população LGBTI privada de liberdade/);
  assert.equal(lgbti.objetivosEspecificos.intro, 'Ao final do curso, o aluno será capaz de:');
  assert.equal(lgbti.objetivosEspecificos.itens.length, 3);
});

test('Busca ignora acentos, maiúsculas/minúsculas e espaços extras', () => {
  const cursos = sortCoursesAlphabetically(JSON.parse(readText('data/cursos.json'))).map((c) => ({
    ...c,
    normalizedName: normalizeSearchText(stripTrailingDot(c.nome)),
  }));

  assert.equal(filterCourses(cursos, '').length, 32);
  assert.equal(filterCourses(cursos, '   ').length, 32);

  const glock = filterCourses(cursos, 'glock');
  assert.equal(glock.length, 1);
  assert.equal(glock[0].nome, 'Pistola Glock G22');

  const policia = filterCourses(cursos, 'policia');
  assert.ok(policia.some((c) => c.nome === 'Polícia Penal e a Segurança Pública'));

  const atencao = filterCourses(cursos, '  atencao  ');
  assert.equal(atencao.length, 1);
  assert.equal(atencao[0].nome, 'Procedimentos na Atenção à População LGBTI no Sistema Prisional');
});

test('matchRemoteCoursesForEmenta associa turmas por nome exato, sufixo de turma e aliases', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  const remoteCourses = [
    { id: '1', title: 'APH Tático - T1', status: 'encerrado', capacity_limit: 30, enrolled_count: 30 },
    { id: '2', title: 'Fluxo de Presos TM', status: 'aberto', capacity_limit: 40, enrolled_count: 15 },
    { id: '3', title: 'Pistola G22 e CAL12 - T1', status: 'aberto', capacity_limit: 20, enrolled_count: 5 },
    { id: '4', title: 'Combate em Ambiente Confinado (CQB) - T2', status: 'aberto', capacity_limit: 24, enrolled_count: 10 },
    { id: '5', title: 'Conselho Disciplinar - Turma 2', status: 'aberto', capacity_limit: 50, enrolled_count: 20 },
  ];

  const aph = cursos.find((c) => c.id === 'atendimento-pre-hospitalar-tatico-aph-tatico');
  assert.deepEqual(matchRemoteCoursesForEmenta(aph, remoteCourses).map((r) => r.id), ['1']);

  const fluxo = cursos.find((c) => c.id === 'fluxo-dos-presos-com-transtorno-mental');
  assert.deepEqual(matchRemoteCoursesForEmenta(fluxo, remoteCourses).map((r) => r.id), ['2']);

  const glock = cursos.find((c) => c.id === 'pistola-glock-g22');
  assert.deepEqual(matchRemoteCoursesForEmenta(glock, remoteCourses).map((r) => r.id), ['3']);

  const cal12 = cursos.find((c) => c.id === 'operador-de-calibre-12-basico');
  assert.deepEqual(matchRemoteCoursesForEmenta(cal12, remoteCourses).map((r) => r.id), ['3']);

  const cqb = cursos.find((c) => c.id === 'combate-em-ambiente-confinado-cqb');
  assert.deepEqual(matchRemoteCoursesForEmenta(cqb, remoteCourses).map((r) => r.id), ['4']);

  const conselho = cursos.find((c) => c.id === 'conselho-disciplinar');
  assert.deepEqual(matchRemoteCoursesForEmenta(conselho, remoteCourses).map((r) => r.id), ['5']);
});

test('computeCourseAvailability calcula turmas abertas e vagas restantes corretamente', () => {
  const openAvail = computeCourseAvailability([
    { id: 'a', title: 'Turma 1', slug: 'turma-1', status: 'aberto', capacity_limit: 30, enrolled_count: 12 },
  ]);
  assert.equal(openAvail.hasOpenCourse, true);
  assert.equal(openAvail.openTurmas.length, 1);
  assert.equal(openAvail.openTurmas[0].remainingSeats, 18);
  assert.equal(openAvail.totalRemainingSeats, 18);

  const fullAvail = computeCourseAvailability([
    { id: 'b', title: 'Turma Lotada', slug: 'turma-lotada', status: 'aberto', capacity_limit: 20, enrolled_count: 20 },
  ]);
  assert.equal(fullAvail.hasOpenCourse, false);
  assert.equal(fullAvail.openTurmas.length, 0);

  const closedAvail = computeCourseAvailability([
    { id: 'c', title: 'Turma Encerrada', slug: 'turma-encerrada', status: 'encerrado', capacity_limit: 30, enrolled_count: 10 },
  ]);
  assert.equal(closedAvail.hasOpenCourse, false);
  assert.equal(closedAvail.openTurmas.length, 0);

  const mixedAvail = computeCourseAvailability([
    { id: 'c1', title: 'Turma 1', slug: 't1', status: 'encerrado', capacity_limit: 30, enrolled_count: 30 },
    { id: 'c2', title: 'Turma 2', slug: 't2', status: 'aberto', capacity_limit: 25, enrolled_count: 10 },
  ]);
  assert.equal(mixedAvail.hasOpenCourse, true);
  assert.equal(mixedAvail.openTurmas.length, 1);
  assert.equal(mixedAvail.openTurmas[0].id, 'c2');
  assert.equal(mixedAvail.openTurmas[0].remainingSeats, 15);
});

test('buildCourseSyllabusPayload gera descrição, objetivo geral e conteúdo programático a partir da ementa', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  for (const curso of cursos) {
    const payload = buildCourseSyllabusPayload(curso);
    assert.equal(payload.title, curso.nome);
    assert.equal(payload.description, curso.ementa);
    assert.equal(payload.summary, curso.ementa);
    assert.equal(payload.objectiveGeneral, curso.objetivoGeral);
    assert.ok(payload.programContent.includes('• '));
  }
});

test('findEmentaCourseForTitle resolve nomes exatos, legados e retorna null para desconhecidos', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  assert.equal(findEmentaCourseForTitle('Direitos Humanos', cursos)?.id, 'direitos-humanos');
  assert.equal(
    findEmentaCourseForTitle('APH Tático - T1', cursos)?.id,
    'atendimento-pre-hospitalar-tatico-aph-tatico',
  );
  assert.equal(
    findEmentaCourseForTitle('Fluxo de Presos TM', cursos)?.id,
    'fluxo-dos-presos-com-transtorno-mental',
  );
  assert.equal(findEmentaCourseForTitle('Curso Inexistente XYZ', cursos), null);
});

test('admin.html restringe nome do curso às opções da ementa, exige número da turma e remove campos manuais', () => {
  const adminHtml = readText('admin.html');
  assert.match(adminHtml, /<select id="course-title" name="title"/);
  assert.match(adminHtml, /<input id="course-turma" name="turmaNumber" type="number"[^>]*required/);
  assert.match(adminHtml, /data\/cursos\.json/);
  assert.match(adminHtml, /buildCourseSyllabusPayload/);
  assert.match(adminHtml, /formatCourseTitleWithTurma/);
  assert.equal(/id="course-description"/.test(adminHtml), false);
  assert.equal(/id="course-objective"/.test(adminHtml), false);
  assert.equal(/id="course-content"/.test(adminHtml), false);
  assert.equal(/id="course-ementa-preview"/.test(adminHtml), false);
  assert.equal(/name="summary"/.test(adminHtml), false);
});

test('formatCourseTitleWithTurma e extractTurmaNumber preservam correspondência com a ementa', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  const tituloTurma = formatCourseTitleWithTurma('ALINHAMENTO TÉCNICO PRISIONAL', 2);
  assert.equal(tituloTurma, 'ALINHAMENTO TÉCNICO PRISIONAL - Turma 2');
  assert.equal(extractTurmaNumber(tituloTurma), '2');
  assert.equal(extractTurmaNumber('APH Tático - T3'), '3');
  assert.equal(extractTurmaNumber('Direitos Humanos'), '');
  assert.throws(() => formatCourseTitleWithTurma('Direitos Humanos', 0));
  assert.throws(() => formatCourseTitleWithTurma('Direitos Humanos', ''));

  const matched = findEmentaCourseForTitle(tituloTurma, cursos);
  assert.equal(matched?.id, 'alinhamento-tecnico-prisional');
});

test('index.html redireciona clique no título do curso para ementas.html e oculta descrição longa', () => {
  const indexHtml = readText('index.html');
  assert.match(indexHtml, /findEmentaCourseForTitle/);
  assert.match(indexHtml, /ementas\.html#/);
  assert.equal(/course\.description\s*\)/.test(indexHtml), false);
});

test('getNextTurmaNumber calcula automaticamente a próxima turma por curso', () => {
  const cursos = JSON.parse(readText('data/cursos.json'));
  const direitos = cursos.find((c) => c.id === 'direitos-humanos');
  const alinhamento = cursos.find((c) => c.id === 'alinhamento-tecnico-prisional');

  assert.equal(getNextTurmaNumber(direitos, []), 1);
  assert.equal(
    getNextTurmaNumber(direitos, [{ title: 'ALINHAMENTO TÉCNICO PRISIONAL - Turma 1' }]),
    1,
  );
  assert.equal(
    getNextTurmaNumber(alinhamento, [{ title: 'ALINHAMENTO TÉCNICO PRISIONAL - Turma 1' }]),
    2,
  );
  assert.equal(
    getNextTurmaNumber(alinhamento, [
      { title: 'ALINHAMENTO TÉCNICO PRISIONAL - Turma 1' },
      { title: 'ALINHAMENTO TÉCNICO PRISIONAL - Turma 2' },
    ]),
    3,
  );
});

test('admin.html automatiza número da turma e desabilita reabertura quando vagas atingem o limite', () => {
  const adminHtml = readText('admin.html');
  assert.match(adminHtml, /getNextTurmaNumber/);
  assert.match(adminHtml, /syncAutoTurmaNumber/);
  assert.match(adminHtml, /isReopenDisabled/);
});

test('portal-auth cancela inscrições ao excluir curso, oculta arquivados no dashboard e bloqueia reabertura lotada', () => {
  const portalAuth = readText('supabase/functions/portal-auth/index.ts');
  assert.match(portalAuth, /removeCourseAsAdmin[\s\S]*cancelled_by_admin/);
  assert.match(portalAuth, /loadEnrollments[\s\S]*\.is\(["']archived_at["'],\s*null\)/);
  assert.match(portalAuth, /updateCourseStatusAsAdmin[\s\S]*Capacidade máxima de vagas atingida/);
});

test('helpers de ementa dinâmica normalizam, mesclam e convertem objetivos por linha', () => {
  assert.equal(slugifyEmentaId('Gestão Operacional Prisional.'), 'gestao-operacional-prisional');
  assert.deepEqual(
    parseSpecificObjectivesInput('• Primeiro objetivo;\n- Segundo objetivo.\n\nTerceiro objetivo.'),
    ['Primeiro objetivo;', 'Segundo objetivo.', 'Terceiro objetivo.'],
  );

  const normalized = normalizeEmentaRecord({
    id: 'curso-dinamico',
    nome: 'Curso Dinâmico.',
    ementa: 'Descrição completa da ementa dinâmica.',
    objetivo_geral: 'Capacitar servidores em tema dinâmico.',
    objetivos_especificos_intro: 'Ao final do curso, o aluno será capaz de:',
    objetivos_especificos_itens: ['Aplicar técnica A;', 'Executar técnica B.'],
  });
  assert.equal(normalized.nome, 'Curso Dinâmico');
  assert.equal(normalized.objetivoGeral, 'Capacitar servidores em tema dinâmico.');
  assert.equal(normalized.objetivosEspecificos.itens.length, 2);

  const staticCourses = JSON.parse(readText('data/cursos.json'));
  const merged = mergeEmentasCatalog(staticCourses, [normalized]);
  assert.equal(merged.length, 33);
  assert.ok(merged.some((c) => c.id === 'curso-dinamico'));
});

test('admin.html possui criação de nova ementa e gestão de administradores por matrícula sem innerHTML', () => {
  const adminHtml = readText('admin.html');
  assert.match(adminHtml, /id="ementa-form"/);
  assert.match(adminHtml, /id="ementa-nome"/);
  assert.match(adminHtml, /id="ementa-texto"/);
  assert.match(adminHtml, /id="ementa-objetivo-geral"/);
  assert.match(adminHtml, /id="ementa-objetivos-itens"/);
  assert.match(adminHtml, /id="admin-lookup-form"/);
  assert.match(adminHtml, /id="admin-matricula"/);
  assert.match(adminHtml, /grant-admin-btn/);
  assert.match(adminHtml, /revoke-admin-btn/);
  assert.match(adminHtml, /admin_create_ementa/);
  assert.match(adminHtml, /admin_lookup_user_by_matricula/);
  assert.match(adminHtml, /admin_grant_admin_role/);
  assert.match(adminHtml, /admin_revoke_admin_role/);
});

test('portal-auth protege criação de ementa e concessão/revogação de admins com RBAC e auditoria', () => {
  const portalAuth = readText('supabase/functions/portal-auth/index.ts');
  assert.match(portalAuth, /action === "list_ementas"/);
  assert.match(portalAuth, /action === "admin_create_ementa"/);
  assert.match(portalAuth, /action === "admin_list_admins"/);
  assert.match(portalAuth, /action === "admin_lookup_user_by_matricula"/);
  assert.match(portalAuth, /action === "admin_grant_admin_role"/);
  assert.match(portalAuth, /action === "admin_revoke_admin_role"/);
  assert.match(portalAuth, /Você não pode remover seu próprio acesso de administrador/);
  assert.match(portalAuth, /Não é possível remover o último administrador ativo/);
  assert.match(portalAuth, /admin_add_enrollment[\s\S]*P0001/);
  assert.match(readText('admin.html'), /isAddEnrollmentDisabled/);
});

test('Abas de ano e meses exibem apenas meses com cursos (ou Janeiro quando vazio) para todos os 12 meses', async () => {
  const {
    DEFAULT_ACTIVE_YEAR,
    MONTH_LABELS,
    filterCoursesByMonthAndYear,
    getAvailableCourseYears,
    getVisibleCourseMonths,
  } = await import('../lib/date-utils.js');

  assert.equal(DEFAULT_ACTIVE_YEAR, 2027);
  assert.equal(Object.keys(MONTH_LABELS).length, 12);
  assert.equal(MONTH_LABELS.dezembro, 'Dezembro');

  const sample = [
    { id: 'c2026', startsAt: '2026-05-10T11:00:00Z', month: 'maio', year: 2026, status: 'encerrado' },
    { id: 'c2027a', startsAt: '2027-02-15T11:00:00Z', month: 'fevereiro', year: 2027, status: 'aberto' },
    { id: 'c2027b', startsAt: '2027-08-20T11:00:00Z', month: 'agosto', year: 2027, status: 'encerrado' },
    { id: 'c2027c', startsAt: '2027-11-05T11:00:00Z', month: 'novembro', year: 2027, status: 'aberto' },
    { id: 'c2028', startsAt: '2028-03-01T11:00:00Z', month: 'marco', year: 2028, status: 'aberto' },
  ];

  assert.deepEqual(getAvailableCourseYears(sample), [2028, 2027, 2026]);
  assert.deepEqual(getAvailableCourseYears([]), [2027, 2026]);

  assert.deepEqual(filterCoursesByMonthAndYear(sample, 'todos', 2027).map((c) => c.id), ['c2027a', 'c2027b', 'c2027c']);
  assert.deepEqual(filterCoursesByMonthAndYear(sample, 'todos', 2026).map((c) => c.id), ['c2026']);
  assert.deepEqual(filterCoursesByMonthAndYear(sample, 'fevereiro', 2027).map((c) => c.id), ['c2027a']);
  assert.deepEqual(filterCoursesByMonthAndYear(sample, 'agosto', 2027).map((c) => c.id), ['c2027b']);
  assert.deepEqual(filterCoursesByMonthAndYear(sample, 'novembro', 2027).map((c) => c.id), ['c2027c']);
  assert.deepEqual(filterCoursesByMonthAndYear(sample, 'junho', 2027), []);

  assert.deepEqual(getVisibleCourseMonths([], 2027), ['janeiro']);
  assert.deepEqual(getVisibleCourseMonths([{ id: 'c2027feb', startsAt: '2027-02-10T11:00:00Z' }], 2027), ['fevereiro']);
  assert.deepEqual(getVisibleCourseMonths(sample, 2027), ['fevereiro', 'agosto', 'novembro']);

  const indexHtml = readText('index.html');
  assert.match(indexHtml, /id="year-tabs"/);
  assert.match(indexHtml, /DEFAULT_ACTIVE_YEAR/);
  assert.match(indexHtml, /getAvailableCourseYears/);
  assert.match(indexHtml, /getVisibleCourseMonths/);
  assert.match(indexHtml, /MONTH_LABELS/);
  assert.equal(/Jun\+/.test(indexHtml), false);
});

test('Onda 1: automações pg_cron, lembrete 24h e workflow CI/CD estão configurados', () => {
  const migration = readText('supabase/migrations/20261218100000_automate_course_lifecycle_cron.sql');
  const notif = readText('supabase/functions/portal-notifications/index.ts');
  const workflow = readText('.github/workflows/ci-deploy.yml');

  assert.match(migration, /portal_auto_close_started_courses/);
  assert.match(migration, /portal_enqueue_upcoming_reminders/);
  assert.match(migration, /revoke all on function public\.portal_auto_close_started_courses/i);
  assert.match(migration, /revoke all on function public\.portal_enqueue_upcoming_reminders/i);
  assert.match(migration, /appe-auto-close-started-courses/);
  assert.match(migration, /appe-enqueue-course-reminders/);

  assert.match(notif, /course_reminder_24h/);
  assert.match(notif, /Lembrete de curso amanhã/);

  assert.match(workflow, /node --test test\/\*\.test\.js/);
  assert.match(workflow, /supabase functions deploy portal-auth/);
});

test('Onda 2: cancelamento pelo servidor, lista de espera automática e link da aula estão configurados', () => {
  const migration = readText('supabase/migrations/20261218101500_wave2_self_cancel_waitlist_meeting_url.sql');
  const portalAuth = readText('supabase/functions/portal-auth/index.ts');
  const notif = readText('supabase/functions/portal-notifications/index.ts');
  const dashboard = readText('dashboard.html');
  const indexHtml = readText('index.html');
  const adminHtml = readText('admin.html');

  assert.match(migration, /create table if not exists public\.course_waitlist/);
  assert.match(migration, /portal_promote_next_waitlist/);
  assert.match(migration, /portal_join_course_waitlist/);
  assert.match(migration, /portal_leave_course_waitlist/);
  assert.match(migration, /portal_user_cancel_enrollment/);
  assert.match(migration, /add column if not exists meeting_url/);

  assert.match(portalAuth, /action === "user_cancel_enrollment"/);
  assert.match(portalAuth, /action === "join_waitlist"/);
  assert.match(portalAuth, /action === "leave_waitlist"/);
  assert.match(portalAuth, /parseMeetingUrl/);

  assert.match(notif, /waitlist_promoted/);
  assert.match(notif, /meetingUrl/);

  assert.match(dashboard, /cancel-enrollment-btn/);
  assert.match(dashboard, /leave-waitlist-btn/);
  assert.match(dashboard, /Acessar aula online/);
  assert.match(indexHtml, /Entrar na lista de espera/);
  assert.match(adminHtml, /id="course-meeting-url"/);
});

test('Onda 4: painel admin possui KPIs, abas laterais, busca/filtros de turmas e edição/exclusão de ementas dinâmicas', () => {
  const portalAuth = readText('supabase/functions/portal-auth/index.ts');
  const adminHtml = readText('admin.html');

  assert.match(portalAuth, /action === "admin_update_ementa"/);
  assert.match(portalAuth, /action === "admin_delete_ementa"/);
  assert.match(portalAuth, /outboxSummary/);

  assert.match(adminHtml, /id="admin-kpis"/);
  assert.match(adminHtml, /id="admin-sidebar-tabs"/);
  assert.match(adminHtml, /id="admin-courses-toolbar"/);
  assert.match(adminHtml, /id="admin-course-search"/);
  assert.match(adminHtml, /id="admin-filter-status"/);
  assert.match(adminHtml, /id="admin-filter-modality"/);
  assert.match(adminHtml, /id="admin-filter-year"/);
  assert.match(adminHtml, /id="dynamic-ementas-list"/);
  assert.match(adminHtml, /admin_update_ementa/);
  assert.match(adminHtml, /admin_delete_ementa/);
  assert.equal(/Fila de e-mails/.test(adminHtml), false);
  assert.equal(/E-mails com falha/.test(adminHtml), false);
});

test('Detecção de conflito de horário e duplicidade de curso bloqueia com motivo claro', async () => {
  const {
    detectEnrollmentConflict,
    normalizeBaseCourseName,
  } = await import('../lib/enrollment-rules.js');

  assert.equal(normalizeBaseCourseName('Pistola Glock G22 - T1'), 'pistola glock g22');
  assert.equal(normalizeBaseCourseName('Pistola Glock G22 – Turma 2'), 'pistola glock g22');

  const active = [
    {
      course_id: 'course-1',
      course_title: 'Pistola Glock G22 - T1',
      starts_at: '2027-03-10T11:00:00Z',
      sessions: [{ starts_at: '2027-03-10T11:00:00Z', ends_at: '2027-03-10T15:00:00Z' }],
    },
  ];

  const sameCourse = detectEnrollmentConflict(
    { id: 'course-2', title: 'Pistola Glock G22 - T2', startsAt: '2027-04-20T11:00:00Z' },
    [{ starts_at: '2027-04-20T11:00:00Z', ends_at: '2027-04-20T15:00:00Z' }],
    active,
  );
  assert.equal(sameCourse?.code, 'SAME_COURSE_CONFLICT');
  assert.match(sameCourse?.message || '', /outra turma deste mesmo curso/i);
  assert.match(sameCourse?.message || '', /Pistola Glock G22 - T1/);

  const scheduleConflict = detectEnrollmentConflict(
    { id: 'course-3', title: 'Inteligência Prisional - T1', startsAt: '2027-03-10T13:00:00Z' },
    [{ starts_at: '2027-03-10T13:00:00Z', ends_at: '2027-03-10T17:00:00Z' }],
    active,
  );
  assert.equal(scheduleConflict?.code, 'SCHEDULE_CONFLICT');
  assert.match(scheduleConflict?.message || '', /conflito de horário/i);
  assert.match(scheduleConflict?.message || '', /Pistola Glock G22 - T1/);

  const noConflict = detectEnrollmentConflict(
    { id: 'course-4', title: 'Inteligência Prisional - T1', startsAt: '2027-03-12T11:00:00Z' },
    [{ starts_at: '2027-03-12T11:00:00Z', ends_at: '2027-03-12T15:00:00Z' }],
    active,
  );
  assert.equal(noConflict, null);

  const portalEnroll = readText('supabase/functions/portal-enroll/index.ts');
  const indexHtml = readText('index.html');
  assert.match(portalEnroll, /detectEnrollmentConflict/);
  assert.match(portalEnroll, /conflictCourseTitle/);
  assert.match(indexHtml, /id="enrollment-conflict-modal"/);
  assert.match(indexHtml, /showConflictAlert/);
  assert.match(indexHtml, /detectEnrollmentConflict/);
});

test('Remoção de download .ics e botão Instalar aplicativo preservando atalho de tela inicial', () => {
  const manifest = JSON.parse(readText('manifest.json'));
  assert.equal(manifest.short_name, 'APPE');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);

  const dashboard = readText('dashboard.html');
  const indexHtml = readText('index.html');

  assert.equal(/download-ics-btn/.test(dashboard), false);
  assert.equal(/downloadCourseIcs/.test(dashboard), false);
  assert.equal(/Baixar \.ics/.test(dashboard), false);
  assert.equal(/registerAppePwa/.test(dashboard), false);

  assert.equal(/downloadCourseIcs/.test(indexHtml), false);
  assert.equal(/Baixar calendário \(\.ics\)/.test(indexHtml), false);
  assert.equal(/id="pwa-install-btn"/.test(indexHtml), false);
  assert.equal(/Instalar aplicativo/.test(indexHtml), false);
  assert.equal(/registerAppePwa/.test(indexHtml), false);

  assert.match(dashboard, /rel="manifest" href="manifest\.json"/);
  assert.match(dashboard, /rel="apple-touch-icon"/);
  assert.match(indexHtml, /rel="manifest" href="manifest\.json"/);
  assert.match(indexHtml, /rel="apple-touch-icon"/);
});
