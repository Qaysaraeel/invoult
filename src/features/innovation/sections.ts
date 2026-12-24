import type { IconName } from '../../components/icons'
import type { Section, SectionType } from '../../data/types'
import { linkHost, safeHttpUrl } from '../../lib/format'
import { t, type TextKey } from '../../lib/language'

export const SECTION_TYPES: Record<SectionType, { label: TextKey; icon: IconName; title: TextKey }> = {
  text: { label: 'Text', icon: 'file', title: 'Notes' },
  links: { label: 'Links', icon: 'link', title: 'Useful links' },
  checklist: { label: 'Checklist', icon: 'tasks', title: 'Checklist' },
  table: { label: 'Table', icon: 'table', title: 'Table' },
  files: { label: 'Files', icon: 'folder', title: 'Documents' },
  gallery: { label: 'Gallery', icon: 'image', title: 'Gallery' },
}
/** The title to show. The two starting sections are stored in English and follow the language until renamed. */
export const sectionTitle = ({ builtin, title }: Section) =>
  builtin && (title === 'About this innovation' || title === 'Quick links') ? t(title) : title
export const MAX_COLUMNS = 6
export const MAX_ROWS = 30

export function emptyPayload(type: SectionType): Section['payload'] {
  switch (type) {
    case 'text': return { text: '' }
    case 'links': case 'checklist': return { items: [] }
    case 'table': return { columns: [t('Field'), t('Value')], rows: [] }
    case 'files': case 'gallery': return {}
  }
}

/** The section ready to save, or a message when something must be corrected first. Empty items are dropped. */
export function cleanDraft(draft: Section): Section | string {
  const title = draft.title.trim()
  if (!title) return t('Enter a section name.')
  switch (draft.type) {
    case 'links': {
      const items = draft.payload.items.filter((l) => l.label.trim() || l.url.trim())
        .map((l) => ({ ...l, label: l.label.trim() || linkHost(safeHttpUrl(l.url)), url: safeHttpUrl(l.url) }))
      return items.some((l) => !l.url) ? t('Enter a valid HTTP or HTTPS URL for every link.') : { ...draft, title, payload: { items } }
    }
    case 'checklist':
      return { ...draft, title, payload: { items: draft.payload.items.filter((x) => x.text.trim()).map((x) => ({ ...x, text: x.text.trim() })) } }
    case 'table':
      return { ...draft, title, payload: { ...draft.payload, columns: draft.payload.columns.map((c, i) => c.trim() || t('Column {n}', { n: i + 1 })) } }
    default: return { ...draft, title }
  }
}
