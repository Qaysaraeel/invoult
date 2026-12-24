import { expect, it } from 'vitest'
import type { ChatDraft, ChatMessage } from '../../data/types'
import { chatGroup, latestDrafts } from './chat-context'

it('groups chats by the local day they were last used', () => {
  const now = new Date(2026, 11, 24, 0, 30)
  const group = (...date: [number, number, number, number, number]) => chatGroup(new Date(...date).toISOString(), now)
  expect(group(2026, 11, 24, 0, 1)).toBe('today')
  // A device clock that runs behind.
  expect(group(2026, 11, 25, 0, 0)).toBe('today')
  expect(group(2026, 11, 23, 23, 59)).toBe('yesterday')
  expect(group(2026, 11, 17, 0, 0)).toBe('week')
  expect(group(2026, 11, 16, 23, 59)).toEqual(new Date(2026, 11))
})

it('shows a corrected draft only under the last answer', () => {
  const message = (id: number, ...drafts: string[]) => ({ id, drafts: drafts.map((d) => ({ id: d }) as ChatDraft) }) as ChatMessage
  expect(latestDrafts([message(1, 'a', 'b'), message(2, 'a')]).map((m) => m.drafts.map((d) => d.id))).toEqual([['b'], ['a']])
})
