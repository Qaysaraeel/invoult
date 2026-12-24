// The prototype seed in the shape of our tables, so tests can compare both apps.
import { defaultWidgets } from '../../src/data/prefs.ts'
import type { Achievement, Attachment, Competition, CompetitionStatus, FolderColor, InnovationStatus, Prefs, Profile, Task, Workspace } from '../../src/data/types'

const updated_at = '2026-01-01T00:00:00Z'
const folder = (id: string, name: string, color: FolderColor, position: number) =>
  ({ id, parent_id: null, name, description: '', color, icon: 'none' as const, position, pinned: false, updated_at })
const innovation = (id: string, name: string, short_description: string, folder_id: string, status: InnovationStatus, color: string, position: number) =>
  ({ id, folder_id, name, short_description, status, color, position, pinned: false, updated_at })
const noResult = { result_placement: '', result_award: '', result_certificate_url: '', result_feedback: '', result_evaluation: '' }
const competition = (id: string, name: string, field: string, status: CompetitionStatus, created_at: string): Competition =>
  ({ id, name, organizer: '', field, deadline: null, status, guidebook_url: '', registration_url: '', team: '', notes: '', gaps: '', ...noResult, created_at })
const entry = (id: string, competition_id: string, innovation_id: string, innovation_name_snapshot: string) =>
  ({ id, competition_id, innovation_id, innovation_name_snapshot, status: 'Preparing' as const, deadline_override: null, team: '', notes: '', gaps: '', ...noResult, created_at: updated_at })

const noContext = { innovation_id: null, competition_id: null, entry_id: null }
const task = (id: string, name: string, created_at: string): Task =>
  ({ id, name, description: '', status: 'To Do', previous_active_status: null, priority: 'Medium', deadline: null, ...noContext, created_at, updated_at: created_at })
const achievement = (id: string, name: string, result: string, updated_at: string): Achievement => ({
  id, name, result, achieved_date: null, level: 'Unspecified', organizer: '', award: '', evidence_url: '', notes: '',
  archived: false, from_result: false, context_snapshot: '', ...noContext, updated_at,
})

/** Stored bytes of the fixture files, by attachment id. */
export const fixtureFiles: Record<string, Buffer> = {
  x1: Buffer.from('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', 'base64'),
  x5: Buffer.from('Pitch outline\n'),
  x2: Buffer.from('Interview notes\nUsers want faster capture.\n'),
}
const file = (id: string, name: string, mime_type: string): Attachment => ({
  id, kind: 'file', name, mime_type, size_bytes: fixtureFiles[id]!.length, storage_path: `owner/${id}`, external_url: null,
  innovation_id: 'p5', competition_id: null, entry_id: null, created_at: `2026-01-01T00:00:0${id.slice(1)}Z`,
})
const section = { innovation_id: 'p5', builtin: null }

