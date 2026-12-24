import type { Proposal } from '../../supabase/functions/_shared/proposal'
import type { WeeklyFacts } from '../../supabase/functions/_shared/weekly'
import type { Language } from '../lib/language'

// Field names match the database columns in supabase/migrations.
export type FolderColor = 'amber' | 'blue' | 'purple' | 'green' | 'coral' | 'gray'
export type FolderEmblem = 'none' | 'layers' | 'briefcase' | 'code' | 'image' | 'globe' | 'star'
export type InnovationStatus = 'Planning' | 'In development' | 'Active' | 'Completed' | 'Archived'
export type CompetitionStatus =
  | 'Interested' | 'Planning' | 'Preparing' | 'Submitted' | 'Finalist' | 'Won' | 'Lost' | 'Archived'

export type Folder = {
  id: string; parent_id: string | null; name: string; description: string
  color: FolderColor; icon: FolderEmblem; position: number; pinned: boolean; updated_at: string
}
export type Innovation = {
  id: string; folder_id: string | null; name: string; short_description: string
  status: InnovationStatus; color: string; position: number; pinned: boolean; updated_at: string
}
/** Written when a competition or entry is over. */
export type Result = {
  result_placement: string; result_award: string; result_certificate_url: string; result_feedback: string; result_evaluation: string
}
export type Competition = Result & {
  id: string; name: string; organizer: string; field: string; deadline: string | null; status: CompetitionStatus
  guidebook_url: string; registration_url: string; team: string; notes: string; gaps: string; created_at: string
}
export type Entry = Result & {
  id: string; competition_id: string; innovation_id: string | null; innovation_name_snapshot: string
  status: CompetitionStatus; team: string; notes: string
  /** Null means the competition's deadline applies. */
  deadline_override: string | null
  gaps: string; created_at: string
}
/** Belongs to a competition or to one entry. */
export type Requirement = {
  id: string; competition_id: string | null; entry_id: string | null; text: string; is_done: boolean; position: number
}
export type Milestone = { id: string; competition_id: string; name: string; milestone_date: string }
export type TaskStatus = 'To Do' | 'In Progress' | 'Review' | 'Done'
export type Task = {
  id: string; name: string; description: string; status: TaskStatus
  /** The status to return to when a done task is reopened. */
  previous_active_status: Exclude<TaskStatus, 'Done'> | null
  /** Set by the database. Null for tasks that were finished before it was recorded. */
  completed_at?: string | null
  priority: Priority; deadline: string | null
  innovation_id: string | null; competition_id: string | null; entry_id: string | null
  created_at: string; updated_at: string
}
export type Priority = 'Low' | 'Medium' | 'High'
export type Subtask = { id: string; task_id: string; text: string; is_done: boolean; position: number }
export type Level = 'Unspecified' | 'School' | 'District / city' | 'Provincial' | 'National' | 'International' | 'Other'
export type Achievement = {
  id: string; name: string; result: string; achieved_date: string | null; level: Level; organizer: string; award: string
  evidence_url: string; notes: string; archived: boolean
  /** Recorded from the result of its competition or entry. */
  from_result: boolean
  /** Name of the source, written by the database when that source is deleted. */
  context_snapshot: string
  innovation_id: string | null; competition_id: string | null; entry_id: string | null
  updated_at: string
}

type SectionOf<T extends string, P> = {
  id: string; innovation_id: string; title: string; position: number; builtin: 'about' | 'quick-links' | null
  type: T; payload: P
}
export type LinkItem = { id: string; label: string; url: string }
export type CheckItem = { id: string; text: string; done: boolean }
export type TextSection = SectionOf<'text', { text: string }>
export type LinksSection = SectionOf<'links', { items: LinkItem[] }>
export type ChecklistSection = SectionOf<'checklist', { items: CheckItem[] }>
export type TableSection = SectionOf<'table', { columns: string[]; rows: string[][] }>
/** Its files are rows of SectionFile. */
export type FileSection = SectionOf<'files' | 'gallery', Record<string, never>>
export type Section = TextSection | LinksSection | ChecklistSection | TableSection | FileSection
export type SectionType = Section['type']

export type Attachment = {
  id: string; kind: 'file' | 'link'; name: string; mime_type: string | null; size_bytes: number | null
  storage_path: string | null; external_url: string | null
  innovation_id: string | null; competition_id: string | null; entry_id: string | null; created_at: string
}
export type SectionFile = { innovation_id: string; section_id: string; attachment_id: string; position: number }

export type Workspace = {
  requirements: Requirement[]; milestones: Milestone[]
  sections: Section[]; attachments: Attachment[]; sectionFiles: SectionFile[]
  folders: Folder[]; innovations: Innovation[]; competitions: Competition[]
  entries: Entry[]; tasks: Task[]; subtasks: Subtask[]; achievements: Achievement[]
}

export type TaskView = 'list' | 'board' | 'calendar'
export type CalendarMode = 'month' | 'week' | 'agenda'
/** `contest` is a competition deadline; the names double as style classes. */
export type EventKind = 'task' | 'contest' | 'entry' | 'milestone'
export type WidgetKey = 'stats' | 'weekly' | 'folders' | 'recent' | 'deadlines' | 'taskQueue' | 'pinned' | 'awards'
export type Widget = { key: WidgetKey; shown: boolean; half: boolean }
export type RepoSort = 'manual' | 'name-asc' | 'name-desc' | 'recent'
export type Prefs = {
  /** Off until the owner agrees to send data to the AI provider. */
  assistant: boolean
  language: Language
  dark: boolean
  collapsed: boolean
  view: 'grid' | 'list'
  repoSort: RepoSort
  /** Folder ids, innovation ids, and `<innovation id>-competitions` groups. */
  expanded: string[]
  /** Chosen view by task context; `standalone` is the global Tasks page. */
  taskViews: Record<string, TaskView>
  calendarMode: CalendarMode
  calendarType: EventKind | 'all'
  /** When the notification list was last opened, or ''. */
  notificationsSeen: string
  /** Home widgets in display order. */
  widgets: Widget[]
}
export type Profile = { display_name: string; workspace_label: string }
/** A change proposed by the assistant, waiting for the owner. */
export type AiDraft = { id: string; proposal: Proposal; updated_at: string }
/** A draft as a chat shows it, whatever happened to it. `saved_id` is the competition or task it became. */
export type ChatDraft = AiDraft & { status: 'ready' | 'saved' | 'discarded'; saved_id: string | null }
export type ChatMessage = { id: number; role: 'user' | 'assistant'; text: string; has_image: boolean; drafts: ChatDraft[] }
/** `week` is its Monday. */
export type WeeklySummary = { week: string; facts: WeeklyFacts; text: string; created_at: string }
export type ChatSummary = { id: string; title: string; updated_at: string }

/** Everything needed to replace a workspace. All ids are new, and files are keyed by attachment id. */
export type Replacement = { workspace: Workspace; prefs: Prefs; profile?: Profile; files: Map<string, Blob>; keepSummaries?: boolean }
