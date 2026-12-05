import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

let validateNewPassword = null
try {
  ({ validateNewPassword } = await import('../supabase/functions/_shared/password-policy.ts'))
} catch {
  // Keep the RED failure as an assertion about the missing contract.
}

test('AC-018: new passwords enforce 8–128 literal characters without trimming @spec:AC-018', () => {
  assert.equal(typeof validateNewPassword, 'function')
  assert.equal(validateNewPassword('12345678'), true)
  assert.equal(validateNewPassword(' 123456 '), true)
  assert.equal(validateNewPassword('1234567'), false)
  assert.equal(validateNewPassword('x'.repeat(129)), false)

  const auth = readFileSync(new URL('../supabase/functions/portal-auth/index.ts', import.meta.url), 'utf8')
  const recovery = readFileSync(new URL('../lib/password-recovery.js', import.meta.url), 'utf8')
  const login = readFileSync(new URL('../login.html', import.meta.url), 'utf8')
  assert.match(auth, /validateNewPassword\(payload\.password\)/)
  assert.match(auth, /typeof body\.password === "string" \? body\.password : ""/)
  assert.match(recovery, /MIN_PASSWORD_LENGTH = 8/)
  assert.match(recovery, /MAX_PASSWORD_LENGTH = 128/)
  assert.doesNotMatch(login, /id="login-password"[^>]*(?:minlength|maxlength)/)
  assert.match(login, /id="register-password"[^>]*minlength="8"[^>]*maxlength="128"/)
  assert.match(login, /Use pelo menos 8 caracteres\./)
  assert.doesNotMatch(login, /passwordInput\.value\.trim\(\)/)
})
