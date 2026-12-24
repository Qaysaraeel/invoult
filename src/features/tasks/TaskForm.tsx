import { useRoute, useRouteContext } from '../../app/route'
import { Area, Choice, Field } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { contextColumns, contextOf } from '../../data/selectors'
import type { Priority, Task, TaskStatus } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { today } from '../../lib/format'
import { useStickyState } from '../../lib/sticky-state'
import { PRIORITIES, TASK_STATUSES, withStatus } from './logic'
import { ContextOptions } from './parts'
import { t } from '../../lib/language'

/** Edits `task`, or creates one linked to the open page. */
export function TaskForm({ task, deadline, status = 'To Do' }: { task?: Task; deadline?: string; status?: TaskStatus }) {
  const { repo } = useWorkspace()
  const context = useRouteContext()
  const { page } = useRoute()
  const [calendarDate] = useStickyState('calendar-date', today())
  return (
    <FormDialog title={task ? t('Edit task') : t('New task')} submitLabel={task ? t('Save changes') : t('Create task')} save={async (text) => {
      const values = {
        name: text('name'), description: text('description'), deadline: text('deadline') || null, priority: text('priority') as Priority,
        ...contextColumns(text('context')), ...withStatus(task, text('status') as TaskStatus),
      }
      if (!values.name) return { error: t('Enter a task name.') }
      const { error } = await (task ? repo.patch('tasks', task.id, values) : repo.insert('tasks', values))
      return { error, done: task ? t('Task updated.') : t('Task created.') }
    }}>
      <Field label={t('Task name')} name="name" required placeholder={t('e.g. Prepare proposal')} defaultValue={task?.name} />
      <Area label={t('Description')} name="description" value={task?.description} placeholder={t('Optional task details')} />
      <label className="field">{t('Linked workspace')}
        <select name="context" defaultValue={task ? contextOf(task) : context}><ContextOptions standalone={t('Standalone tasks')} /></select>
      </label>
      <div className="cw-form-grid">
        <Field label={t('Deadline')} name="deadline" type="date" defaultValue={(task ? task.deadline : deadline ?? (page === 'calendar' ? calendarDate : '')) ?? ''} />
        <Choice label={t('Priority')} name="priority" options={PRIORITIES} value={task?.priority ?? 'Medium'} />
      </div>
      <Choice label={t('Status')} name="status" options={TASK_STATUSES} value={task?.status ?? status} />
    </FormDialog>
  )
}
