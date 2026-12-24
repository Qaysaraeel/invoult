import { afterEach, expect, it } from 'vitest'
import { indonesian } from './dictionary'
import { dateLabel } from './format'
import { count, setLanguage, t } from './language'

afterEach(() => setLanguage('en'))

it('keeps the same placeholders in every translation', () => {
  const names = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort()
  for (const [en, id] of Object.entries(indonesian)) expect(names(id), en).toEqual(names(en))
})

it('translates texts, counts and dates, and inserts values as they are', () => {
  const texts = () => [t('Open {name}', { name: '{name} $& Tasks' }), count(1, '1 folder', '{n} folders'), count(3, '{n} records', '{n} records'), dateLabel('2026-08-05'), dateLabel(null)]
  expect(texts()).toEqual(['Open {name} $& Tasks', '1 folder', '3 records', '5 Aug 2026', 'Not set'])
  setLanguage('id')
  expect(document.documentElement.lang).toBe('id')
  expect(texts()).toEqual(['Buka {name} $& Tasks', '1 folder', '3 catatan', '5 Agu 2026', 'Belum diisi'])
})
