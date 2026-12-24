import { createHash } from 'node:crypto'

export const FAKE_PORT = 5198
export const FAKE_REMINDER_SECRET = 'fake-reminder-secret'
/** Accepted only by tests/support/fake-supabase.ts. */
export const TEST_PASSWORD = 'local-test-only'

/** The UUID that fixture record `id` (for example "f1") gets for one test user. */
export function fixtureId(email: string, id: string) {
  const h = createHash('md5').update(`${email}/${id}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`
}
