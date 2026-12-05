import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => {
  try {
    return readFileSync(new URL(path, import.meta.url), 'utf8')
  } catch {
    return ''
  }
}

test('AC-019: recovery uses an exact email match and an identical public response @spec:AC-019', () => {
  const auth = read('../supabase/functions/portal-auth/index.ts')
  const recoveryBlock = auth.slice(auth.indexOf('if (action === "prepare_password_recovery")'), auth.indexOf('if (action === "verify_password_reset_token")'))

  assert.match(recoveryBlock, /jsonResponse\(\{ success: true \}, \{ headers: responseCors \}\)/)
  assert.doesNotMatch(recoveryBlock, /delivered\s*:/)
  assert.match(recoveryBlock, /EdgeRuntime\.waitUntil/)
  assert.match(auth, /\.eq\("email", email\)/)
  assert.doesNotMatch(auth, /\.ilike\("email", email\)/)
})

test('AC-020: password reset consumes the token and revokes sessions in one restricted RPC @spec:AC-020', () => {
  const auth = read('../supabase/functions/portal-auth/index.ts')
  const migration = read('../supabase/migrations/20261204195850_portal_auth_atomic_tokens.sql')

  assert.match(auth, /rpc\("portal_reset_password"/)
  assert.match(migration, /update public\.portal_password_reset_tokens[\s\S]*used_at is null[\s\S]*expires_at >/i)
  assert.match(migration, /delete from public\.portal_sessions[\s\S]*user_id/i)
  assert.match(migration, /update public\.portal_password_reset_tokens[\s\S]*where user_id = v_user_id[\s\S]*used_at is null/i)
  assert.match(migration, /revoke all on function public\.portal_reset_password[\s\S]*public, anon, authenticated/i)
  assert.match(migration, /grant execute on function public\.portal_reset_password[\s\S]*service_role/i)
})

test('AC-021: login and registration expose accessible busy state and prevent duplicate submits @spec:AC-021', () => {
  const login = read('../login.html')
  assert.match(login, /aria-live="polite"/)
  assert.match(login, /aria-busy/)
  assert.match(login, /button\.disabled\s*=\s*busy/)
})
