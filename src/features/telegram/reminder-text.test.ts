import { expect, it } from 'vitest'
import { reminderText, todayWib, type Target } from '../../../supabase/functions/_shared/reminder-text'

const empty: Target = { owner: 'o', chat: 1, language: 'id', competitions: [], entries: [], milestones: [], tasks: [] }
const target: Target = {
  ...empty,
  competitions: [
    { id: 'a', name: 'Lomba A', deadline: '2027-01-09', status: 'Preparing' }, { id: 'b', name: 'Lomba B', deadline: '2027-01-09', status: 'Submitted' },
    { id: 'c', name: 'Lomba C', deadline: '2027-01-09', status: 'Lost' }],
  entries: [{ id: 'e', competition_id: 'a', name: 'Loyalin', deadline_override: '2027-01-08', status: 'Preparing' }],
  milestones: [{ id: 'm', competition_id: 'b', name: 'Technical meeting', milestone_date: '2027-01-15' }, { id: 'n', competition_id: 'c', name: 'Final', milestone_date: '2027-01-09' }],
  tasks: [{ id: 't', name: 'Buat slide', deadline: '2027-01-11', status: 'To Do' }, { id: 'u', name: 'Telat', deadline: '2027-01-01', status: 'To Do' }],
}

it('lists only what is due today, tomorrow and in 7 days', () => {
  expect(reminderText(target, '2027-01-08')).toBe(`Pengingat Invoult · Jumat, 8 Jan 2027

HARI INI
• Lomba A · Loyalin: tenggat karya

BESOK
• Lomba A: tenggat lomba

7 HARI LAGI
• Lomba B: Technical meeting`)
  expect(reminderText(target, '2027-01-05')).toBe('')
})

it('shows the whole week in a sample, in the language of the account, and answers when there is nothing', () => {
  const text = reminderText({ ...target, language: 'en' }, '2027-01-08', true)
  expect(text).toContain('IN 3 DAYS\n• Buat slide: task')
  expect(text).not.toContain('Telat')
  expect(reminderText(empty, '2027-01-08', true)).toContain('Tidak ada tenggat dalam 7 hari ke depan.')
})

it('stays within the length Telegram accepts', () => {
  const name = '😀'.repeat(200)
  const many = { ...target, competitions: [{ ...target.competitions[0]!, name }], entries: Array.from({ length: 50 }, (_, i) => ({ ...target.entries[0]!, id: `e${i}`, name })) }
  const text = reminderText(many, '2027-01-08')
  expect(text.length).toBeLessThan(4096 * 2)
  expect([...text].length).toBeLessThan(4096)
  expect(text).toContain('dan 31 lainnya di Invoult')
})

it('changes day at midnight in Indonesia', () => {
  expect([todayWib(new Date('2026-12-31T16:59:00Z')), todayWib(new Date('2026-12-31T17:00:00Z'))]).toEqual(['2026-12-31', '2027-01-01'])
})
