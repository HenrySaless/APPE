import test from 'node:test'
import assert from 'node:assert/strict'
import { buildGoogleCalendarUrl } from '../supabase/functions/_shared/google-calendar.ts'

test('AC-017: Google Calendar receives the course day in day/month order @spec:AC-017', () => {
  const url = new URL(buildGoogleCalendarUrl({
    title: 'Teste',
    data: '07/05/2026, 08:00',
    label: '07 de Maio de 2026',
    modalidade: 'presencial',
  }))

  assert.equal(url.searchParams.get('dates'), '20260507/20260508')
})
