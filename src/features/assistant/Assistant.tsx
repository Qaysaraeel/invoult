import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { Icon } from '../../components/Icon'
import { useWorkspace } from '../../data/workspace-context'
import { count, t } from '../../lib/language'
import { Conversation, DraftList, TurnOn } from './Chat'
import { useChat } from './chat-context'
import { Mascot } from './Mascot'

/** The character at the bottom right and its panel. Closing the panel keeps the conversation and unsaved edits. */
export function Assistant() {
  const { prefs, drafts } = useWorkspace()
  const { chatId, openChat, panelOpen: open, setPanelOpen: setOpen } = useChat()
  const { page } = useRoute()
  const [tab, setTab] = useState<'chat' | 'drafts'>('chat')
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)
  const navigate = useNavigate()
  const waiting = drafts?.length ?? 0
  const onChatPage = page === 'chat'

  useEffect(() => {
    if (open && !onChatPage) (panel.current?.querySelector<HTMLElement>('.ai-body:not([hidden]) textarea') ?? panel.current?.querySelector<HTMLElement>('.ai-head button:last-child'))?.focus()
  }, [open, onChatPage])
  const close = () => { setOpen(false); button.current?.focus() }
  const write = () => {
    flushSync(() => setTab('chat'))
    panel.current?.querySelector<HTMLElement>('.ai-composer textarea')?.focus()
  }

  // The page shows the same conversation.
  if (onChatPage) return null
  return (
    <>
      <button type="button" className="ai-fab" ref={button} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}
        aria-label={open ? t('Close assistant') : waiting ? count(waiting, 'Open assistant, 1 draft to check', 'Open assistant, {n} drafts to check') : t('Open assistant')}>
        <Mascot />{waiting > 0 && <span className="ai-badge">{waiting}</span>}
      </button>
      <aside className="ai-panel" role="dialog" aria-labelledby="assistantTitle" hidden={!open} ref={panel}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
        <div className="ai-head">
          <h2 id="assistantTitle">{t('Assistant')}</h2>
          {prefs.assistant && <>
            <button type="button" className="iconbtn" aria-label={t('New chat')} title={t('New chat')} onClick={() => { openChat(null); write() }}><Icon name="plus" /></button>
            <button type="button" className="iconbtn" aria-label={t('Open full page')} title={t('Open full page')}
              onClick={() => { setOpen(false); navigate(tab === 'drafts' ? paths.chatDrafts : paths.chat(chatId)) }}><Icon name="maximize" /></button>
          </>}
          <button type="button" className="iconbtn" aria-label={t('Close')} title={t('Close')} onClick={close}><Icon name="close" /></button>
        </div>
        {prefs.assistant ? <>
          <div className="tabs">
            {(['chat', 'drafts'] as const).map((key) => (
              <button key={key} type="button" className={tab === key ? 'on' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
                {key === 'chat' ? t('Chat') : waiting ? t('Drafts ({n})', { n: waiting }) : t('Drafts')}
              </button>
            ))}
          </div>
          <Conversation hidden={tab !== 'chat'} />
          <DraftList hidden={tab !== 'drafts'} onChat={write} />
        </> : <TurnOn />}
      </aside>
    </>
  )
}
