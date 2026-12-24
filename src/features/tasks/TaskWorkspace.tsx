import { useRef, useState } from 'react'
import { useRouteContext } from '../../app/route'
import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/icons'
import { ActionButton, EmptyState, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { useSaved } from '../../components/use-saved'
import { subtasksOf, taskLabel } from '../../data/selectors'
import type { Task, TaskStatus, TaskView } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { useStickyState } from '../../lib/sticky-state'
import { CalendarPanel } from '../calendar/Calendar'
import { defaultFilters, filterTasks, PRIORITIES, TASK_STATUSES, tasksIn, withDone, withStatus, type TaskFilters, type TaskSort } from './logic'
import { ContextOptions, DeleteTaskDialog, Due, PriorityLabel, TaskStatusLabel } from './parts'
import { TaskDrawer } from './TaskDrawer'
import { TaskForm } from './TaskForm'
import { t, type TextKey } from '../../lib/language'

const VIEWS: [TaskView, TextKey, IconName][] = [['list', 'List', 'list'], ['board', 'Kanban', 'kanban'], ['calendar', 'Calendar', 'calendar']]
const SORTS: [TaskSort, TextKey][] = [['deadline', 'Deadline'], ['priority', 'Priority'], ['recent', 'Last updated'], ['name', 'Name A–Z']]

export const TasksPage = () => <><PageHeading title={t('Tasks')} sub={t('Manage preparation across innovations and competitions.')} /><TaskWorkspace /></>

/** The tasks of the open page's record, or all tasks on the Tasks page. */
export function TaskWorkspace() {
  const { ws, prefs, setPrefs } = useWorkspace()
  const { openDialog } = useUi()
  const context = useRouteContext()
  const isGlobal = context === 'standalone'
  // Opening another record starts with clear filters.
  const [kept, setKept] = useStickyState('task-filters', { context: context as string, filters: defaultFilters })
  const filters = kept.context === context ? kept.filters : defaultFilters
  const filter = (patch: Partial<TaskFilters>) => setKept({ context, filters: { ...filters, ...patch } })
  const view = prefs.taskViews[context] ?? 'list'
  const all = tasksIn(ws, context, filters.includeEntries)
  const items = filterTasks(ws, context, filters)
  return (
    <div className="tm-workspace">
      <div className="tm-topbar">
        {isGlobal ? <div className="muted" style={{ fontSize: 12 }}>{t('{n} open tasks', { n: all.filter((x) => x.status !== 'Done').length })}</div> : <h2>{t('Tasks')}</h2>}
        <div className="tm-views">
          <div className="tm-segment">
            {VIEWS.map(([key, label, icon]) => (
              <button key={key} type="button" className={view === key ? 'on' : ''} aria-pressed={view === key}
                onClick={() => setPrefs((p) => ({ taskViews: { ...p.taskViews, [context]: key } }))}><Icon name={icon} />{t(label)}</button>
            ))}
          </div>
          <ActionButton label={t('New task')} icon="plus" className="btn primary" onClick={() => openDialog(<TaskForm />)} />
        </div>
      </div>
      <div className="tm-filterbar">
        <label className="repo-search"><Icon name="search" />
          <input aria-label={t('Search tasks')} placeholder={t('Search tasks')} value={filters.query} onChange={(e) => filter({ query: e.target.value })} />
        </label>
        <select className="repo-sort" aria-label={t('Filter task status')} value={filters.status} onChange={(e) => filter({ status: e.target.value })}>
          <option value="all">{t('All statuses')}</option>{TASK_STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
        </select>
        <select className="repo-sort" aria-label={t('Filter task priority')} value={filters.priority} onChange={(e) => filter({ priority: e.target.value })}>
          <option value="all">{t('All priorities')}</option>{PRIORITIES.map((p) => <option key={p} value={p}>{t(p)}</option>)}
        </select>
        {isGlobal && (
          <select className="repo-sort tm-context-filter" aria-label={t('Filter task context')} value={filters.context} onChange={(e) => filter({ context: e.target.value })}>
            <option value="all">{t('All contexts')}</option><ContextOptions standalone={t('Standalone tasks')} />
          </select>
        )}
        {context.startsWith('competition:') && (
          <label className="tm-include">
            <input type="checkbox" checked={filters.includeEntries} onChange={(e) => filter({ includeEntries: e.target.checked })} />{t('Include entry tasks')}
          </label>
        )}
        <select className="repo-sort" aria-label={t('Sort tasks')} value={filters.sort} onChange={(e) => filter({ sort: e.target.value as TaskSort })}>
          {SORTS.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
        </select>
        <span className="tm-count">{t('{n} / {total} tasks', { n: items.length, total: all.length })}</span>
      </div>
      {view === 'board' ? <Board tasks={items} /> : view === 'calendar' ? <CalendarPanel tasks={items} tasksOnly /> : <List tasks={items} />}
    </div>
  )
}

function List({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return <EmptyState title={t('No tasks found')} desc={t('Create a task or adjust the filters.')} icon="tasks" />
  return (
    <div className="surface">
      <table className="table tm-task-table">
        <thead><tr>
          <th>{t('Task')}</th><th>{t('Status')}</th><th className="tm-priority-col">{t('Priority')}</th><th className="tm-deadline-col">{t('Deadline')}</th>
          <th className="tm-action-cell" aria-label={t('Actions')} />
        </tr></thead>
        <tbody>{tasks.map((t) => <Row key={t.id} task={t} />)}</tbody>
      </table>
    </div>
  )
}

function Row({ task }: { task: Task }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, openDrawer, openMenu } = useUi()
  const [done, setDone] = useSaved(task.status === 'Done', (next) => repo.patch('tasks', task.id, withDone(task, next)))
  const open = () => openDrawer(<TaskDrawer id={task.id} />)
  return (
    <tr>
      <td>
        <div className="tm-task-namecell">
          <input type="checkbox" aria-label={t(done ? 'Mark {name} incomplete' : 'Mark {name} complete', { name: task.name })} checked={done} onChange={(e) => setDone(e.target.checked)} />
          <button type="button" className={`tm-task-open ${done ? 'done' : ''}`} onClick={open}><b>{task.name}</b><small>{taskLabel(ws, task)}</small></button>
        </div>
      </td>
      <td><TaskStatusLabel status={task.status} /></td>
      <td className="tm-priority-col"><PriorityLabel priority={task.priority} /></td>
      <td className="tm-deadline-col"><Due task={task} /></td>
      <td className="tm-action-cell">
        <ActionButton small label={t('Task actions')} icon="more" aria-haspopup="menu" onClick={(e) => openMenu({
          label: task.name, anchor: e.currentTarget, items: [
            { label: t('Open task'), icon: 'file', onSelect: open },
            { label: t('Edit task'), icon: 'edit', onSelect: () => openDialog(<TaskForm task={task} />) },
            { label: done ? t('Mark incomplete') : t('Mark done'), icon: 'check', onSelect: () => setDone(!done) },
            'divider',
            { label: t('Delete task'), icon: 'trash', danger: true, onSelect: () => openDialog(<DeleteTaskDialog task={task} />) },
          ],
        })} />
      </td>
    </tr>
  )
}

function Board({ tasks }: { tasks: Task[] }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, openDrawer, toast } = useUi()
  const dragged = useRef<Task | null>(null)
  const [draggingId, setDraggingId] = useState('')
  const [over, setOver] = useState<TaskStatus | null>(null)
  const end = () => { dragged.current = null; setDraggingId(''); setOver(null) }
  const drop = async (status: TaskStatus) => {
    const task = dragged.current!
    end()
    if (task.status === status) return
    const { error } = await repo.patch('tasks', task.id, withStatus(task, status))
    if (error) toast(error)
  }
  return (
    <div className="tm-board-scroll">
      <div className="tm-board">
        {TASK_STATUSES.map((status) => {
          const list = tasks.filter((t) => t.status === status)
          return (
            <section key={status} aria-label={t(status)} className={`tm-column ${over === status ? 'tm-drop-active' : ''}`}
              onDragOver={(e) => {
                if (!dragged.current) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setOver(status)
              }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null) }}
              onDrop={(e) => { if (dragged.current) { e.preventDefault(); void drop(status) } }}>
              <div className="tm-column-head">
                <TaskStatusLabel status={status} /><span className="tm-column-count">{list.length}</span>
                <ActionButton small label={t('Add {status} task', { status: t(status) })} icon="plus" onClick={() => openDialog(<TaskForm status={status} />)} />
              </div>
              <div className="tm-column-body">
                {!list.length && <div className="tm-column-empty">{t('No tasks')}</div>}
                {list.map((task) => {
                  const subtasks = subtasksOf(ws, task.id)
                  return (
                    <button key={task.id} type="button" draggable aria-label={t('Open {name}', { name: task.name })}
                      className={`tm-card ${task.status === 'Done' ? 'done' : ''} ${draggingId === task.id ? 'tm-dragging' : ''}`}
                      onClick={() => openDrawer(<TaskDrawer id={task.id} />)}
                      onDragStart={(e) => {
                        dragged.current = task
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', task.id)
                        // Wait a frame so the drag image is taken before the card fades.
                        requestAnimationFrame(() => { if (dragged.current === task) setDraggingId(task.id) })
                      }}
                      onDragEnd={end}>
                      <div className="tm-card-title">{task.name}</div>
                      <div className="tm-card-context">{taskLabel(ws, task)}</div>
                      {subtasks.length > 0 && <div className="tm-card-subtasks"><Icon name="tasks" />{t('{done} / {total} subtasks', { done: subtasks.filter((s) => s.is_done).length, total: subtasks.length })}</div>}
                      <div className="tm-card-footer"><PriorityLabel priority={task.priority} /><Due task={task} /></div>
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
