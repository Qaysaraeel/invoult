import type { Prefs, Widget, WidgetKey } from './types'

/** Default order; `half` marks the widgets that may be half width. */
export const WIDGETS: Record<WidgetKey, { shown: boolean; half: boolean }> = {
  stats: { shown: true, half: false },
  weekly: { shown: true, half: false },
  folders: { shown: true, half: false },
  recent: { shown: true, half: false },
  deadlines: { shown: true, half: true },
  taskQueue: { shown: false, half: true },
  pinned: { shown: false, half: true },
  awards: { shown: false, half: true },
}
const WIDGET_KEYS = Object.keys(WIDGETS) as WidgetKey[]
export const defaultWidgets: Widget[] = WIDGET_KEYS.map((key) => ({ key, shown: WIDGETS[key].shown, half: false }))

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
export const oneOf = <T>(value: unknown, options: readonly T[], fallback: T) => (options.includes(value as T) ? value as T : fallback)

/** Stored preferences with a default for everything missing or unknown. */
export function readPrefs(stored: unknown): Prefs {
  const p = isRecord(stored) ? stored : {}
  const widgets = new Map<WidgetKey, Widget>()
  for (const w of Array.isArray(p.widgets) ? p.widgets.filter(isRecord) : []) {
    const key = w.key as WidgetKey
    if (WIDGET_KEYS.includes(key)) widgets.set(key, { key, shown: w.shown === true, half: w.half === true && WIDGETS[key].half })
  }
  // A widget added after the layout was saved follows the one it follows by default.
  const layout = [...widgets.values()]
  defaultWidgets.forEach((w, i) => {
    if (!widgets.has(w.key)) layout.splice(layout.findIndex((x) => x.key === defaultWidgets[i - 1]?.key) + 1 || layout.length, 0, w)
  })
  return {
    assistant: p.assistant === true,
    language: oneOf(p.language, ['en', 'id'], 'en'),
    dark: p.dark === true,
    collapsed: p.collapsed === true,
    view: oneOf(p.view, ['grid', 'list'], 'grid'),
    repoSort: oneOf(p.repoSort, ['manual', 'name-asc', 'name-desc', 'recent'], 'manual'),
    expanded: Array.isArray(p.expanded) ? p.expanded.filter((id) => typeof id === 'string') : [],
    taskViews: Object.fromEntries(Object.entries(isRecord(p.taskViews) ? p.taskViews : {})
      .filter(([, view]) => ['list', 'board', 'calendar'].includes(view as string))) as Prefs['taskViews'],
    calendarMode: oneOf(p.calendarMode, ['month', 'week', 'agenda'], 'month'),
    calendarType: oneOf(p.calendarType, ['all', 'task', 'contest', 'entry', 'milestone'], 'all'),
    notificationsSeen: typeof p.notificationsSeen === 'string' ? p.notificationsSeen : '',
    widgets: layout,
  }
}

/** The weekly summary needs the assistant, so it is not offered without it. */
export const availableWidgets = ({ widgets, assistant }: Prefs) => widgets.filter((w) => assistant || w.key !== 'weekly')
