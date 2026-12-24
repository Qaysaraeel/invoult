// Converts the prototype's JSON backup (format 1) to our tables. Field names on the right are the prototype's.
import { folderColors } from '../../data/colors'
import { isRecord, oneOf, readPrefs, WIDGETS } from '../../data/prefs'
import type { WidgetKey } from '../../data/types'
import { localDate, safeHttpUrl, toYmd } from '../../lib/format'
import { LEVELS } from '../achievements/AchievementForm'
import { STATUSES as COMPETITION_STATUSES } from '../competitions/forms'
import { SECTION_TYPES } from '../innovation/sections'
import { EMBLEMS, STATUSES as INNOVATION_STATUSES } from '../repository/RecordForm'
import { PRIORITIES, TASK_STATUSES } from '../tasks/logic'
import { invalid, rowsOf, type Draft, type Row } from './backup'
import { t } from '../../lib/language'

const text = (value: unknown, max = 5000) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
/** Lists added in later prototype versions may be absent. */
const listOf = (value: unknown) => (value == null ? [] : rowsOf(value))
const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toYmd(localDate(value)) === value ? value : null)

export function convertV1({ state, exportedAt }: Row): Draft {
  if (!isRecord(state) || !isRecord(state.prefs)) return invalid()
  const [folders, projects, contests, tasks, achievements] = (['folders', 'projects', 'contests', 'tasks', 'achievements'] as const).map((k) => rowsOf(state[k])) as [Row[], Row[], Row[], Row[], Row[]]
  const issues: string[] = []
  const files: Draft['files'] = new Map()
  const out: Draft['workspace'] = {
    folders: [], innovations: [], competitions: [], entries: [], tasks: [], subtasks: [], achievements: [],
    requirements: [], milestones: [], sections: [], attachments: [], sectionFiles: [],
  }

  const parsed = Date.parse(String(exportedAt))
  const base = Number.isNaN(parsed) ? Date.now() : parsed
  const time = (value: unknown, fallback = base) => new Date(typeof value === 'number' && value > 0 && value < 4e12 ? value : fallback).toISOString()
  /** The prototype orders by list position; these times keep that order in lists we sort by creation. */
  let tick = 0
  const inOrder = () => new Date(base + tick++).toISOString()
  let position = 0

  const url = (value: unknown, owner: string) => {
    const safe = typeof value === 'string' ? safeHttpUrl(value) : ''
    if (value && !safe) issues.push(t('An invalid link in “{name}” was left out.', { name: owner }))
    return safe
  }
  const date = (value: unknown, owner: string) => {
    const valid = day(value)
    if (value && !valid) issues.push(t('An invalid date in “{name}” was left out.', { name: owner }))
    return valid
  }
  const unique = (name: string, taken: Set<string>) => {
    let next = name
    for (let n = 2; taken.has(next.toLowerCase()); n += 1) next = `${name.slice(0, 74)} (${n})`
    if (next !== name) issues.push(t('A second “{name}” was renamed to “{next}”.', { name, next }))
    taken.add(next.toLowerCase())
    return next
  }

  const names = new Map<unknown, Set<string>>()
  for (const f of folders) {
    const parent_id = f.parent || null
    if (!names.has(parent_id)) names.set(parent_id, new Set())
    out.folders.push({
      id: f.id, parent_id, name: unique(text(f.name, 80) || 'Untitled folder', names.get(parent_id)!), description: text(f.description, 240),
      color: oneOf(f.color, Object.keys(folderColors), 'blue'), icon: oneOf(f.icon, Object.keys(EMBLEMS), 'none'),
      position: position++, pinned: f.pinned === true, created_at: time(f.createdAt ?? f.updatedAt), updated_at: time(f.updatedAt),
    })
  }

  const addFiles = (list: unknown, parent: Row, prefix: string) => {
    for (const f of listOf(list)) {
      const id = `${prefix}/${String(f.id)}`
      const row = { id, name: text(f.name, 160) || 'Attachment', innovation_id: null, competition_id: null, entry_id: null, ...parent, created_at: inOrder() }
      if (f.kind === 'link') {
        out.attachments.push({ ...row, kind: 'link', mime_type: null, size_bytes: null, external_url: safeHttpUrl(String(f.url)) || invalid() })
      } else {
        const file = f.kind === 'local' ? fromDataUrl(f.data, f.mime) : invalid()
        files.set(id, file)
        out.attachments.push({ ...row, kind: 'file', mime_type: file.type, size_bytes: file.size, external_url: null })
      }
    }
  }

  const innovationNames = new Set<string>()
  for (const p of projects) {
    const short_description = text(p.desc, 120)
    const updated_at = time(p.updatedAt)
    const id = String(p.id)
    out.innovations.push({
      id: p.id, folder_id: p.folder || null, name: unique(text(p.name, 80) || 'Untitled innovation', innovationNames), short_description,
      status: oneOf(p.status, INNOVATION_STATUSES, 'Planning'), color: /^#[a-fA-F0-9]{3,8}$/.test(String(p.color)) ? p.color : '#7184a5',
      position: position++, pinned: p.pinned === true, created_at: time(p.createdAt ?? p.updatedAt), updated_at,
    })
    // The prototype adds the default sections only once an innovation has been opened.
    const workspace = isRecord(p.workspace) ? p.workspace : { sections: [
      { id: 'about', type: 'text', title: t('About this innovation'), text: p.about || p.desc || '', builtin: 'about' },
      { id: 'quick-links', type: 'links', title: t('Quick links'), items: [], builtin: 'quick-links' }] }
    addFiles(workspace.files, { innovation_id: p.id }, id)
    const builtins = new Set<unknown>()
    for (const s of rowsOf(workspace.sections)) {
      const section_id = `${id}/${String(s.id)}`
      // Older workspaces did not mark their Quick links section.
      let builtin = s.builtin === 'about' || s.builtin === 'quick-links' ? s.builtin : s.id === 'quick-links' ? s.id : null
      if (builtins.has(builtin)) builtin = null
      if (builtin) builtins.add(builtin)
      out.sections.push({
        id: section_id, innovation_id: p.id, type: s.type, builtin, position: position++, created_at: updated_at, updated_at,
        title: text(s.title, 160) || SECTION_TYPES[s.type as keyof typeof SECTION_TYPES]?.title || invalid(), payload: payloadOf(s, (value) => url(value, String(p.name))),
      })
      for (const fileId of new Set(Array.isArray(s.fileIds) && (s.type === 'files' || s.type === 'gallery') ? s.fileIds : [])) {
        out.sectionFiles.push({ innovation_id: p.id, section_id, attachment_id: `${id}/${String(fileId)}`, position: position++ })
      }
    }
  }

  const resultOf = (value: unknown, owner: string) => {
    const r = isRecord(value) ? value : {}
    return {
      result_placement: text(r.placement), result_award: text(r.award), result_certificate_url: url(r.certificateUrl, owner),
      result_feedback: text(r.feedback), result_evaluation: text(r.evaluation),
    }
  }
  const addRequirements = (list: unknown, parent: Row, prefix: string) => {
    for (const r of listOf(list)) {
      if (text(r.text)) out.requirements.push({ id: `${prefix}/${String(r.id)}`, competition_id: null, entry_id: null, ...parent, text: text(r.text), is_done: r.done === true, position: position++, created_at: inOrder() })
    }
  }
  /** Entry id by competition and innovation. */
  const linked = new Map<string, string>()
  const entryKeys = new Set<string>()
  const competitionIds = new Set(contests.map((c) => c.id))
  const innovationIds = new Set(projects.map((p) => p.id))
  // The prototype lists the newest competition first; we sort by creation time.
  for (const c of contests.toReversed()) {
    const name = text(c.name) || 'Untitled competition'
    const cid = String(c.id)
    const created_at = inOrder()
    out.competitions.push({
      id: c.id, name, organizer: text(c.organizer), field: text(c.field ?? c.org), deadline: date(c.date, name), status: oneOf(c.status, COMPETITION_STATUSES, 'Planning'),
      guidebook_url: url(c.guidebookUrl, name), registration_url: url(c.registrationUrl, name), team: text(c.team), notes: text(c.notes), gaps: text(c.gaps),
      ...resultOf(c.result, name), created_at, updated_at: time(c.updatedAt),
    })
    addRequirements(c.requirements, { competition_id: c.id }, cid)
    addFiles(c.resources, { competition_id: c.id }, cid)
    for (const m of listOf(c.timeline)) {
      const milestone_date = date(m.date, name)
      if (milestone_date) out.milestones.push({ id: `${cid}/${String(m.id)}`, competition_id: c.id, name: text(m.name) || t('Milestone'), milestone_date, created_at: inOrder() })
    }
    for (const e of rowsOf(c.entries)) {
      const id = `${cid}/${String(e.id)}`
      const key = `${cid}/${String(e.projectId)}`
      const snapshot = text(e.projectNameSnapshot)
      const duplicate = Boolean(e.projectId) && linked.has(key)
      if (duplicate) issues.push(t('A second entry for the same innovation in “{name}” was unlinked.', { name }))
      if (e.projectId && !duplicate) linked.set(key, id)
      entryKeys.add(id)
      out.entries.push({
        id, competition_id: c.id, innovation_id: duplicate ? null : e.projectId || null, innovation_name_snapshot: snapshot,
        status: oneOf(e.status, COMPETITION_STATUSES, 'Planning'), deadline_override: date(e.deadline, name),
        team: text(e.team), notes: text(e.notes), gaps: text(e.gaps), ...resultOf(e.result, name), created_at: inOrder(), updated_at: time(e.updatedAt),
      })
      addRequirements(e.requirements, { entry_id: id }, id)
      addFiles(e.resources, { entry_id: id }, id)
    }
  }

  const none = { innovation_id: null, competition_id: null, entry_id: null }
  for (const t of tasks) {
    // A dangling link is refused later, as in the prototype.
    const entry = t.entryId ? `${String(t.competitionId)}/${String(t.entryId)}` : t.competitionId && t.projectId && linked.get(`${String(t.competitionId)}/${String(t.projectId)}`)
    const status = oneOf(t.status, TASK_STATUSES, t.done === true ? 'Done' : 'To Do')
    const name = text(t.name) || 'Untitled task'
    const created_at = inOrder()
    out.tasks.push({
      id: t.id, name, description: text(t.description), status, priority: oneOf(t.priority, PRIORITIES, 'Medium'), deadline: date(t.deadline, name),
      previous_active_status: oneOf(t.lastActiveStatus, ['To Do', 'In Progress', 'Review'], null),
      ...none, ...(entry ? { entry_id: entry } : t.competitionId ? { competition_id: t.competitionId } : { innovation_id: t.projectId || null }),
      created_at, updated_at: time(t.updatedAt),
    })
    for (const s of listOf(t.subtasks)) {
      if (text(s.text)) out.subtasks.push({ id: `${String(t.id)}/${String(s.id)}`, task_id: t.id, text: text(s.text), is_done: s.done === true, position: position++, created_at })
    }
  }

  const recorded = new Set<string>()
  for (const [i, a] of achievements.entries()) {
    const name = text(a.name) || 'Untitled achievement'
    // A source deleted in the prototype leaves its id behind; only the stored name is kept then.
    const entry = `${String(a.competitionId)}/${String(a.entryId)}`
    const context = a.entryId ? (entryKeys.has(entry) ? { entry_id: entry } : {})
      : a.competitionId ? (competitionIds.has(a.competitionId) ? { competition_id: a.competitionId } : {})
        : innovationIds.has(a.projectId) ? { innovation_id: a.projectId } : {}
    const source = a.entryId ? entry : String(a.competitionId)
    const from_result = a.fromResult === true && ('entry_id' in context || 'competition_id' in context) && !recorded.has(source)
    if (from_result) recorded.add(source)
    out.achievements.push({
      id: a.id, name, result: text(a.result), achieved_date: date(a.date, name), level: oneOf(a.level, LEVELS, 'Unspecified'),
      organizer: text(a.organizer), award: text(a.award), evidence_url: url(a.certificateUrl, name), notes: text(a.notes), archived: a.archived === true,
      from_result, context_snapshot: Object.keys(context).length ? '' : text(a.contextSnapshot), ...none, ...context,
      created_at: time(a.createdAt), updated_at: time(a.updatedAt ?? a.createdAt, base - i),
    })
  }

  return { workspace: out, files, issues, prefs: prefsOf(state.prefs), profile: profileOf(state.prefs.profile) }
}

