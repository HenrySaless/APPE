import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { EMENTAS_RESUMO, findCourseSummary } from '../lib/ementas-resumo.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Todos os blocos <script type="module"> nas páginas HTML têm sintaxe JS válida', () => {
  const htmlPages = [
    'admin.html',
    'login.html',
    'index.html',
    'dashboard.html',
    'profile.html',
    'ementas.html',
    'curso.html',
    'forgot-password/index.html',
    'update-password/index.html',
  ];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'appe-syntax-'));
  try {
    for (const page of htmlPages) {
      const html = readText(page);
      const matches = [...html.matchAll(/<script\s+type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)];
      matches.forEach((match, idx) => {
        const inlineCode = match[1].trim();
        if (!inlineCode) return;
        const tmpFile = path.join(tmpDir, `${page.replace(/[\\/]/g, '_')}_${idx}.mjs`);
        fs.writeFileSync(tmpFile, inlineCode, 'utf8');
        execFileSync(process.execPath, ['--check', tmpFile], { stdio: 'pipe' });
      });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ementas não expõem PLANOS_UNIFICADOS.pdf nem iframe e possuem os 30 resumos objetivos', () => {
  const ementasHtml = readText('ementas.html');
  const ementasJs = readText('lib/ementas.js');

  assert.equal(/PLANOS_UNIFICADOS\.pdf/i.test(ementasHtml), false);
  assert.equal(/PLANOS_UNIFICADOS\.pdf/i.test(ementasJs), false);
  assert.equal(/<iframe/i.test(ementasHtml), false);
  assert.equal(/createElement\(['"]iframe['"]\)|el\(['"]iframe['"]/i.test(ementasJs), false);

  assert.equal(EMENTAS_RESUMO.length, 30);
  for (const item of EMENTAS_RESUMO) {
    assert.ok(item.id && item.title && item.resumo && item.formato && item.publico);
    assert.ok(Array.isArray(item.topicos) && item.topicos.length >= 3);
  }

  assert.equal(findCourseSummary('Operador de Calibre 12 Básico T2')?.id, 'operador-calibre-12');
  assert.equal(findCourseSummary('Procedimentos na Atenção à População LGBTI no Sistema Prisional')?.id, 'atencao-populacao-lgbti');
});

test('Login remove opção Google, minimiza magic link e aponta para recuperação dedicada', () => {
  const loginHtml = readText('login.html');
  const updatePasswordHtml = readText('update-password/index.html');

  assert.equal(/google-login|Continuar com Google|signInWithOAuth/i.test(loginHtml), false);
  assert.match(loginHtml, /href="forgot-password\/"/);
  assert.match(loginHtml, /<details class="magic-link-toggle">/);
  assert.match(updatePasswordHtml, /no mínimo 8 caracteres/i);
  assert.equal(/6 caracteres/i.test(updatePasswordHtml), false);
});

test('CORS padrão aceita Live Server local sem abrir para origens arbitrárias', async () => {
  const { buildCorsHeaders, parseAllowedOrigins } = await import('../supabase/functions/_shared/cors.ts');
  const defaults = parseAllowedOrigins('');
  assert.ok(defaults.includes('http://127.0.0.1:5500'));
  assert.ok(defaults.includes('http://localhost:5500'));

  const evilReq = new Request('https://example.supabase.co/functions/v1/portal-auth', {
    method: 'POST',
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(buildCorsHeaders(evilReq, defaults)['Access-Control-Allow-Origin'], undefined);
});

test('Edge Functions desambiguam FK portal_users em course_enrollments e admin.html mantém painel limpo', () => {
  const portalAuth = readText('supabase/functions/portal-auth/index.ts');
  const portalExport = readText('supabase/functions/portal-export/index.ts');
  const portalEnroll = readText('supabase/functions/portal-enroll/index.ts');
  const adminHtml = readText('admin.html');

  assert.equal(/portal_users!inner/.test(portalAuth), false, 'portal-auth não pode usar portal_users!inner ambíguo (PGRST201)');
  assert.equal(/portal_users!inner/.test(portalExport), false, 'portal-export não pode usar portal_users!inner ambíguo (PGRST201)');
  assert.match(portalAuth, /portal_users!course_enrollments_user_id_fkey!inner/);
  assert.match(portalExport, /portal_users!course_enrollments_user_id_fkey!inner/);
  assert.match(portalEnroll, /rpc\(["']portal_attempt_course_enrollment["']/);

  assert.equal(/user-search-form/.test(adminHtml), false);
  assert.match(adminHtml, /admin_list_courses/);
  assert.match(adminHtml, /buildInscritosTable/);
  assert.match(adminHtml, /capacity-form/);
  assert.match(adminHtml, /course-edit-form/);
  assert.match(adminHtml, /delete-course-btn/);
  assert.match(adminHtml, /export-enrollments-btn/);
});
