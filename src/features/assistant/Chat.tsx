// The parts of the assistant that the panel and the chat page share.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { Icon } from '../../components/Icon'
import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { byId } from '../../data/selectors'
import type { ChatDraft } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { t, type TextKey } from '../../lib/language'
import { Credits, OutOfCredits } from '../plan/Credits'
import { useChat, useOpenChat, type Problem } from './chat-context'
import { ASSISTANT_CONSENT } from './consent'
import { isDemo } from '../../lib/demo'
import { DraftCard, type Notice } from './DraftCard'
import { toJpeg } from './image'
import { Mascot } from './Mascot'

const PROBLEMS: Record<Exclude<Problem, 'credits'>, TextKey> = {
  off: 'The assistant is off. Turn it on in Settings.',
  limit: 'You reached today’s limit of 50 messages. Try again tomorrow.',
  busy: 'The assistant is busy. Try again in a moment.',
  failed: 'The assistant could not process this message. Try again.',
  invalid: 'This message is too long or empty.',
  offline: 'Could not reach the assistant. Check your connection and try again.',
  gone: 'This chat was deleted. Send again to start a new chat.',
}

export function TurnOn() {
  const { setPrefs } = useWorkspace()
  return (
    <div className="ai-body"><div className="ai-empty">
      <Mascot /><p>{t(ASSISTANT_CONSENT)}</p>
      <button type="button" className="btn primary" onClick={() => setPrefs({ assistant: true })}>{t('Turn on assistant')}</button>
    </div></div>
  )
}

