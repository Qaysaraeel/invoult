import type { ReactNode } from 'react'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/icons'
import { Dialog } from '../components/Overlay'
import { useUi } from '../components/ui-context'
import { AchievementForm } from '../features/achievements/AchievementForm'
import { CompetitionForm } from '../features/competitions/forms'
import { RecordForm } from '../features/repository/RecordForm'
import { TaskForm } from '../features/tasks/TaskForm'
import { t, type TextKey } from '../lib/language'

const ITEMS: { label: TextKey; desc: TextKey; icon: IconName; form: ReactNode }[] = [
  { label: 'Folder', desc: 'Organize your innovations', icon: 'folderPlus', form: <RecordForm type="folder" /> },
  { label: 'Innovation', desc: 'Start a new project workspace', icon: 'layers', form: <RecordForm type="innovation" /> },
  { label: 'Competition', desc: 'Track a contest and its entries', icon: 'trophy', form: <CompetitionForm /> },
  { label: 'Task', desc: 'Manage your work and deadlines', icon: 'tasks', form: <TaskForm /> },
  { label: 'Achievement', desc: 'Record a result or award', icon: 'award', form: <AchievementForm /> },
]

export function CreateDialog() {
  const { openDialog } = useUi()
  return (
    <Dialog title={t('Create new')}>
      {ITEMS.map(({ label, desc, icon, form }) => (
        <button key={label} type="button" className="menu-item" onClick={() => openDialog(form)}>
          <Icon name={icon} /><span><b>{t(label)}</b><small>{t(desc)}</small></span><Icon name="right" />
        </button>
      ))}
    </Dialog>
  )
}
