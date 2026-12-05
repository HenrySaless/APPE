import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => {
  try { return readFileSync(new URL(path, import.meta.url), 'utf8') } catch { return '' }
}

test('AC-022: admin search is paginated and selects an operational allowlist @spec:AC-022', () => {
  const auth = read('../supabase/functions/portal-auth/index.ts')
  const migration = read('../supabase/migrations/20261204201008_admin_user_anonymization.sql')
  assert.match(auth, /admin_search_users/)
  assert.match(auth, /Math\.min\([^\n]*50/)
  assert.doesNotMatch(auth, /admin_search_users[\s\S]{0,1000}password_hash/)
  assert.match(migration, /portal_admin_search_users/)
  assert.match(migration, /least\(50/)
})

test('AC-023: anonymization requires external attestation, preserves enrollments, and purges auth data after 30 days @spec:AC-023', () => {
  const auth = read('../supabase/functions/portal-auth/index.ts')
  const migration = read('../supabase/migrations/20261204201008_admin_user_anonymization.sql')
  assert.match(auth, /admin_anonymize_user/)
  assert.match(auth, /identityVerified/)
  assert.match(auth, /verificationRef/)
  assert.match(migration, /p_identity_verified is distinct from true/i)
  assert.match(migration, /purge_after[\s\S]*interval '30 days'/i)
  assert.match(migration, /cron\.schedule/)
  assert.match(migration, /revoke all on function public\.portal_anonymize_user[\s\S]*public, anon, authenticated/i)
  assert.doesNotMatch(migration, /delete from public\.course_enrollments|delete from course_enrollments/i)
})
