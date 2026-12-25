import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Dialog } from '../../components/Overlay'
import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { IMAGE_TYPES, isImage, isImageType, MAX_FILE_BYTES, SIGNED_URL_SECONDS, signedUrls, type AttachmentParent } from '../../data/files'
import { filesOf, sectionFilesOf } from '../../data/selectors'
import type { Attachment, FileSection } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { formatBytes, linkHost, safeHttpUrl } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { PreviewDialog } from './PreviewDialog'
import { WsEmpty } from './WsEmpty'
import { count, t } from '../../lib/language'

const fileIcon = (f: Attachment) => (f.kind === 'link' ? 'link' : isImage(f) ? 'image' : 'file')

export function InnovationFiles({ innovationId }: { innovationId: string }) {
  const { ws, repo } = useWorkspace()
  const { openDialog } = useUi()
  const parent = { innovation_id: innovationId }
  const files = filesOf(ws, parent)
  return (
    <>
      <div className="ws-files-head">
        <div><h2>{t('Project files')}</h2><small className="muted">{count(files.length, '1 attachment', '{n} attachments')}</small></div>
        <div>
          <ActionButton label={t('Add document link')} icon="link" onClick={() => openDialog(<LinkDialog parent={parent} />)} />
          <UploadButton label={t('Upload files')} parent={parent} />
        </div>
      </div>
      <div className="surface">
        {files.length ? files.map((f) => (
          <FileRow key={f.id} file={f} action={
            <ActionButton small label={t('Delete file')} icon="trash" onClick={() => openDialog(
              <ConfirmDialog title={t('Delete project file?')} name={f.name} confirmLabel={t('Delete file')} done={t('Project file deleted.')}
                desc={t('This removes the attachment from this innovation and from every section that uses it.')}
                run={() => repo.discard('attachments', f.id)} />)} />
          } />
        )) : <WsEmpty icon="folder" title={t('No project files')} desc={t('Upload documents or images, or attach a document link.')} />}
      </div>
      <FilesInfo />
    </>
  )
}

export const FilesInfo = () => <p className="ws-files-info">{t('Up to 20 MB per file and about 50 MB per account. External links are not downloaded.')}</p>

/** Body of a Files or Gallery section. */
export function FileSectionBody({ section }: { section: FileSection }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, toast } = useUi()
  const gallery = section.type === 'gallery'
  const files = sectionFilesOf(ws, section.id).filter((f) => !gallery || isImage(f))
  const unlink = async (f: Attachment) => toast((await repo.detach(section.id, f.id)).error || t('Attachment removed from section.'))
  const remove = (f: Attachment) => (
    <ActionButton small label={gallery ? t('Remove from gallery') : t('Remove from section')} icon="close" onClick={() => void unlink(f)} />
  )
  return (
    <>
      {!files.length ? (
        <WsEmpty icon={gallery ? 'image' : 'folder'} title={gallery ? t('No images yet') : t('No files attached')}
          desc={gallery ? t('Upload or choose a project image.') : t('Upload a file, link a document, or choose an existing attachment.')} />
      ) : gallery ? <Gallery files={files} action={remove} /> : files.map((f) => <FileRow key={f.id} file={f} action={remove(f)} />)}
      <div className="ws-block-footer">
        <UploadButton label={gallery ? t('Upload images') : t('Upload files')} parent={{ innovation_id: section.innovation_id }} sectionId={section.id} imagesOnly={gallery} />
        <ActionButton label={t('Choose existing')} icon="folder" onClick={() => openDialog(<AttachDialog section={section} />)} />
        {!gallery && <ActionButton label={t('Add link')} icon="link" onClick={() => openDialog(<LinkDialog parent={{ innovation_id: section.innovation_id }} section={section} />)} />}
      </div>
    </>
  )
}

export function FileRow({ file, action, showType = true }: { file: Attachment; action: ReactNode; showType?: boolean }) {
  const { openDialog } = useUi()
  const type = (file.mime_type || t('File')).split('/').pop()!.toUpperCase()
  return (
    <div className="ws-file-row">
      <button type="button" className="ws-file-open" onClick={() => openDialog(<PreviewDialog file={file} />)}>
        <div className="ws-file-icon"><Icon name={fileIcon(file)} /></div>
        <div className="ws-file-info">
          <strong>{file.name}</strong>
          <small>{file.kind === 'link' ? linkHost(file.external_url!) : `${showType ? `${type} · ` : ''}${formatBytes(file.size_bytes!)}`}</small>
        </div>
      </button>
      {action}
    </div>
  )
}

