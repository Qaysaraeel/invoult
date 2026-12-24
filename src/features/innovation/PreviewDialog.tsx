import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'
import { Icon } from '../../components/Icon'
import { Dialog } from '../../components/Overlay'
import { useUi } from '../../components/ui-context'
import { downloadUrl, isImage, readFile } from '../../data/files'
import type { Attachment } from '../../data/types'
import { formatBytes, safeHttpUrl } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { t } from '../../lib/language'

const TEXT_LIMIT = 20000

export function PreviewDialog({ file }: { file: Attachment }) {
  const { closeOverlay } = useUi()
  const isFile = file.kind === 'file'
  const isPdf = isFile && file.mime_type === 'application/pdf'
  const isText = isFile && /^text\/plain\b/i.test(file.mime_type ?? '')
  const url = safeHttpUrl(file.external_url)
  const { data: href, isError: noUrl } = useQuery({
    queryKey: ['download', file.id], enabled: isFile, staleTime: 0, gcTime: 0, queryFn: () => downloadUrl(supabase, file),
  })
  // Large files are not kept in memory once the dialog closes.
  const { data: content, isError: noContent } = useQuery({
    queryKey: ['content', file.id], enabled: isPdf || isText, staleTime: Infinity, gcTime: 0,
    queryFn: async () => {
      const blob = await readFile(supabase, file)
      return isText ? (await blob.text()).slice(0, TEXT_LIMIT) : blob
    },
  })

  let body = <p className="muted">{t('Preview is not available for this file format. Download it to open it locally.')}</p>
  if (!isFile) body = <p className="ws-muted" style={{ overflowWrap: 'anywhere' }}>{url}</p>
  else if (noUrl || noContent) body = <p className="muted" role="alert">{t('Could not load this file. Check your connection, then open it again.')}</p>
  else if (isImage(file)) body = href ? <img className="ws-file-preview" src={href} alt={file.name} /> : <Loading />
  else if (isPdf || isText) {
    body = content === undefined ? <Loading /> : typeof content === 'string' ? <pre className="ws-preview-text">{content}</pre> : <Pdf blob={content} />
  }

  return (
    <Dialog title={file.name} footer={
      <>
        <button type="button" className="btn" onClick={closeOverlay}>{t('Close')}</button>
        {!isFile && url && <a className="btn primary ws-anchor-btn" target="_blank" rel="noopener noreferrer" href={url}><Icon name="external" />{t('Open document')}</a>}
        {href && <a className="btn primary ws-anchor-btn" download={file.name} href={href}><Icon name="download" />{t('Download')}</a>}
      </>
    }>
      <div className="ws-muted" style={{ marginBottom: 12 }}>{isFile ? `${formatBytes(file.size_bytes!)} · ${file.mime_type || t('File')}` : t('External document')}</div>
      {body}
    </Dialog>
  )
}

const Loading = () => <p className="ws-muted" role="status">{t('Loading preview…')}</p>

function Pdf({ blob }: { blob: Blob }) {
  const show = useCallback((frame: HTMLIFrameElement) => {
    // The type is fixed, so a file with other content can never run as a page of this app.
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
    frame.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return (
    <>
      {/* No sandbox attribute: it leaves the browser's PDF viewer blank. */}
      <iframe className="ws-pdf-preview" title={t('PDF preview')} ref={show} />
      <p className="ws-files-info">{t('PDF display depends on your browser. You can download the file below.')}</p>
    </>
  )
}
