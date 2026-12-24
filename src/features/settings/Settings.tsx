import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Field } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { Meta } from '../../components/Meta'
import { Dialog } from '../../components/Overlay'
import { ActionButton, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { readPrefs } from '../../data/prefs'
import { ordered } from '../../data/selectors'
import type { Replacement, Workspace } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { formatBytes, today } from '../../lib/format'
import { forgetStickyState } from '../../lib/sticky-state'
import { supabase } from '../../lib/supabase'
import { useChat } from '../assistant/chat-context'
import { ASSISTANT_CONSENT } from '../assistant/consent'
import { SettingsAccount } from '../auth/SettingsAccount'
import { CustomizeDialog } from '../dashboard/CustomizeDialog'
import { SORTS } from '../repository/Explorer'
import { PLAN_NAMES, usePlan } from '../plan/plan'
import { BackupError, exportBackup, readBackup, type Backup } from './backup'
import { demoWorkspace } from './demo'
import { Group, Row, Toggle } from './parts'
import { TelegramSettings } from '../telegram/TelegramSettings'
import { count, t } from '../../lib/language'

function Pick<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <select className="repo-sort" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  )
}

export function SettingsPage() {
  const { ws, profile, prefs, setPrefs, repo } = useWorkspace()
  const { openChat } = useChat()
  const { openDialog } = useUi()
  const replace = useReplace()
  const navigate = useNavigate()
  const plan = usePlan()
  const stored = ws.attachments.reduce((sum, f) => sum + (f.size_bytes ?? 0), 0)
  const firstFolder = ordered(ws.folders.filter((f) => !f.parent_id), 'manual')[0]
  return (
    <>
      <PageHeading title={t('Settings')} sub={t('Personalize your workspace and manage your data.')} />
      <Group title={t('Workspace')}>
        <Row title={profile.display_name} desc={profile.workspace_label}><ActionButton label={t('Edit profile')} icon="edit" onClick={() => openDialog(<ProfileForm />)} /></Row>
        <Row title={t('Dashboard widgets')} desc={t('Choose which modules appear and how they are arranged.')}>
          <ActionButton label={t('Customize')} icon="sliders" onClick={() => openDialog(<CustomizeDialog />)} />
        </Row>
      </Group>
      <Group title={t('Appearance')}>
        <Row title={t('Language')} desc={t('Choose the language of the interface. Your own content stays as written.')}>
          <Pick label={t('Language')} options={[['en', 'English'], ['id', 'Bahasa Indonesia']]} value={prefs.language} onChange={(language) => setPrefs({ language })} />
        </Row>
        <Row title={t('Dark appearance')} desc={t('Switch the entire interface to dark mode.')}><Toggle label={t('Dark mode')} on={prefs.dark} onChange={(dark) => setPrefs({ dark })} /></Row>
        <Row title={t('Compact sidebar')} desc={t('Collapse the repository to icons only.')}><Toggle label={t('Compact sidebar')} on={prefs.collapsed} onChange={(collapsed) => setPrefs({ collapsed })} /></Row>
      </Group>
      <Group title={t('Default views')}>
        <Row title={t('Repository view')} desc={t('Preferred layout for folders and innovations.')}>
          <Pick label={t('Repository view')} options={[['grid', t('Grid')], ['list', t('List')]]} value={prefs.view} onChange={(view) => setPrefs({ view })} />
        </Row>
        <Row title={t('Repository sort')} desc={t('Preferred record order.')}>
          <Pick label={t('Repository sort')} options={SORTS.map(([key, label]) => [key, t(key === 'manual' ? 'Manual' : label)])} value={prefs.repoSort} onChange={(repoSort) => setPrefs({ repoSort })} />
        </Row>
        <Row title={t('Global task view')} desc={t('Choose the opening view on the Tasks page.')}>
          <Pick label={t('Default task view')} options={[['list', t('List')], ['board', t('Kanban')], ['calendar', t('Calendar')]]} value={prefs.taskViews.standalone ?? 'list'}
            onChange={(view) => setPrefs((p) => ({ taskViews: { ...p.taskViews, standalone: view } }))} />
        </Row>
        <Row title={t('Calendar view')} desc={t('Choose the default calendar mode.')}>
          <Pick label={t('Default calendar view')} options={[['month', t('Month')], ['week', t('Week')], ['agenda', t('Agenda')]]} value={prefs.calendarMode} onChange={(calendarMode) => setPrefs({ calendarMode })} />
        </Row>
      </Group>
      <Group title={t('Plan')}>
        <Row title={plan ? t(PLAN_NAMES[plan.plan]) : t('Plans & credits')} desc={plan ? t('{n} of {total} credits left', { n: plan.credits, total: plan.quota }) : t('Your plan and AI credits.')}>
          <button type="button" className="btn" onClick={() => navigate('/plan')}>{t('See plans')}</button>
        </Row>
      </Group>
      <Group title={t('Assistant')}>
        <Row title={t('AI assistant')} desc={t(ASSISTANT_CONSENT)}><Toggle label={t('AI assistant')} on={prefs.assistant} onChange={(assistant) => setPrefs({ assistant })} /></Row>
        <Row title={t('Chat history')} desc={t('Stored in your account. It is not part of a backup, and restoring or resetting does not change it.')}>
          <ActionButton label={t('Delete all chats')} icon="trash" onClick={() => openDialog(
            <ConfirmDialog title={t('Delete all chats?')} desc={t('All messages are deleted and cannot be restored. Drafts and everything you saved are kept.')}
              confirmLabel={t('Delete')} run={repo.deleteAllChats} done={t('Chat history deleted.')} onDone={() => openChat(null)} />)} />
        </Row>
      </Group>
      <TelegramSettings />
      <Group title={t('Data')}>
        <Row title={t('File storage')} desc={t('Space used by the files you uploaded.')}><span className="usage-value">{formatBytes(stored)}</span></Row>
        <Row title={t('Export backup')} desc={t('Download all records, settings and files as a ZIP file.')}><ExportButton label={t('Export ZIP')} /></Row>
        <Row title={t('Restore backup')} desc={t('Import an Invoult backup. Existing data will be replaced after confirmation.')}><ImportButton /></Row>
      </Group>
      <p className="settings-file-help">{t('Your data is stored privately in your account. Export a backup regularly and before replacing or clearing data.')}</p>
      <Group title={t('Reset')}>
        <Row title={t('Reset preferences')} desc={t('Restore default views and dashboard layout without deleting records.')}>
          <ActionButton label={t('Reset settings')} icon="settings" onClick={() => openDialog(
            <ConfirmDialog title={t('Reset preferences?')} confirmLabel={t('Reset settings')} done={t('Default settings restored. Records retained.')}
              desc={t('Restore the default dashboard, theme and views. Your name, workspace label, language, records and files stay as they are.')}
              run={async () => { setPrefs(readPrefs({ language: prefs.language, notificationsSeen: prefs.notificationsSeen, expanded: firstFolder ? [firstFolder.id] : [] })); return { error: '' } }} />)} />
        </Row>
        <Row title={t('Restore demo workspace')} desc={t('Replace your records with the original sample data.')}>
          <button type="button" className="btn danger-txt" onClick={() => openDialog(
            <ConfirmDialog title={t('Reset sample data?')} confirmLabel={t('Replace with sample data')} done={t('Sample data restored.')}
              desc={t('This permanently replaces all your folders, innovations, competitions, tasks, achievements, files and preferences with sample data, and deletes your weekly summaries. Export a backup first.')}
              run={() => replace(demoWorkspace())} />)}>{t('Reset sample data')}</button>
        </Row>
        <Row title={t('Start empty workspace')} desc={t('Remove all records and keep your display preferences.')}>
          <button type="button" className="btn danger-txt" onClick={() => openDialog(
            <ConfirmDialog title={t('Clear all workspace data?')} confirmLabel={t('Clear all data')} done={t('Empty workspace ready.')}
              desc={t('This permanently deletes every folder, innovation, competition, task, achievement, file and weekly summary. Export a backup first. Your appearance preferences will be kept.')}
              run={() => replace({ workspace: EMPTY, files: new Map(), prefs: { ...prefs, expanded: [], taskViews: {} } })} />)}>{t('Clear all data')}</button>
        </Row>
      </Group>
      <SettingsAccount />
    </>
  )
}

