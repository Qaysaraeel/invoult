import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/icons'
import { Dialog } from '../../components/Overlay'
import { useUi } from '../../components/ui-context'
import { availableWidgets, defaultWidgets, WIDGETS } from '../../data/prefs'
import type { Widget, WidgetKey } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { t, type TextKey } from '../../lib/language'

const LABELS: Record<WidgetKey, [TextKey, IconName]> = {
  stats: ['Workspace summary', 'grid'], weekly: ['Weekly summary', 'chat'], folders: ['Your folders', 'folder'], recent: ['Recent innovations', 'layers'],
  deadlines: ['Upcoming competitions', 'calendar'], taskQueue: ['Pending tasks', 'tasks'], pinned: ['Pinned items', 'star'],
  awards: ['Recent achievements', 'award'],
}

export function CustomizeDialog() {
  const { prefs, setPrefs } = useWorkspace()
  const widgets = availableWidgets(prefs)
  const { closeOverlay } = useUi()
  // Always from the latest list: quick clicks arrive before the next render.
  const change = (key: WidgetKey, patch: Partial<Widget>) =>
    setPrefs((prefs) => ({ widgets: prefs.widgets.map((w) => (w.key === key ? { ...w, ...patch } : w)) }))
  const move = (key: WidgetKey, by: 1 | -1) => setPrefs((prefs) => {
    const listed = availableWidgets(prefs)
    const other = listed[listed.findIndex((w) => w.key === key) + by]
    const own = listed.find((w) => w.key === key)
    return other && own ? { widgets: prefs.widgets.map((w) => (w === own ? other : w === other ? own : w)) } : {}
  })
  return (
    <Dialog title={t('Customize dashboard')} footer={<>
      <button type="button" className="btn" onClick={() => setPrefs({ widgets: defaultWidgets })}>{t('Reset layout')}</button>
      <button type="button" className="btn primary" onClick={closeOverlay}>{t('Done')}</button>
    </>}>
      <p className="muted" style={{ fontSize: 12, marginBottom: 14 }}>{t('Show, hide, resize, or reorder your modules. Changes are saved as you go.')}</p>
      <div className="dash-settings">
        {widgets.map(({ key, shown, half }, i) => {
          const [text, icon] = LABELS[key]
          const name = t(text)
          return (
            <div key={key} className="dash-config-row">
              <Icon name={icon} />
              <div className="dash-config-title">{name}</div>
              {WIDGETS[key].half && (
                <select className="repo-sort" aria-label={t('{name} width', { name })} value={half ? 'half' : 'full'} onChange={(e) => change(key, { half: e.target.value === 'half' })}>
                  <option value="full">{t('Full')}</option><option value="half">{t('Half')}</option>
                </select>
              )}
              <div className="dash-config-actions">
                <button type="button" className="iconbtn" title={t('Move earlier')} aria-label={t('Move {name} earlier', { name })} disabled={i === 0} onClick={() => move(key, -1)}><Icon name="up" /></button>
                <button type="button" className="iconbtn" title={t('Move later')} aria-label={t('Move {name} later', { name })} disabled={i === widgets.length - 1} onClick={() => move(key, 1)}><Icon name="down" /></button>
              </div>
              <button type="button" className={`toggle ${shown ? 'on' : ''}`} role="switch" aria-checked={shown} aria-label={t('Show {name}', { name })} onClick={() => change(key, { shown: !shown })} />
            </div>
          )
        })}
      </div>
    </Dialog>
  )
}