export const fixtureWorkspace: Workspace = {
  // Only Stiq has custom content. Other innovations get the two default sections from the database.
  sections: [
    { ...section, id: 's1', type: 'text', title: 'About this innovation', builtin: 'about', position: 1, payload: { text: 'Capture, annotate and reuse screenshots.\n\nBuilt for macOS.' } },
    { ...section, id: 's2', type: 'links', title: 'Quick links', builtin: 'quick-links', position: 2, payload: { items: [
      { id: 'l1', label: 'Source code', url: 'https://github.com/example/stiq' }, { id: 'l2', label: 'Prototype', url: 'https://www.example.com/demo' }] } },
    { ...section, id: 's3', type: 'checklist', title: 'Launch steps', position: 3, payload: { items: [
      { id: 'k1', text: 'Write the brief', done: true }, { id: 'k2', text: 'Record a demo', done: false }, { id: 'k3', text: 'Invite testers', done: false }] } },
    { ...section, id: 's4', type: 'table', title: 'Competitors', position: 4, payload: { columns: ['Name', 'Price'], rows: [['Shottr', '$8'], ['CleanShot', '$29']] } },
    { ...section, id: 's5', type: 'files', title: 'Documents', position: 5, payload: {} },
    { ...section, id: 's6', type: 'gallery', title: 'Screens', position: 6, payload: {} },
  ],
  attachments: [
    file('x1', 'mockup.png', 'image/png'),
    file('x2', 'interviews.txt', 'text/plain'),
    { ...file('x1', 'Project proposal', ''), id: 'x3', kind: 'link', mime_type: null, size_bytes: null, storage_path: null, external_url: 'https://docs.example.com/proposal', created_at: '2026-01-01T00:00:03Z' },
    { ...file('x1', 'Guidebook', ''), id: 'x4', kind: 'link', mime_type: null, size_bytes: null, storage_path: null, external_url: 'https://docs.example.com/guidebook', innovation_id: null, competition_id: 'c1' },
    { ...file('x5', 'pitch.txt', 'text/plain'), innovation_id: null, entry_id: 'e1' },
  ],
  sectionFiles: [
    { innovation_id: 'p5', section_id: 's5', attachment_id: 'x2', position: 1 },
    { innovation_id: 'p5', section_id: 's5', attachment_id: 'x3', position: 2 },
    { innovation_id: 'p5', section_id: 's6', attachment_id: 'x1', position: 3 },
  ],
  folders: [
    folder('f1', 'Digital Business', 'amber', 0),
    folder('f2', 'UI/UX Design', 'blue', 1),
    folder('f3', 'AI & Software', 'purple', 2),
    folder('f4', 'Animation', 'green', 3),
  ],
  innovations: [
    innovation('p1', 'Loyalin', 'Digital loyalty platform', 'f1', 'In development', '#4e956b', 0),
    innovation('p2', 'Skomda Showcase', 'Student portfolio ecosystem', 'f2', 'In development', '#5c81c8', 1),
    innovation('p3', 'Sangu', 'AI financial companion', 'f1', 'Planning', '#508d72', 2),
    innovation('p4', 'Creatorin', 'Creator collaboration platform', 'f1', 'Planning', '#926dd0', 3),
    innovation('p5', 'Stiq', 'Screenshot & clipboard utility', 'f3', 'In development', '#55565c', 4),
    innovation('p6', 'Beon Animation Workflow', 'AI-driven production automation', 'f4', 'Active', '#dc8758', 5),
  ],
  competitions: [
    // VibeIT and its Loyalin entry have content in every tab.
    {
      ...competition('c1', 'VibeIT 2026', 'Web Development', 'Preparing', '2026-01-03T00:00:00Z'),
      organizer: 'State University', deadline: '2026-06-26', guidebook_url: 'https://example.com/guide', team: 'Ana (lead)\nBudi (design)', notes: 'Bring printed posters.',
      result_placement: 'Finalist', result_award: 'Certificate', result_certificate_url: 'https://example.com/cert', result_feedback: 'Clear demo.',
    },
    competition('c2', 'Traspac 2027', 'UI/UX Design', 'Preparing', '2026-01-02T00:00:00Z'),
    competition('c3', 'DOAI 2027', 'AI Innovation', 'Planning', '2026-01-01T00:00:00Z'),
  ],
  requirements: [
    { id: 'r1', competition_id: 'c1', entry_id: null, text: 'Upload PDF proposal', is_done: true, position: 1 },
    { id: 'r2', competition_id: 'c1', entry_id: null, text: 'Record a video demo', is_done: false, position: 2 },
    { id: 'r3', competition_id: null, entry_id: 'e1', text: 'Upload PDF proposal', is_done: true, position: 3 },
  ],
  milestones: [{ id: 'm1', competition_id: 'c1', name: 'Proposal submission', milestone_date: '2026-06-12' }],
  entries: [{ ...entry('e1', 'c1', 'p1', 'Loyalin'), deadline_override: '2026-06-18', team: 'Ana', notes: 'Focus on small shops.' }, entry('e2', 'c2', 'p2', 'Skomda Showcase')],
  tasks: [
    { ...task('t1', 'Prepare video demo', '2026-01-01T00:00:01Z'), description: 'Two minutes at most.', status: 'In Progress', priority: 'High', deadline: '2026-06-18', entry_id: 'e1' },
    { ...task('t2', 'Review proposal', '2026-01-01T00:00:02Z'), deadline: '2026-06-09', entry_id: 'e2' },
    { ...task('t3', 'Draft abstract', '2026-01-01T00:00:03Z'), competition_id: 'c3' },
  ],
  subtasks: [
    { id: 'u1', task_id: 't1', text: 'Write the script', is_done: true, position: 1 },
    { id: 'u2', task_id: 't1', text: 'Record the screen', is_done: false, position: 2 },
  ],
  achievements: [
    { ...achievement('a1', 'MOYI 2025', '1st place', '2026-01-01T00:00:03Z'), achieved_date: '2025-08-17', level: 'National', organizer: 'Science Center', evidence_url: 'https://example.com/moyi', innovation_id: 'p1' },
    achievement('a2', 'JH Infra Competition 2025', '1st place', '2026-01-01T00:00:02Z'),
    achievement('a3', 'FIKSI 2024', '3rd place', '2026-01-01T00:00:01Z'),
  ],
}

export const fixturePrefs: Prefs = {
  assistant: false, language: 'en', dark: false, collapsed: false, view: 'grid', repoSort: 'manual', expanded: ['f1', 'p1', 'p1-competitions'],
  taskViews: {}, calendarMode: 'month', calendarType: 'all', notificationsSeen: '', widgets: defaultWidgets,
}
export const fixtureProfile: Profile = { display_name: 'Demo User', workspace_label: 'Personal workspace' }
