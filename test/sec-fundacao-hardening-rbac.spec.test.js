const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function createFakeDom() {
  class FakeNode {
    constructor(tag, isText = false, text = '') {
      this.tagName = tag ? tag.toUpperCase() : '#text';
      this.isText = isText;
      this._text = text;
      this.children = [];
      this.attrs = {};
      this.dataset = {};
      this.style = {};
      this.listeners = {};
      this.parentNode = null;
      this.className = '';
      this.id = '';
      this.disabled = false;
    }

    get firstChild() {
      return this.children[0] || null;
    }

    set textContent(val) {
      this._text = val == null ? '' : String(val);
      this.children = [];
    }

    get textContent() {
      if (this.isText) return this._text;
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join('');
    }

    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    }

    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }

    setAttribute(key, value) {
      this.attrs[key] = String(value);
    }

    getAttribute(key) {
      return this.attrs[key] ?? null;
    }

    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    }

    querySelector(selector) {
      if (selector === '[data-admin-nav="true"]') {
        return this.children.find((c) => c.dataset?.adminNav === 'true') || null;
      }
      return null;
    }
  }

  return {
    createElement(tag) {
      return new FakeNode(tag);
    },
    createElementNS(_ns, tag) {
      return new FakeNode(tag);
    },
    createTextNode(text) {
      return new FakeNode(null, true, String(text));
    },
  };
}

// US-001 — Proteção de funções privilegiadas e acesso ao banco
test('AC-001: Revogação de execução pública em funções SECURITY DEFINER @spec:AC-001', () => {
  const migration = readText('supabase/migrations/202606010001_portal_security_rbac_audit.sql');

  assert.match(
    migration,
    /revoke all on function public\.portal_attempt_course_enrollment\([\s\S]*?\)\s+from public,\s*anon,\s*authenticated;/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.portal_attempt_course_enrollment\([\s\S]*?\)\s+to service_role;/i,
  );
  assert.match(
    migration,
    /revoke all on function public\.portal_check_rate_limit\([\s\S]*?\)\s+from public,\s*anon,\s*authenticated;/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.portal_check_rate_limit\([\s\S]*?\)\s+to service_role;/i,
  );
});

// US-001 — Proteção de funções privilegiadas e acesso ao banco
test('AC-002: RLS restritiva e privilégios mínimos em todas as tabelas do portal @spec:AC-002', () => {
  const migrations = fs
    .readdirSync(path.join(ROOT, 'supabase/migrations'))
    .filter((file) => file.endsWith('.sql'))
    .map((file) => readText(path.join('supabase/migrations', file)))
    .join('\n');

  const expectedTables = [
    'portal_users',
    'portal_sessions',
    'course_enrollments',
    'portal_courses',
    'portal_password_reset_tokens',
    'portal_user_roles',
    'portal_audit_logs',
    'portal_rate_limits',
  ];

  for (const table of expectedTables) {
    assert.match(migrations, new RegExp(`alter table public\\.${table} enable row level security;`, 'i'));
    assert.match(migrations, new RegExp(`revoke all on public\\.${table} from anon, authenticated;`, 'i'));
    assert.match(
      migrations,
      new RegExp(`create policy ${table}_no_direct_access\\s+on public\\.${table}\\s+as restrictive\\s+for all\\s+to anon, authenticated\\s+using \\(false\\)\\s+with check \\(false\\);`, 'i'),
    );
  }
});

