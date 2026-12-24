import { inContext, taskLabel } from '../../data/selectors'
import { t as translate } from '../../lib/language'
import type { Priority, Task, TaskStatus, Workspace } from '../../data/types'

export const TASK_STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Review', 'Done']
export const PRIORITIES: Priority[] = ['Low', 'Medium', 'High']

export type TaskSort = 'deadline' | 'priority' | 'recent' | 'name'
export type TaskFilters = {
  query: string; status: string; priority: string
  /** Only used on the global page. */
  context: string
  sort: TaskSort
  /** Only used on a competition page. */
  includeEntries: boolean
}
export const defaultFilters: TaskFilters = { query: '', status: 'all', priority: 'all', context: 'all', sort: 'deadline', includeEntries: false }

/** `context` is the open page's record; `standalone` means the global page, which covers every task. */
export const tasksIn = (ws: Workspace, context: string, includeEntries: boolean) =>
  context === 'standalone' ? ws.tasks : ws.tasks.filter((t) => inContext(ws, t, context, includeEntries))

// Tasks without a deadline come last.
const byDeadline = (a: Task, b: Task) => (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31') || a.created_at.localeCompare(b.created_at)
const ORDER: Record<TaskSort, (a: Task, b: Task) => number> = {
  deadline: byDeadline,
  priority: (a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) || byDeadline(a, b),
  recent: (a, b) => b.updated_at.localeCompare(a.updated_at),
  name: (a, b) => a.name.localeCompare(b.name),
}

export function filterTasks(ws: Workspace, context: string, f: TaskFilters) {
  const q = f.query.trim().toLowerCase()
  return tasksIn(ws, context, f.includeEntries).filter((t) =>
    (f.status === 'all' || t.status === f.status)
    && (f.priority === 'all' || t.priority === f.priority)
    && (context !== 'standalone' || f.context === 'all' || inContext(ws, t, f.context, true))
    && (!q || [t.name, t.description, taskLabel(ws, t), t.priority, t.status, translate(t.priority), translate(t.status)].join(' ').toLowerCase().includes(q)),
  ).sort(ORDER[f.sort])
}

/** Remembers the active status when a task is done, so reopening it can restore that status. */
export const withStatus = (task: Task | undefined, status: TaskStatus): Partial<Task> =>
  status === 'Done' && task && task.status !== 'Done' ? { status, previous_active_status: task.status } : { status }
export const withDone = (task: Task, done: boolean) => withStatus(task, done ? 'Done' : task.previous_active_status ?? 'To Do')