export function Conversation({ hidden = false }: { hidden?: boolean }) {
  const { chatId, text, setText, image, setImage, send, pending, problem, images, panelOpen, openChat } = useChat()
  const { query, messages, missing } = useOpenChat()
  const { id: routeId } = useRoute()
  const { toast } = useUi()
  const log = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  /** Height of the log before older messages are added above. */
  const height = useRef(0)

  const waiting = pending?.chat === chatId ? pending : null
  const failed = problem?.chat === chatId ? problem.kind : null
  const last = messages.at(-1)?.id
  const first = messages[0]?.id
  useEffect(() => { log.current?.scrollTo?.(0, log.current.scrollHeight) }, [chatId, last, waiting, failed, hidden, panelOpen])
  useLayoutEffect(() => {
    if (height.current && log.current) log.current.scrollTop += log.current.scrollHeight - height.current
    height.current = 0
  }, [first])
  // A new chat is ready to type in. Hidden parts cannot take the focus.
  useEffect(() => { if (!chatId) input.current?.focus() }, [chatId, routeId])

  const add = async (source: Blob | null | undefined) => {
    if (!source) return
    try { setImage(await toJpeg(source)) } catch { toast(t('This image could not be read. Use a PNG, JPEG or WebP image.')) }
  }

  if (missing) return (
    <div className="ai-body" hidden={hidden}><div className="ai-empty">
      <Mascot /><h3>{t('Chat not found')}</h3><p>{t('It may have been deleted.')}</p>
      <button type="button" className="btn primary" onClick={() => openChat(null)}>{t('New chat')}</button>
    </div></div>
  )
  return (
    <div className="ai-body ai-chat" hidden={hidden} onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files[0]) }}>
      <div className="ai-log" ref={log} role="log" aria-label={t('Chat')} tabIndex={0}>
        {!chatId && !waiting && <div className="ai-empty"><Mascot /><h3>{t('Paste competition info, add a poster, or ask about your schedule.')}</h3><p>{t('Nothing is saved until you check a draft and save it.')}</p></div>}
        {query.hasNextPage && <button type="button" className="btn ai-older" disabled={query.isFetchingNextPage} onClick={() => {
          height.current = log.current!.scrollHeight
          void query.fetchNextPage()
        }}>{t('Show older messages')}</button>}
        {messages.map((m) => (
          <div key={m.id} className={`ai-message ${m.role}`}>
            <span className="ai-sr">{m.role === 'user' ? t('You') : t('Assistant')}</span>
            {images[m.id] ? <img src={images[m.id]} alt={t('Attached image')} /> : m.has_image && <p className="ai-image"><Icon name="image" />{t('Attached image')}</p>}
            {m.text && <p>{m.text}</p>}
            {m.drafts.map((draft) => <InlineDraft key={draft.id} draft={draft} />)}
          </div>
        ))}
        {waiting && <>
          <div className="ai-message user">
            <span className="ai-sr">{t('You')}</span>
            {waiting.image && <img src={waiting.image} alt={t('Attached image')} />}
            {waiting.text && <p>{waiting.text}</p>}
          </div>
          <p className="ws-muted">{t('Reading…')}</p>
        </>}
        {!!chatId && query.isPending && <p className="ws-muted">{t('Loading…')}</p>}
        {query.isError && <p className="ai-problem">{t('This chat could not be loaded.')} <button type="button" className="btn" onClick={() => void query.refetch()}>{t('Try again')}</button></p>}
        {failed === 'credits' ? <OutOfCredits /> : failed && !isDemo && <p className="ai-problem">{t(PROBLEMS[failed])}</p>}
      </div>
      <form className="ai-composer" onSubmit={(e) => { e.preventDefault(); void send() }}>
        {image && <div className="ai-attached"><img src={image} alt={t('Attached image')} /><ActionButton small label={t('Remove image')} icon="close" onClick={() => setImage('')} /></div>}
        <textarea ref={input} aria-label={t('Message to the assistant')} placeholder={t('Write a message…')} rows={2} maxLength={10_000} value={text} onChange={(e) => setText(e.target.value)}
          onPaste={(e) => { const pasted = [...e.clipboardData.files].find((f) => f.type.startsWith('image/')); if (pasted) { e.preventDefault(); void add(pasted) } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} />
        <input type="file" accept="image/*" hidden ref={file} onChange={(e) => { void add(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className="iconbtn" aria-label={t('Add image')} title={t('Add image')} onClick={() => file.current?.click()}><Icon name="image" /></button>
        <button type="submit" className="btn primary" aria-label={t('Send')} title={t('Send')} disabled={!!pending || (!text.trim() && !image)}><Icon name="arrow" /></button>
        <Credits image={!!image} />
      </form>
    </div>
  )
}

/** A draft under the answer that made it: the card while it waits, then one line. */
function InlineDraft({ draft }: { draft: ChatDraft }) {
  const { ws } = useWorkspace()
  const [handled, setHandled] = useState(false)
  if (draft.status === 'ready') return <DraftCard key={draft.updated_at} draft={draft} onDone={() => setHandled(true)} />
  if (draft.status === 'discarded') return <DraftLine notice={{ id: draft.id }} focus={handled} />
  const competition = draft.proposal.kind === 'task' ? undefined : byId(ws.competitions, draft.saved_id)
  const task = byId(ws.tasks, draft.saved_id)
  return <DraftLine focus={handled} notice={{ name: competition?.name ?? task?.name ?? draft.proposal.name, path: competition ? paths.competition(competition.id) : task ? '/tasks' : '' }} />
}

/** What happened to a draft, with the way back or the way there. A `path` of '' was deleted since. */
function DraftLine({ notice, focus, onDone }: { notice: Notice; focus: boolean; onDone?: () => void }) {
  const { repo } = useWorkspace()
  const { toast } = useUi()
  const { setPanelOpen } = useChat()
  const navigate = useNavigate()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (focus) button.current?.focus() }, [focus])
  if ('id' in notice) return (
    <p className="ai-saved">{t('Draft discarded.')}{' '}
      <button ref={button} type="button" className="btn" onClick={async () => {
        const { error } = await repo.restoreDraft(notice.id)
        if (error) toast(error)
        else onDone?.()
      }}>{t('Undo')}</button></p>
  )
  return (
    <p className="ai-saved">{notice.name ? t('{name} was saved.', { name: notice.name }) : t('Draft saved.')}{' '}
      {notice.path && <button ref={button} type="button" className="btn" onClick={() => {
        navigate(notice.path)
        onDone?.()
        // On a small screen the panel covers the page.
        if (window.matchMedia('(max-width: 680px)').matches) setPanelOpen(false)
      }}>{t('Open')}</button>}</p>
  )
}

/** Every draft that waits, whichever chat it came from. */
export function DraftList({ hidden = false, onChat }: { hidden?: boolean; onChat: () => void }) {
  const { drafts } = useWorkspace()
  const [notice, setNotice] = useState<Notice | null>(null)
  return (
    <div className="ai-body" hidden={hidden}>
      <div role="status">{notice && <DraftLine key={'id' in notice ? notice.id : notice.path} focus notice={notice} onDone={() => setNotice(null)} />}</div>
      {!!drafts?.length && <div className="ai-drafts">{drafts.map((draft) => <DraftCard key={draft.id + draft.updated_at} draft={draft} onDone={setNotice} />)}</div>}
      {!drafts?.length && !notice && <div className="ai-empty">
        <Mascot /><h3>{drafts ? t('No drafts to check') : t('Drafts could not be loaded.')}</h3>
        {drafts && <><p>{t('Send a poster or competition info in Chat. The draft appears here for you to check and save.')}</p>
          <button type="button" className="btn primary" onClick={onChat}>{t('Open chat')}</button></>}
      </div>}
    </div>
  )
}
