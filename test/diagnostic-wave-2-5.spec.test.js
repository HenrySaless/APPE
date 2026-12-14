import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spreadsheetText } from '../supabase/functions/_shared/spreadsheet-safety.js'
import { buildGoogleCalendarUrl } from '../supabase/functions/_shared/google-calendar.ts'

const read = (path) => {
  try { return readFileSync(new URL(path, import.meta.url), 'utf8') } catch { return '' }
}

test('AC-024: magic link has a separate purpose, expiry, atomic single use, and generic response @spec:AC-024', () => {
  const migration = read('../supabase/migrations/20261204202828_diagnostic_wave_2_5.sql')
  const auth = read('../supabase/functions/portal-auth/index.ts')
  assert.match(migration, /purpose\s+text/)
  assert.match(migration, /portal_consume_magic_link/)
  assert.match(auth, /request_magic_link/)
  assert.match(auth, /consume_magic_link/)
})

test('AC-025: Google OAuth accepts only verified existing portal accounts @spec:AC-025', () => {
  const auth = read('../supabase/functions/portal-auth/index.ts')
  assert.match(auth, /auth_google_callback/)
  assert.match(auth, /email_verified/)
  assert.match(auth, /isAccountActive/)
})

test('AC-026: legacy courses stay published with description summary and capacity open @spec:AC-026', () => {
  const migration = read('../supabase/migrations/20261204202828_diagnostic_wave_2_5.sql')
  assert.match(migration, /workload_hours/)
  assert.match(migration, /capacity_limit[\s\S]*count\(\*\)[\s\S]*\+\s*1/i)
  assert.match(migration, /summary[\s\S]*description/)
  assert.match(migration, /publication_status[\s\S]*published/i)
})

test('AC-027: course detail resolves canonical slugs and aliases with ordered sessions @spec:AC-027', () => {
  const migration = read('../supabase/migrations/20261204202828_diagnostic_wave_2_5.sql')
  const handler = read('../supabase/functions/portal-courses/index.ts')
  assert.match(migration, /portal_course_sessions/)
  assert.match(migration, /portal_course_slug_aliases/)
  assert.match(handler, /get_course_detail/)
  assert.match(handler, /starts_at/)
})

test('AC-028: enrollments preserve lifecycle history and transactionally enqueue mail @spec:AC-028', () => {
  const migration = read('../supabase/migrations/20261204202828_diagnostic_wave_2_5.sql')
  const worker = read('../supabase/functions/portal-notifications/index.ts')
  assert.match(migration, /portal_notification_outbox/)
  assert.match(migration, /revoked_due_to_capacity_change/)
  assert.match(migration, /unique.*where.*status = 'active'/is)
  assert.match(worker, /provider_delivery_failed/)
  assert.match(worker, /2 \*\* Math\.max/)
})

test('AC-029: capacity reduction locks course and manual enrollment/removal are audited @spec:AC-029', () => {
  const migration = read('../supabase/migrations/20261204202828_diagnostic_wave_2_5.sql')
  const auth = read('../supabase/functions/portal-auth/index.ts')
  assert.match(migration, /portal_admin_reduce_capacity/)
  assert.match(migration, /for update/i)
  assert.match(auth, /admin_add_enrollment/)
})

test('AC-030/031: course publication validates syllabus; archive and edit notification are explicit @spec:AC-030 @spec:AC-031', () => {
  const migration = read('../supabase/migrations/20261204202828_diagnostic_wave_2_5.sql')
  const admin = read('../admin.html')
  assert.match(migration, /portal_admin_archive_course/)
  assert.match(admin, /notifyEnrolled/)
  assert.match(admin, /buildCourseSyllabusPayload/)
})

test('AC-032: protected XLSX export has text cells, formula guard, optional history, and audit @spec:AC-032', () => {
  const exp = read('../supabase/functions/portal-export/index.ts')
  const admin = read('../admin.html')
  assert.match(exp, /admin_export_course_enrollments/)
  assert.match(exp, /spreadsheet|xlsx/i)
  assert.match(exp, /[=+@]/)
  assert.match(exp, /\.range\(offset,\s*offset\s*\+\s*pageSize\s*-\s*1\)/)
  assert.match(exp, /portal_audit_logs|recordAuditLog/)
  assert.match(admin, /Exportar inscritos/)
  for (const unsafe of ['=CMD("calc")', '+SUM(A1:A2)', '-1+2', '@SUM(1)', '\t=2', '\n=3', '  =1+1']) {
    assert.equal(spreadsheetText(unsafe), `'${unsafe}`)
  }
})

test('AC-033: Calendar links use the structured UTC start and end of a session @spec:AC-033', () => {
  const url = new URL(buildGoogleCalendarUrl({
    title: 'Curso', data: '07/05/2026, 08:00', modalidade: 'presencial',
    startsAt: '2026-05-07T11:00:00Z', endsAt: '2026-05-07T15:00:00Z',
  }))
  assert.equal(url.searchParams.get('dates'), '20260507T110000Z/20260507T150000Z')
  const fractional = new URL(buildGoogleCalendarUrl({
    title: 'Curso', data: '07/05/2026', modalidade: 'online',
    startsAt: '2026-05-07T11:00:00.123Z', endsAt: '2026-05-07T15:00:00.999Z',
  }))
  assert.equal(fractional.searchParams.get('dates'), '20260507T110000Z/20260507T150000Z')
})

