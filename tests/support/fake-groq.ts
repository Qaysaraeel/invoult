// Test-only stand-in for the Groq API. The words in the owner's message choose the answer.
import type { Answer, Context } from '../../supabase/functions/_shared/proposal.ts'

type Body = { messages: { role: string; content: string | { type: string; text?: string }[] }[]; response_format: { json_schema: { strict: boolean } } }
type Draft = Answer['drafts'][number]

const EMPTY: Draft = {
  kind: 'task', draft_id: '', competition_id: '', innovation_id: '', name: '', organizer: '', field: '', deadline: '', registration_url: '', guidebook_url: '',
  notes: '', description: '', priority: 'Medium', requirements: [], milestones: [], check: [],
}

function answer(message: string, ws: Context, about: string): Answer {
  const find = (name: string) => ws.competitions.find((c) => c.name.startsWith(name))?.id ?? ''
  if (message.includes('hackathon')) return { reply: 'I prepared a draft for Hackathon ABC.', drafts: [{ ...EMPTY, kind: 'new_competition', name: 'Hackathon ABC', organizer: 'ABC', deadline: '2027-02-12',
    registration_url: 'https://example.com/join', guidebook_url: 'javascript:alert(1)', notes: 'Fee: Rp50.000', requirements: ['Proposal', 'Video'], check: ['The poster has no year.'],
    milestones: [{ name: 'Registration', date: '2027-01-05' }, { name: 'Final', date: '2027-02-31' }] }] }
  if (message.includes('vibeit')) return { reply: 'I prepared an update.', drafts: [{ ...EMPTY, kind: 'update_competition', competition_id: find('VibeIT'), deadline: '2026-06-30', notes: 'Venue: Hall B',
    requirements: ['Upload PDF proposal', 'Poster'], milestones: [{ name: 'Proposal submission', date: '2026-06-12' }, { name: 'Expo', date: '2026-07-07' }] }] }
  if (message.includes('by name')) return { reply: 'I prepared an update.', drafts: [{ ...EMPTY, kind: 'update_competition', name: 'traspac 2027', milestones: [{ name: 'Demo', date: '2027-03-01' }] }] }
  if (message.includes('todo')) return { reply: 'I prepared a task.', drafts: [{ ...EMPTY, name: 'Make slides', competition_id: find('Traspac'), priority: 'High', deadline: '2026-06-20' }] }
  // Ids that do not belong to the owner, as a confused model could return.
  if (message.includes('foreign')) return { reply: 'Here.', drafts: [
    { ...EMPTY, kind: 'update_competition', competition_id: '00000000-0000-4000-8000-000000000000', notes: 'x' }, { ...EMPTY, name: 'T', innovation_id: '00000000-0000-4000-8000-000000000000', draft_id: '00000000-0000-4000-8000-000000000000' }] }
  if (message.includes('fix')) return { reply: 'I corrected the draft.', drafts: ws.drafts.map((d) => ({ ...EMPTY, ...d.proposal, draft_id: d.id, deadline: '2027-02-14' })) }
  return { reply: about, drafts: [] }
}

export function fakeGroq({ messages, response_format }: Body): { status: number; data: unknown } {
  if (messages[0]?.role !== 'system' || !response_format.json_schema.strict) return { status: 400, data: { error: { message: 'Bad request' } } }
  const last = messages.at(-1)!.content
  if (typeof last === 'string') {
    const { finished_last_7_days: done, items } = JSON.parse(/<week>([\s\S]*)<\/week>/.exec(last)![1]!) as { finished_last_7_days: string[]; items: { name: string }[] }
    if (last.includes('overload')) return { status: 429, data: { error: { message: 'Rate limit reached' } } }
    // Numbers that are in no name, an item twice and an item that does not exist, as a confused model could return.
    const weekly = { summary: `Finished: ${done.join(', ') || 'nothing'}. You still have 99 things to do. Start with ${items[0]?.name ?? 'something new'}.`,
      focus: [{ n: 1, why: 'It is already late.' }, { n: 1, why: 'Again.' }, { n: 99, why: 'Nothing.' }, { n: 2, why: 'Due in 41 days.' }] }
    return { status: 200, data: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(weekly) } }] } }
  }
  const content = last as { type: string; text?: string }[]
  const text = content.find((c) => c.type === 'text')!.text!
  const message = /<message>([\s\S]*)<\/message>/.exec(text)![1]!.toLowerCase()
  const workspace = JSON.parse(/<workspace>([\s\S]*?)<\/workspace>/.exec(text)![1]!) as Context
  if (message.includes('overload')) return { status: 429, data: { error: { message: 'Rate limit reached' } } }
  if (message.includes('enormous')) return { status: 413, data: { error: { message: 'Request too large' } } }
  const about = `Image: ${content.some((c) => c.type === 'image_url')}. Earlier: ${messages.length - 2}. Competitions: ${workspace.competitions.map((c) => c.name).join(', ')}.`
  const cut = message.includes('cut off')
  return { status: 200, data: { choices: [{ finish_reason: cut ? 'length' : 'stop', message: { role: 'assistant', content: cut ? '{"reply":' : JSON.stringify(answer(message, workspace, about)) } }] } }
}
