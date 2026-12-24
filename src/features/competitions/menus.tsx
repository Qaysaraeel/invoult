import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { entryName } from '../../data/selectors'
import type { Competition, Entry } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { CompetitionForm, EntryForm, LinkInnovationsDialog } from './forms'
import { t } from '../../lib/language'

export function CompetitionMenu({ competition: c }: { competition: Competition }) {
  const { repo } = useWorkspace()
  const { openDialog, openMenu } = useUi()
  const navigate = useNavigate()
  const route = useRoute()
  const here = (route.page === 'competition' || route.page === 'entry') && route.id === c.id
  return (
    <ActionButton small label={t('Competition actions')} icon="more" aria-haspopup="menu" onClick={(e) => openMenu({
      label: c.name, anchor: e.currentTarget, items: [
        { label: t('Edit competition'), icon: 'edit', onSelect: () => openDialog(<CompetitionForm competition={c} />) },
        { label: t('Link innovations'), icon: 'plus', onSelect: () => openDialog(<LinkInnovationsDialog competition={c} />) },
        'divider',
        {
          label: t('Delete competition'), icon: 'trash', danger: true, onSelect: () => openDialog(
            <ConfirmDialog title={t('Delete competition?')} name={c.name} done={t('Competition deleted. Innovations retained.')}
              desc={t('This removes this competition, all its entries, tasks, resources and results. Related innovations remain in the repository.')}
              run={() => repo.discard('competitions', c.id)} onDone={() => { if (here) navigate('/competitions', { replace: true }) }} />),
        },
      ],
    })} />
  )
}

export function EntryMenu({ competition, entry }: { competition: Competition; entry: Entry }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, openMenu } = useUi()
  const navigate = useNavigate()
  const route = useRoute()
  const name = entryName(ws, entry)
  return (
    <ActionButton small label={t('Entry actions')} icon="more" aria-haspopup="menu" onClick={(e) => openMenu({
      label: name, anchor: e.currentTarget, items: [
        { label: t('Edit entry'), icon: 'edit', onSelect: () => openDialog(<EntryForm competition={competition} entry={entry} />) },
        entry.innovation_id ? {
          label: t('Unlink innovation'), icon: 'link', onSelect: () => openDialog(
            <ConfirmDialog title={t('Unlink innovation?')} name={name} done={t('Innovation unlinked; entry data kept.')}
              desc={t('The competition entry, preparation tasks, resources and results remain here. Only its innovation association is removed.')}
              run={() => repo.patch('entries', entry.id, { innovation_id: null })} />),
        } : { label: t('Relink innovation'), icon: 'link', onSelect: () => openDialog(<LinkInnovationsDialog competition={competition} entry={entry} />) },
        'divider',
        {
          label: t('Delete entry'), icon: 'trash', danger: true, onSelect: () => openDialog(
            <ConfirmDialog title={t('Delete competition entry?')} name={name} done={t('Entry deleted. Innovation retained.')}
              desc={t('This deletes this entry’s requirements, tasks, resources, notes and results. The innovation and other entries are retained.')}
              run={() => repo.discard('entries', entry.id)}
              onDone={() => { if (route.entryId === entry.id) navigate(paths.competition(competition.id, 'Entries'), { replace: true }) }} />),
        },
      ],
    })} />
  )
}
