import { folderChain, ordered } from '../../data/selectors'
import type { Folder } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { t } from '../../lib/language'

/** Folder picker in tree order. excludeId hides a folder and everything inside it. */
export function DestinationSelect({ label, defaultValue, excludeId }: { label: string; defaultValue: string | null; excludeId?: string }) {
  const { ws } = useWorkspace()
  const walk = (parentId: string | null, depth: number): { folder: Folder; depth: number }[] =>
    ordered(ws.folders.filter((f) => f.parent_id === parentId), 'manual')
      .filter((f) => !excludeId || !folderChain(ws.folders, f.id).some((x) => x.id === excludeId))
      .flatMap((folder) => [{ folder, depth }, ...walk(folder.id, depth + 1)])
  return (
    <label className="field">{label}
      <select name="parent" defaultValue={defaultValue ?? ''}>
        <option value="">{t('Repository root')}</option>
        {walk(null, 0).map(({ folder, depth }) => <option key={folder.id} value={folder.id}>{'— '.repeat(depth) + folder.name}</option>)}
      </select>
    </label>
  )
}
