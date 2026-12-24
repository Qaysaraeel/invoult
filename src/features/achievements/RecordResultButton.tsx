import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { contextOf } from '../../data/selectors'
import type { Competition, Entry } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { AchievementForm } from './AchievementForm'
import { t } from '../../lib/language'

/** Copies a result into the achievements, or updates the achievement recorded from it before. */
export function RecordResultButton({ competition: c, entry }: { competition: Competition; entry?: Entry }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const r = entry ?? c
  const source = contextOf(entry ? { entry_id: entry.id } : { competition_id: c.id })
  const a = ws.achievements.find((x) => x.from_result && contextOf(x) === source)
  if (!a && !r.result_placement && !r.result_award) return null
  const draft = {
    name: a?.name || c.name, result: r.result_placement || r.result_award || a?.result, award: r.result_award,
    evidence_url: r.result_certificate_url || a?.evidence_url, organizer: c.organizer || a?.organizer,
    notes: a?.notes || [r.result_feedback, r.result_evaluation].filter(Boolean).join('\n\n'),
  }
  return (
    <ActionButton label={a ? t('Update achievement') : t('Record achievement')} icon="award"
      onClick={() => openDialog(<AchievementForm achievement={a} draft={draft} source={source} />)} />
  )
}
