import { expect, it } from 'vitest'
import { draftText, textOf } from '../../../supabase/functions/_shared/telegram-capture'
import type { Proposal } from '../../../supabase/functions/_shared/proposal'

const proposal: Proposal = {
  kind: 'update_competition', competition_id: 'c', innovation_id: '', name: '', organizer: '', field: '', deadline: '2027-01-06', old_deadline: '2027-01-17', registration_url: '',
  guidebook_url: '', notes: 'Lokasi: Bogor', description: '', priority: 'Medium', requirements: [], milestones: [], check: ['Tahun ditebak', 'Tanggal tidak terbaca: Final'],
}
const draft = { id: 'd', status: 'ready' as const, version: '1', proposal, target: 'Traspac 2027' }

it('shows an update with the old and the new deadline', () => {
  expect(draftText(draft, 'id')).toBe('UBAH LOMBA\nTraspac 2027\n\nTenggat: 17 Jan 2027 → 6 Jan 2027\n\nDitambahkan ke catatan\nLokasi: Bogor\n\nTanggal tidak terbaca: Final')
  expect(draftText({ ...draft, status: 'saved' }, 'id')).toMatch(/^TERSIMPAN DI INVOULT/)
  expect(draftText({ ...draft, proposal: { ...proposal, notes: 'x'.repeat(5000) } }, 'id').length).toBeLessThan(4096)
})

it('adds the addresses behind links in a forwarded post', () => {
  expect(textOf({ message_id: 1, chat: { id: 1, type: 'private' }, caption: 'Daftar di sini', caption_entities: [{ type: 'bold' }, { type: 'text_link', url: 'https://a.id' }] })).toBe('Daftar di sini\nhttps://a.id')
})
