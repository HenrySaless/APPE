import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  filterCourses,
  normalizeSearchText,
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
