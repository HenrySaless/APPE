import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const HTML_PAGES = [
  'index.html',
  'login.html',
  'admin.html',
  'curso.html',
  'dashboard.html',
  'ementas.html',
  'profile.html',
  'forgot-password/index.html',
  'update-password/index.html',
];

const CSS_FILES = [
  'styles/portal-layout.css',
  'styles/ementas.css',
  'styles/auth-recovery.css',
];

test('Todas as páginas HTML declaram color-scheme only light para bloquear inversão automática de modo escuro no celular', () => {
  for (const relPath of HTML_PAGES) {
    const html = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.match(
      html,
      /<meta\s+name="color-scheme"\s+content="only light"\s*\/?>/i,
      `${relPath} deve declarar <meta name="color-scheme" content="only light">`
    );
    assert.match(
      html,
      /<meta\s+name="supported-color-schemes"\s+content="only light"\s*\/?>/i,
      `${relPath} deve declarar <meta name="supported-color-schemes" content="only light">`
    );
  }
});

test('Folhas de estilo e páginas com CSS inline fixam color-scheme: only light e forced-color-adjust: none', () => {
  for (const relPath of [...CSS_FILES, 'index.html', 'login.html']) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.match(content, /color-scheme:\s*only light;/i, `${relPath} deve declarar color-scheme: only light`);
    assert.match(content, /forced-color-adjust:\s*none;/i, `${relPath} deve declarar forced-color-adjust: none`);
  }
});

test('Hero do index.html define background-color escuro explícito e orbs sem filter: blur', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(
    html,
    /\.hero\s*\{[^}]*background-color:\s*var\(--navy-dark\);/s,
    '.hero deve declarar background-color: var(--navy-dark) para não ficar transparente na heurística de modo escuro'
  );
  assert.doesNotMatch(
    html,
    /\.hero-orb\s*\{[^}]*filter:\s*blur\(/s,
    '.hero-orb não deve depender de filter: blur() que quebra com círculo sólido em navegadores móveis'
  );
  assert.match(
    html,
    /\.hero-orb-1\s*\{[^}]*radial-gradient\(/s,
    '.hero-orb-1 deve usar radial-gradient suave'
  );
});