function Gallery({ files, action }: { files: Attachment[]; action: (file: Attachment) => ReactNode }) {
  const { openDialog } = useUi()
  const paths = files.map((f) => f.storage_path!)
  const { data: urls } = useQuery({
    queryKey: ['signed', ...paths],
    queryFn: () => signedUrls(supabase, paths),
    // Renewed well before the links expire.
    staleTime: SIGNED_URL_SECONDS * 500, refetchInterval: SIGNED_URL_SECONDS * 800,
    placeholderData: (previous) => previous,
  })
  return (
    <div className="ws-gallery">
      {files.map((f) => (
        <div key={f.id} className="ws-gallery-tile">
          <button type="button" className="ws-gallery-open" onClick={() => openDialog(<PreviewDialog file={f} />)}>
            <img alt={f.name} src={urls?.[f.storage_path!] ?? undefined} loading="lazy" /><strong>{f.name}</strong>
          </button>
          {action(f)}
        </div>
      ))}
    </div>
  )
}

export function UploadButton({ label, parent, sectionId, imagesOnly }: { label: string; parent: AttachmentParent; sectionId?: string; imagesOnly?: boolean }) {
  const { repo } = useWorkspace()
  const { toast } = useUi()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!picked.length) return
    const files = picked.filter((f) => f.size > 0 && f.size <= MAX_FILE_BYTES && (!imagesOnly || isImageType(f.type)))
    if (!files.length) {
      toast(imagesOnly ? t('No files imported. Choose PNG, JPEG, WebP, GIF, BMP or AVIF images up to 20 MB.') : t('No files imported. Files must not be empty or larger than 20 MB.'))
      return
    }
    setBusy(true)
    const { added, error } = await repo.upload(parent, sectionId, files)
    setBusy(false)
    const skipped = picked.length - files.length
    toast([
      (added || !error) && (skipped
        ? t(added === 1 ? '1 file imported · {skipped} skipped because of size or type.' : '{n} files imported · {skipped} skipped because of size or type.', { n: added, skipped })
        : count(added, '1 file imported.', '{n} files imported.')),
      error,
    ].filter(Boolean).join(' '))
  }
  return (
    <>
      <input ref={input} type="file" multiple hidden accept={imagesOnly ? IMAGE_TYPES : undefined} aria-label={label} onChange={(e) => void upload(e)} />
      <ActionButton label={busy ? t('Uploading…') : label} icon="upload" disabled={busy} onClick={() => input.current?.click()} />
    </>
  )
}

export function LinkDialog({ parent, section, example = t('Project proposal') }: { parent: AttachmentParent; section?: FileSection; example?: string }) {
  const { repo } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const form = new FormData(e.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const external_url = safeHttpUrl(String(form.get('url') ?? ''))
    if (!name || !external_url) { toast(t('Enter a name and a valid HTTP or HTTPS URL.')); return }
    setPending(true)
    const { error, id } = await repo.insert('attachments', { kind: 'link', name, external_url, ...parent })
    const attached = !error && section ? (await repo.attach(section, [id!])).error : ''
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    toast(attached ? t('Document link added to Files, but not to this section.') : t('Document link added.'))
  }
  return (
    <Dialog title={t('Add document link')}>
      <form onSubmit={submit}>
        <label className="field">{t('Document name')}<input name="name" required maxLength={120} placeholder={`e.g. ${example}`} /></label>
        <label className="field">{t('URL')}<input name="url" required maxLength={1000} placeholder="https://..." /></label>
        <div className="dialog-footer">
          <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={pending}>{t('Add document')}</button>
        </div>
      </form>
    </Dialog>
  )
}

function AttachDialog({ section }: { section: FileSection }) {
  const { ws, repo } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const gallery = section.type === 'gallery'
  const used = new Set(sectionFilesOf(ws, section.id).map((f) => f.id))
  const files = filesOf(ws, { innovation_id: section.innovation_id }).filter((f) => !used.has(f.id) && (!gallery || isImage(f)))
  const title = t(gallery ? 'Choose existing images' : 'Choose existing files')
  if (!files.length) {
    return (
      <Dialog title={title} footer={<button type="button" className="btn" onClick={closeOverlay}>{t('Close')}</button>}>
        <p className="muted">{t(gallery ? 'There are no unused images in this innovation. Upload a file first.' : 'There are no unused attachments in this innovation. Upload a file first.')}</p>
      </Dialog>
    )
  }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const ids = new FormData(e.currentTarget).getAll('fileIds') as string[]
    if (!ids.length) { toast(t('Choose at least one available attachment.')); return }
    setPending(true)
    const { error } = await repo.attach(section, ids)
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    toast(t('Attachments added to section.'))
  }
  return (
    <Dialog title={title}>
      <form onSubmit={submit}>
        {files.map((f) => (
          <label key={f.id} className="ws-attach-choice">
            <input type="checkbox" name="fileIds" value={f.id} /><Icon name={fileIcon(f)} /><span>{f.name}</span>
          </label>
        ))}
        <div className="dialog-footer">
          <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={pending}>{t('Attach selected')}</button>
        </div>
      </form>
    </Dialog>
  )
}