const EMPTY: Workspace = {
  folders: [], innovations: [], competitions: [], entries: [], tasks: [], subtasks: [], achievements: [],
  requirements: [], milestones: [], sections: [], attachments: [], sectionFiles: [],
}

/** Replaces the workspace, keeps the current profile name unless the data brings one, and opens Home. */
function useReplace() {
  const { repo, profile, prefs } = useWorkspace()
  const navigate = useNavigate()
  return async (next: Replacement) => {
    const result = await repo.replace({ ...next, prefs: { ...next.prefs, language: prefs.language, assistant: prefs.assistant }, profile: next.profile ?? profile })
    if (!result.error) {
      forgetStickyState()
      navigate('/dashboard')
    }
    return result
  }
}

function ProfileForm() {
  const { profile, saveProfile } = useWorkspace()
  return (
    <FormDialog title={t('Edit workspace profile')} submitLabel={t('Save profile')} save={async (text) => {
      const next = { display_name: text('name'), workspace_label: text('workspace') }
      if (!next.display_name || !next.workspace_label) return { error: t('Enter a display name and workspace label.') }
      return { ...await saveProfile(next), done: t('Profile updated.') }
    }}>
      <Field label={t('Display name')} name="name" defaultValue={profile.display_name} maxLength={60} required />
      <Field label={t('Workspace label')} name="workspace" defaultValue={profile.workspace_label} maxLength={60} required />
    </FormDialog>
  )
}

