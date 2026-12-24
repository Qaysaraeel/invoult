import { expect, it } from 'vitest'
import { honest, weeklyText, weekOf, type WeeklyTarget } from '../../../supabase/functions/_shared/weekly'
import { defaultWidgets, readPrefs } from '../../data/prefs'

const target: WeeklyTarget = {
  owner: 'o', chat: null, language: 'id', entries: [], milestones: [], done: ['Riset'],
  competitions: [{ id: 'c', name: 'Traspac 2027', deadline: '2027-01-09', status: 'Preparing' }],
  tasks: [{ id: 't', name: 'Buat slide', deadline: '2027-01-01', status: 'To Do', priority: 'High' }, { id: 'u', name: 'Nanti', deadline: '2027-03-01', status: 'To Do', priority: 'Low' }],
}

it('counts and lists by code, and keeps only what the AI may add', () => {
  const week = weekOf(target, '2027-01-04')!
  expect(week.input.items).toEqual([
    { n: 1, what: 'task', name: 'Buat slide', when: 'late', priority: 'High' }, { n: 2, what: 'submission deadline', name: 'Traspac 2027', when: 'this week', priority: undefined }])
  const { facts, text } = week.read({ summary: 'Riset selesai. Ada 5 tugas lagi. Traspac 2027 sudah dekat.', focus: [{ n: 2, why: 'Tenggat dekat.' }, { n: 2, why: 'x' }, { n: 0, why: 'x' }, { n: 9, why: 'x' }, { n: 1, why: 'Lewat 3 hari.' }] })
  expect(text).toBe('Riset selesai. Traspac 2027 sudah dekat.')
  expect(facts).toEqual({ done: 1, late: 1, next: 1, focus: [
    { kind: 'contest', id: 'c', name: 'Traspac 2027', date: '2027-01-09', why: 'Tenggat dekat.' }, { kind: 'task', id: 't', name: 'Buat slide', date: '2027-01-01', why: '' }] })
  expect(weeklyText(target, facts, text)).toBe(`Ringkasan mingguan Invoult

Riset selesai. Traspac 2027 sudah dekat.

Selesai: 1 · Terlambat: 1 · 7 hari ke depan: 1

FOKUS
• Traspac 2027 (9 Jan): Tenggat dekat.
• Buat slide (1 Jan)`)
  expect(week.read({ summary: 'Ada 5 tugas.', focus: [] }).text).toBe('Berikut keadaan persiapan Anda minggu ini.')
})

it('has nothing to say about an empty week', () => {
  expect(weekOf({ ...target, done: [], competitions: [], tasks: [] }, '2027-01-04')).toBeNull()
  expect(weekOf({ ...target, competitions: [], tasks: [] }, '2027-01-04')).not.toBeNull()
})

it('removes sentences with numbers from nowhere', () => {
  expect(honest('Lomba 2027 dekat! Versi 1.5 siap? Mulai sekarang', ['Lomba 2027'])).toBe('Lomba 2027 dekat! Mulai sekarang')
})

it('shows a new widget at its default place in a saved layout', () => {
  const saved = defaultWidgets.filter((w) => w.key !== 'weekly').toReversed()
  expect(readPrefs({ widgets: saved }).widgets.map((w) => w.key).slice(-3)).toEqual(['folders', 'stats', 'weekly'])
})