// US-002 — Controle de acesso por papéis persistidos e estado da conta
test('AC-003: Autorização administrativa validada contra papéis do banco @spec:AC-003', async () => {
  const { resolveEffectiveRoles, requireAdmin } = await import('../supabase/functions/_shared/auth.ts');

  const studentOnly = resolveEffectiveRoles({
    dbRoles: ['student'],
    userEmail: 'aluno@appe.local',
    adminEmailsFallback: ['admin@appe.local'],
    hasAnyDbAdmins: true,
  });
  assert.equal(studentOnly.isAdmin, false);
  assert.deepEqual(studentOnly.roles, ['student']);

  // Mesmo se PORTAL_ADMIN_EMAILS tiver um e-mail, se ja existem admins em portal_user_roles o fallback nao concede admin
  const fallbackBlockedWhenDbHasAdmins = resolveEffectiveRoles({
    dbRoles: ['student'],
    userEmail: 'admin@appe.local',
    adminEmailsFallback: ['admin@appe.local'],
    hasAnyDbAdmins: true,
  });
  assert.equal(fallbackBlockedWhenDbHasAdmins.isAdmin, false);

  const dbAdmin = resolveEffectiveRoles({
    dbRoles: ['student', 'admin'],
    userEmail: 'qualquer@appe.local',
    adminEmailsFallback: [],
    hasAnyDbAdmins: true,
  });
  assert.equal(dbAdmin.isAdmin, true);

  // Mock de client com usuario aluno autenticado chamando requireAdmin -> 403
  const fakeClient = {
    from(table) {
      if (table === 'portal_sessions') {
        return {
          select() { return this; },
          eq() { return this; },
          gt() { return this; },
          async maybeSingle() {
            return {
              data: {
                id: 'sess-1',
                expires_at: '2099-01-01T00:00:00Z',
                portal_users: {
                  id: 'user-1',
                  nome_completo: 'Aluno Teste',
                  email: 'aluno@appe.local',
                  numero: '81999990000',
                  matricula: '123456789/01',
                  metodo_login: 'senha',
                  account_status: 'active',
                },
              },
              error: null,
            };
          },
        };
      }
      if (table === 'portal_user_roles') {
        return {
          select(_cols, opts) {
            this._head = Boolean(opts?.head);
            return this;
          },
          eq() { return this; },
          is() {
            if (this._head) {
              return Promise.resolve({ count: 1, error: null });
            }
            return Promise.resolve({ data: [{ role_key: 'student' }], error: null });
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const req = new Request('https://appe.app.br/functions/v1/portal-auth', {
    method: 'POST',
    headers: { 'x-portal-session': 'token-aluno' },
  });

  const adminCheck = await requireAdmin(req, fakeClient, { Vary: 'Origin' });
  assert.ok(adminCheck.errorResponse);
  assert.equal(adminCheck.errorResponse.status, 403);
  const body = await adminCheck.errorResponse.json();
  assert.match(body.error, /administradores/i);
});

// US-002 — Controle de acesso por papéis persistidos e estado da conta
test('AC-004: Contas suspensas ou anonimizadas são bloqueadas no backend @spec:AC-004', async () => {
  const { isAccountActive, requireSession } = await import('../supabase/functions/_shared/auth.ts');

  assert.equal(isAccountActive({ account_status: 'active' }), true);
  assert.equal(isAccountActive({ account_status: 'suspended' }), false);
  assert.equal(isAccountActive({ account_status: 'anonymized' }), false);

  const suspendedClient = {
    from(table) {
      if (table === 'portal_sessions') {
        return {
          select() { return this; },
          eq() { return this; },
          gt() { return this; },
          async maybeSingle() {
            return {
              data: {
                id: 'sess-susp',
                expires_at: '2099-01-01T00:00:00Z',
                portal_users: {
                  id: 'user-susp',
                  nome_completo: 'Suspenso',
                  email: 'susp@appe.local',
                  numero: '81999990000',
                  matricula: '123456789/01',
                  metodo_login: 'senha',
                  account_status: 'suspended',
                },
              },
              error: null,
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  const req = new Request('https://appe.app.br/functions/v1/portal-enroll', {
    method: 'POST',
    headers: { 'x-portal-session': 'token-suspenso' },
  });

  const res = await requireSession(req, suspendedClient, {});
  assert.equal(res.session, null);
  assert.ok(res.errorResponse);
  assert.equal(res.errorResponse.status, 403);
});

// US-002 — Controle de acesso por papéis persistidos e estado da conta
test('AC-005: Header global exibe Painel do administrador apenas após confirmação do servidor @spec:AC-005', async () => {
  const { syncAdminNavLink } = await import('../lib/dom.js');
  const fakeDoc = createFakeDom();
  const nav = fakeDoc.createElement('div');

  // Visitante / aluno comum: oculto
  assert.equal(syncAdminNavLink(nav, false, 'admin.html', fakeDoc), null);
  assert.equal(nav.children.length, 0);

  // Admin confirmado: exibe link
  const link = syncAdminNavLink(nav, true, 'admin.html', fakeDoc);
  assert.ok(link);
  assert.equal(link.textContent, 'Painel do administrador');
  assert.equal(link.getAttribute('href'), 'admin.html');

  // Revogado / logout: remove link
  syncAdminNavLink(nav, false, 'admin.html', fakeDoc);
  assert.equal(nav.children.length, 0);

  // Verifica presenca nas paginas HTML
  for (const page of ['index.html', 'dashboard.html', 'profile.html']) {
    const html = readText(page);
    assert.match(html, /Painel do administrador/);
  }
});

// US-003 — Auditoria, rate limiting, CORS e CSP
test('AC-006: Ações administrativas registram auditoria sem dados secretos @spec:AC-006', async () => {
  const { buildAuditRow, recordAuditLog } = await import('../supabase/functions/_shared/audit.ts');

  const row = buildAuditRow({
    actorUserId: 'admin-1',
    actorRole: 'admin',
    action: 'course_created',
    entityType: 'portal_course',
    entityId: 'course-1',
    requestId: 'req-123',
    beforeData: { password_hash: 'secret', session_token_hash: 'tok', title: 'Antigo' },
    afterData: { title: 'Novo', apiKey: 'leak', token: 'abc' },
  });

  assert.equal(row.before_data.title, 'Antigo');
  assert.equal('password_hash' in row.before_data, false);
  assert.equal('session_token_hash' in row.before_data, false);
  assert.equal(row.after_data.title, 'Novo');
  assert.equal('apiKey' in row.after_data, false);
  assert.equal('token' in row.after_data, false);

  const inserted = [];
  const mockClient = {
    from(table) {
      assert.equal(table, 'portal_audit_logs');
      return {
        async insert(payload) {
          inserted.push(payload);
          return { error: null };
        },
      };
    },
  };

  await recordAuditLog(mockClient, {
    actorUserId: 'admin-1',
    actorRole: 'admin',
    action: 'course_status_updated',
    entityType: 'portal_course',
    entityId: 'course-1',
    requestId: 'req-456',
  });

  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].action, 'course_status_updated');
  assert.equal(inserted[0].request_id, 'req-456');
});

// US-003 — Auditoria, rate limiting, CORS e CSP
test('AC-007: Rate limiting bloqueia excesso de tentativas em endpoints sensíveis @spec:AC-007', async () => {
  const { checkRateLimit, buildRateLimitResponse, buildRateLimitBucketKey } = await import(
    '../supabase/functions/_shared/rate-limit.ts'
  );

  const bucket = await buildRateLimitBucketKey('login_matricula', '123456789/01');
  assert.ok(bucket.startsWith('login_matricula:'));
  assert.equal(bucket.includes('123456789/01'), false);

  let callCount = 0;
  const mockRpcClient = {
    rpc(fn, args) {
      assert.equal(fn, 'portal_check_rate_limit');
      assert.ok(args.p_bucket_key.startsWith('login_matricula:'));
      callCount += 1;
      return {
        async single() {
          if (callCount <= 2) {
            return { data: { allowed: true, remaining: 2 - callCount, retry_after_seconds: 0 }, error: null };
          }
          return { data: { allowed: false, remaining: 0, retry_after_seconds: 300 }, error: null };
        },
      };
    },
  };

  const cfg = { scope: 'login_matricula', windowSeconds: 300, maxAttempts: 2, blockSeconds: 300 };
  assert.equal((await checkRateLimit(mockRpcClient, '123456789/01', cfg)).allowed, true);
  assert.equal((await checkRateLimit(mockRpcClient, '123456789/01', cfg)).allowed, true);
  const blocked = await checkRateLimit(mockRpcClient, '123456789/01', cfg);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 300);

  const resp = buildRateLimitResponse(blocked.retryAfterSeconds, { Vary: 'Origin' });
  assert.equal(resp.status, 429);
  assert.equal(resp.headers.get('Retry-After'), '300');
});

// US-003 — Auditoria, rate limiting, CORS e CSP
test('AC-008: CORS por allowlist exata e cabeçalho CSP configurado @spec:AC-008', async () => {
  const { buildCorsHeaders, handleCors, parseAllowedOrigins } = await import(
    '../supabase/functions/_shared/cors.ts'
  );

  const allowed = parseAllowedOrigins('https://appe.app.br, http://localhost:3000');
  assert.deepEqual(allowed, ['https://appe.app.br', 'http://localhost:3000']);

  const okReq = new Request('https://example.supabase.co/functions/v1/portal-auth', {
    method: 'POST',
    headers: { Origin: 'https://appe.app.br' },
  });
  assert.equal(buildCorsHeaders(okReq, allowed)['Access-Control-Allow-Origin'], 'https://appe.app.br');

  // Substring trick must fail
  const evilReq = new Request('https://example.supabase.co/functions/v1/portal-auth', {
    method: 'OPTIONS',
    headers: { Origin: 'https://appe.app.br.evil.com' },
  });
  assert.equal(buildCorsHeaders(evilReq, allowed)['Access-Control-Allow-Origin'], undefined);
  const preflight = handleCors(evilReq, allowed);
  assert.ok(preflight);
  assert.equal(preflight.status, 403);

  const vercel = JSON.parse(readText('vercel.json'));
  const headers = vercel.headers[0].headers;
  const cspHeader = headers.find((h) => h.key === 'Content-Security-Policy-Report-Only');
  assert.ok(cspHeader, 'Content-Security-Policy-Report-Only ausente em vercel.json');
  assert.match(cspHeader.value, /default-src 'self'/);

  const configToml = readText('supabase/config.toml');
  assert.match(configToml, /\[functions\.portal-enroll\]\s*verify_jwt\s*=\s*false/);
});

// US-004 — Renderização segura sem DOM XSS e catálogo consistente
test('AC-009: Renderização DOM segura sem innerHTML nem onclick inline @spec:AC-009', async () => {
  const { el } = await import('../lib/dom.js');
  const fakeDoc = createFakeDom();

  const xssTitle = `<img src=x onerror=alert(1)>';alert(1);//`;
  const node = el('div', { className: 'course-title', text: xssTitle }, [], fakeDoc);
  assert.equal(node.textContent, xssTitle);
  assert.equal(node.children.length, 0);

  assert.throws(() => el('a', { href: 'javascript:alert(1)' }, [], fakeDoc), /URL insegura/);

  for (const page of ['index.html', 'dashboard.html', 'admin.html']) {
    const html = readText(page);
    assert.equal(/\.innerHTML\s*=/.test(html), false, `${page} ainda usa innerHTML`);
    assert.equal(/\sonclick\s*=/.test(html), false, `${page} ainda usa onclick inline`);
  }
});

// US-004 — Renderização segura sem DOM XSS e catálogo consistente
test('AC-010: Classificação de mês e filtro Jun+ consistentes em America/Recife @spec:AC-010', async () => {
  const {
    getRecifeDateParts,
    filterCoursesByMonthAndYear,
  } = await import('../lib/date-utils.js');

  // 2026-06-01T01:00:00Z = 31/05/2026 22:00 em America/Recife (-03:00)
  const parts = getRecifeDateParts('2026-06-01T01:00:00Z');
  assert.equal(parts.year, 2026);
  assert.equal(parts.monthKey, 'maio');
  assert.equal(parts.day, 31);

  const courses = [
    { id: '1', startsAt: '2026-06-01T01:00:00Z', month: 'maio', year: 2026 },
    { id: '2', startsAt: '2026-06-15T11:00:00Z', month: 'junho', year: 2026 },
    { id: '3', startsAt: '2027-07-10T11:00:00Z', month: 'julho', year: 2027 },
  ];

  const jun2026 = filterCoursesByMonthAndYear(courses, 'junho', 2026);
  assert.deepEqual(jun2026.map((c) => c.id), ['2']);
});

// US-004 — Renderização segura sem DOM XSS e catálogo consistente
test('AC-011: Catálogo sinaliza indisponibilidade real sem permitir inscrição por fallback estático @spec:AC-011', () => {
  const indexHtml = readText('index.html');

  assert.equal(indexHtml.includes('usando fallback local'), false);
  assert.match(indexHtml, /catalogUnavailable\s*=\s*true/);
  assert.match(indexHtml, /Catálogo temporariamente indisponível/);
  assert.match(indexHtml, /Tentar novamente/);
  assert.match(indexHtml, /if\s*\(\s*catalogUnavailable\s*\|\|\s*!course\?\.id\s*\)/);
});

// US-004 — Renderização segura sem DOM XSS e catálogo consistente
test('AC-012: Unificação de cliente HTTP/sessão e limpeza estrutural do index.html @spec:AC-012', () => {
  const indexHtml = readText('index.html');

  assert.match(indexHtml, /from\s+["']\.\/lib\/portal-auth\.js["']/);
  assert.match(indexHtml, /from\s+["']\.\/lib\/portal-session\.js["']/);
  assert.equal(/function\s+getStoredSession\s*\(/.test(indexHtml), false);
  assert.equal(/function\s+callPortalFunction\s*\(/.test(indexHtml), false);
  assert.match(indexHtml, /<div class="nav-brand">/);
  assert.equal(indexHtml.includes('href="#presenciais"'), false);
  assert.equal(indexHtml.includes('data:image/png;base64,'), false);
});

// P-003 [DEVE] — Funções privilegiadas e dados privados protegidos no banco
test('P-003: Funções privilegiadas e dados privados protegidos no banco @principle:P-003', () => {
  const portalAuth = readText('supabase/functions/portal-auth/index.ts');
  const portalEnroll = readText('supabase/functions/portal-enroll/index.ts');

  assert.match(portalAuth, /requireAdmin\(/);
  assert.match(portalAuth, /requireSession\(/);
  assert.match(portalEnroll, /requireSession\(/);
  assert.equal(portalAuth.includes('PORTAL_ADMIN_EMAILS'), false, 'PORTAL_ADMIN_EMAILS deve ficar centralizado apenas em _shared/auth.ts');
});

// P-004 [DEVE] — Dados pessoais nunca em log nem HTML inseguro
test('P-004: Dados pessoais nunca em log nem HTML inseguro @principle:P-004', () => {
  const files = ['index.html', 'dashboard.html', 'profile.html', 'admin.html', 'lib/dom.js'];
  for (const file of files) {
    const content = readText(file);
    assert.equal(/\.innerHTML\s*=/.test(content), false, `${file} nao pode usar innerHTML`);
    assert.equal(/\sonclick\s*=/.test(content), false, `${file} nao pode usar onclick inline`);
  }
});
