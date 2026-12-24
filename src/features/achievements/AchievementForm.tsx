import { useRouteContext } from '../../app/route'
import { Area, Choice, Field, UrlField } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { contextColumns, contextOf, type Context } from '../../data/selectors'
import type { Achievement, Level } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { safeHttpUrl } from '../../lib/format'
import { ContextOptions } from '../tasks/parts'
import { t } from '../../lib/language'

export const LEVELS: Level[] = ['Unspecified', 'School', 'District / city', 'Provincial', 'National', 'International', 'Other']

type Props = {
  achievement?: Achievement
  /** Values to show instead of the stored ones. */
  draft?: Partial<Achievement>
  /** Set when recording the result of this competition or entry. */
  source?: Context
}

export function AchievementForm({ achievement, draft, source }: Props) {
  const { repo } = useWorkspace()
  const routeContext = useRouteContext()
  const a: Partial<Achievement> = { ...achievement, ...draft }
  const stored = achievement && contextOf(achievement)
  // Its source was deleted; only the name is left.
  const historical = !source && stored === 'standalone' && !!achievement?.context_snapshot
  return (
    <FormDialog title={achievement ? t('Edit achievement') : t('New achievement')} submitLabel={achievement ? t('Save changes') : t('Save achievement')} save={async (text) => {
      const evidence_url = safeHttpUrl(text('evidence'))
      const context = text('context')
      if (!text('name') || !text('result')) return { error: t('Enter an achievement name and result.') }
      if (text('evidence') && !evidence_url) return { error: t('Enter a valid certificate or evidence URL.') }
      const values = {
        name: text('name'), result: text('result'), achieved_date: text('date') || null, level: text('level') as Level,
        organizer: text('organizer'), award: text('award'), evidence_url, notes: text('notes'),
        ...(context !== 'historical' && {
          ...contextColumns(context), context_snapshot: '',
          from_result: /^(competition|entry):/.test(context) && (!!source || (!!achievement?.from_result && context === stored)),
        }),
      }
      const { error } = await (achievement ? repo.patch('achievements', achievement.id, values) : repo.insert('achievements', values))
      return { error, done: achievement ? t('Achievement updated.') : t('Achievement saved.') }
    }}>
      <Field label={t('Achievement / competition name')} name="name" required placeholder="e.g. MOYI 2025" defaultValue={a.name} />
      <Field label={t('Placement / result')} name="result" required placeholder={t('e.g. 1st place, Finalist')} defaultValue={a.result} />
      <label className="field">{t('Linked workspace')}
        <select name="context" defaultValue={historical ? 'historical' : source ?? stored ?? routeContext}>
          <ContextOptions standalone={t('Standalone achievement')} />
          {historical && <option value="historical">{t('{name} (historical)', { name: achievement!.context_snapshot })}</option>}
        </select>
      </label>
      <div className="cw-form-grid">
        <Field label={t('Date achieved')} name="date" type="date" defaultValue={a.achieved_date ?? ''} />
        <Choice label={t('Level')} name="level" options={LEVELS} value={a.level ?? 'Unspecified'} />
      </div>
      <Field label={t('Organizer')} name="organizer" defaultValue={a.organizer} />
      <Field label={t('Award / prize')} name="award" defaultValue={a.award} />
      <UrlField label={t('Certificate or evidence URL')} name="evidence" defaultValue={a.evidence_url} />
      <Area label={t('Notes')} name="notes" value={a.notes} placeholder={t('What did you achieve or learn?')} />
    </FormDialog>
  )
}