function fromDataUrl(data: unknown, mime: unknown) {
  const match = typeof data === 'string' && /^data:[^,]*;base64,(.*)$/.exec(data)
  try {
    const bytes = Uint8Array.from(atob(match ? match[1]! : invalid()), (c) => c.charCodeAt(0))
    return new Blob([bytes], { type: typeof mime === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : 'application/octet-stream' })
  } catch { return invalid() }
}

function payloadOf(s: Row, url: (value: unknown) => string): Row {
  switch (s.type) {
    case 'text': return { text: typeof s.text === 'string' ? s.text : '' }
    case 'links': return { items: rowsOf(s.items).map((l) => ({ id: l.id, label: text(l.label), url: url(l.url) })).filter((l) => l.url) }
    case 'checklist': return { items: rowsOf(s.items).map((c) => ({ id: c.id, text: text(c.text), done: c.done === true })) }
    case 'table': {
      if (!Array.isArray(s.columns) || !Array.isArray(s.rows)) return invalid()
      const columns = s.columns as unknown[]
      return { columns, rows: s.rows.map((row) => (Array.isArray(row) ? columns.map((_, i) => (row as unknown[])[i] ?? '') : invalid())) }
    }
    default: return {}
  }
}

function prefsOf(p: Row) {
  const record = (value: unknown) => (isRecord(value) ? value : {})
  const shown = record(p.widgets)
  const widths = record(p.widgetWidths)
  const order = new Set([...(Array.isArray(p.widgetOrder) ? p.widgetOrder : []), ...Object.keys(WIDGETS)])
  return readPrefs({
    ...p,
    widgets: [...order].filter((key) => Object.hasOwn(WIDGETS, key as string))
      .map((key) => ({ key, shown: shown[key as string] ?? WIDGETS[key as WidgetKey].shown, half: widths[key as string] === 'half' })),
    taskViews: Object.fromEntries(Object.entries(record(p.taskViews)).map(([scope, view]) => {
      const [type, id, entry] = scope.split(':')
      return [type === 'global' ? 'standalone' : type === 'entry' ? `entry:${id}/${entry}` : `${type === 'project' ? 'innovation' : 'competition'}:${id}`, view]
    })),
  })
}

function profileOf(value: unknown) {
  const profile = isRecord(value) ? value : {}
  const display_name = text(profile.name, 60)
  return display_name ? { display_name, workspace_label: text(profile.workspace, 60) || 'Personal workspace' } : undefined
}