function ExportButton({ label }: { label: string }) {
  const { toast } = useUi()
  const [pending, setPending] = useState(false)
  const run = async () => {
    setPending(true)
    try {
      const url = URL.createObjectURL(await exportBackup(supabase))
      const link = document.createElement('a')
      link.href = url
      link.download = `invoult-backup-${today()}.zip`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      toast(t('Backup download started.'))
    } catch {
      toast(t('Could not create a complete backup. Check your connection and try again.'))
    }
    setPending(false)
  }
  return <ActionButton label={pending ? t('Exporting…') : label} icon="download" disabled={pending} onClick={() => void run()} />
}

function ImportButton() {
  const { openDialog, toast } = useUi()
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState(false)
  const read = async (file: File) => {
    setPending(true)
    try {
      const backup = await readBackup(file)
      openDialog(<RestoreDialog backup={backup} />)
    } catch (e) {
      toast(e instanceof BackupError ? e.message : t('Could not read this backup file.'))
    }
    setPending(false)
  }
  return (
    <>
      <input ref={input} type="file" hidden accept=".zip,.json,application/zip,application/json" aria-label={t('Backup file')} onChange={(e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void read(file)
      }} />
      <ActionButton label={pending ? t('Reading…') : t('Import backup')} icon="upload" disabled={pending} onClick={() => input.current?.click()} />
    </>
  )
}

function RestoreDialog({ backup }: { backup: Backup }) {
  const { closeOverlay, toast } = useUi()
  const replace = useReplace()
  const [pending, setPending] = useState(false)
  const { workspace: ws, files, issues } = backup
  const restore = async () => {
    setPending(true)
    const { error } = await replace({ ...backup, keepSummaries: true })
    setPending(false)
    if (!error) closeOverlay()
    toast(error || t('Workspace restored.'))
  }
  const counts: [string, number][] = [
    [t('Folders'), ws.folders.length], [t('Innovations'), ws.innovations.length], [t('Competitions'), ws.competitions.length], [t('Entries'), ws.entries.length],
    [t('Tasks'), ws.tasks.length], [t('Achievements'), ws.achievements.length], [t('Files'), files.size],
  ]
  return (
    <Dialog title={t('Restore workspace backup?')}>
      <p className="muted" style={{ fontSize: 12, marginBottom: 13 }}>{t('This replaces the current workspace and its preferences. Export your current workspace first if you need to keep it.')}</p>
      <div className="ach-data">{counts.map(([label, n]) => <Meta key={label} label={label}>{String(n)}</Meta>)}</div>
      {issues.length > 0 && (
        <div className="backup-issues">
          <h3>{count(issues.length, '1 change during conversion', '{n} changes during conversion')}</h3>
          <ul>{issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>
        </div>
      )}
      <div className="dialog-footer">
        <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
        <ExportButton label={t('Export current')} />
        <button type="button" className="btn primary" disabled={pending} onClick={() => void restore()}>{pending ? t('Restoring…') : t('Restore')}</button>
      </div>
    </Dialog>
  )
}
