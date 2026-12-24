import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { paths } from '../../app/route'
import { Icon } from '../../components/Icon'
import { Drawer } from '../../components/Overlay'
import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { useSaved } from '../../components/use-saved'
import { byId, subtasksOf, taskLabel } from '../../data/selectors'
import type { Subtask, Task, TaskStatus, Workspace } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { TASK_STATUSES, withStatus } from './logic'
import { DeleteTaskDialog, Due, PriorityLabel, TaskStatusLabel } from './parts'
import { TaskForm } from './TaskForm'
import { t } from '../../lib/language'

function pathOf(ws: Workspace, task: Task) {
  const entry = byId(ws.entries, task.entry_id)
  if (entry) return paths.entry(entry.competition_id, entry.id, 'Tasks')
  if (task.competition_id) return paths.competition(task.competition_id, 'Tasks')
  return task.innovation_id ? paths.innovation(task.innovation_id, 'Tasks') : '/tasks'
}

export function TaskDrawer({ id }: { id: string }) {
  const task = byId(useWorkspace().ws.tasks, id)
  return task ? <Details task={task} /> : <Drawer title={t('Task details')}><p className="muted">{t('This task no longer exists.')}</p></Drawer>
}

function Details({ task }: { task: Task }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, closeOverlay } = useUi()
  const navigate = useNavigate()
  const [status, setStatus] = useSaved(task.status, (next) => repo.patch('tasks', task.id, withStatus(task, next)))
  const subtasks = subtasksOf(ws, task.id)
  const done = subtasks.filter((s) => s.is_done).length
  return (
    <Drawer title={t('Task details')} footer={<>
      <ActionButton label={t('Delete')} icon="trash" onClick={() => openDialog(<DeleteTaskDialog task={task} />)} />
      <ActionButton label={t('Edit task')} icon="edit" onClick={() => openDialog(<TaskForm task={task} />)} />
    </>}>
      <h2 className="tm-drawer-title">{task.name}</h2>
      <TaskStatusLabel status={status} />
      <div className="tm-drawer-meta">
        <div><small>{t('Workspace')}</small>
          <button type="button" className="cw-overview-link" style={{ padding: 0, textAlign: 'left' }}
            onClick={() => { closeOverlay(); navigate(pathOf(ws, task)) }}>{taskLabel(ws, task)}<Icon name="right" /></button>
        </div>
        <div><small>{t('Status')}</small>
          <select aria-label={t('Task status')} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </div>
        <div><small>{t('Priority')}</small><strong><PriorityLabel priority={task.priority} /></strong></div>
        <div><small>{t('Deadline')}</small><strong><Due task={task} /></strong></div>
      </div>
      <div className="tm-drawer-description">
        <h3>{t('Description')}</h3><p className={task.description ? '' : 'ws-muted'}>{task.description || t('No description yet.')}</p>
      </div>
      <div className="tm-drawer-subtitle"><h3>{t('Subtasks')}</h3><small>{t('{done} / {total} done', { done, total: subtasks.length })}</small></div>
      {subtasks.length > 0 && <div className="ws-progress" style={{ marginBottom: 8 }}><span style={{ width: `${Math.round((done / subtasks.length) * 100)}%` }} /></div>}
      {subtasks.map((s) => <SubtaskRow key={s.id} subtask={s} />)}
      <NewSubtask taskId={task.id} />
    </Drawer>
  )
}

function SubtaskRow({ subtask: s }: { subtask: Subtask }) {
  const { repo } = useWorkspace()
  const { toast } = useUi()
  const [done, setDone] = useSaved(s.is_done, (is_done) => repo.patch('subtasks', s.id, { is_done }))
  const rename = async (input: HTMLInputElement) => {
    const text = input.value.trim()
    if (text === s.text) return
    const { error } = text ? await repo.patch('subtasks', s.id, { text }) : { error: t('Subtask name cannot be empty.') }
    if (!error) return
    if (!text) input.value = s.text
    toast(error)
  }
  const remove = async () => {
    const { error } = await repo.discard('subtasks', s.id)
    if (error) toast(error)
  }
  return (
    <div className={`tm-subtask-row ${done ? 'done' : ''}`}>
      <input type="checkbox" aria-label={t('Complete {name}', { name: s.text })} checked={done} onChange={(e) => setDone(e.target.checked)} />
      {/* The key shows a rename made elsewhere. */}
      <input key={s.text} type="text" aria-label={t('Subtask name')} maxLength={240} defaultValue={s.text}
        onBlur={(e) => void rename(e.currentTarget)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <ActionButton small label={t('Remove subtask')} icon="close" onClick={() => void remove()} />
    </div>
  )
}

function NewSubtask({ taskId }: { taskId: string }) {
  const { repo } = useWorkspace()
  const { toast } = useUi()
  const [pending, setPending] = useState(false)
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const text = String(new FormData(form).get('text')).trim()
    if (pending) return
    if (!text) { toast(t('Enter a subtask.')); return }
    setPending(true)
    const { error } = await repo.insert('subtasks', { task_id: taskId, text })
    setPending(false)
    if (error) toast(error)
    else form.reset()
  }
  return (
    <form className="tm-subtask-form" onSubmit={(e) => void add(e)}>
      <input name="text" required maxLength={240} placeholder={t('Add a subtask')} aria-label={t('New subtask')} />
      <button className="btn" type="submit" disabled={pending}><Icon name="plus" />{t('Add')}</button>
    </form>
  )
}
