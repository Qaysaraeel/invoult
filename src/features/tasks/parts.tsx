import { ConfirmDialog } from '../../components/ConfirmDialog'
import { entriesOf, entryName, orderedCompetitions } from '../../data/selectors'
import type { Priority, Task, TaskStatus } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel, today } from '../../lib/format'
import { t } from '../../lib/language'

const STATUS_CLASS: Record<TaskStatus, string> = { 'To Do': 'todo', 'In Progress': 'progress', Review: 'review', Done: 'done' }

export const TaskStatusLabel = ({ status }: { status: TaskStatus }) => <span className={`tm-status ${STATUS_CLASS[status]}`}>{t(status)}</span>
export const PriorityLabel = ({ priority }: { priority: Priority }) => <span className={`tm-priority ${priority.toLowerCase()}`}>{t(priority)}</span>
export const Due = ({ task: { deadline, status } }: { task: Task }) => (
  <span className={`tm-due ${status !== 'Done' && deadline && deadline < today() ? 'overdue' : ''}`}>{deadline ? dateLabel(deadline) : t('No deadline')}</span>
)

/** Options for every record a task or achievement can belong to. */
export function ContextOptions({ standalone }: { standalone: string }) {
  const { ws } = useWorkspace()
  return (
    <>
      <option value="standalone">{standalone}</option>
      {ws.innovations.toSorted((a, b) => a.position - b.position).map((p) => <option key={p.id} value={`innovation:${p.id}`}>{t('Innovation · {name}', { name: p.name })}</option>)}
      {orderedCompetitions(ws).flatMap((c) => [
        <option key={c.id} value={`competition:${c.id}`}>{t('Competition · {name}', { name: c.name })}</option>,
        ...entriesOf(ws, c.id).map((e) => (
          <option key={e.id} value={`entry:${e.id}`}>{t(e.innovation_id ? 'Entry · {name}' : 'Entry · {name} (unlinked)', { name: `${c.name} / ${entryName(ws, e)}` })}</option>
        )),
      ])}
    </>
  )
}

export function DeleteTaskDialog({ task }: { task: Task }) {
  const { repo } = useWorkspace()
  return (
    <ConfirmDialog title={t('Delete task?')} name={task.name} confirmLabel={t('Delete task')} done={t('Task deleted.')}
      desc={t('This removes the task and its subtasks from every linked workspace and calendar.')} run={() => repo.discard('tasks', task.id)} />
  )
}
