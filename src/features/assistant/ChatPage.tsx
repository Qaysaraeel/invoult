import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Field } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { Icon } from '../../components/Icon'
import { useUi } from '../../components/ui-context'
import type { ChatSummary } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { locale, t } from '../../lib/language'
import { usePlan } from '../plan/plan'
import { Conversation, DraftList, TurnOn } from './Chat'
import { chatGroup, useChat, useOpenChat, type ChatGroup } from './chat-context'

/** The history on the left and the open chat on the right. A phone shows one of them: the history at `/chat`. */
export function ChatPage() {
  const navigate = useNavigate()
  const { id } = useRoute()
  const { prefs } = useWorkspace()
  const { minimize } = useChat()
  const { title } = useOpenChat()
  if (!prefs.assistant) return <div className="chat-page off"><h1 className="ai-sr">{t('AI chat')}</h1><TurnOn /></div>
  const onDrafts = id === 'drafts'
  const heading = onDrafts ? t('Drafts') : title ?? (id && id !== 'new' ? t('AI chat') : t('New chat'))
  return (
    <div className={`chat-page ${id ? 'reading' : ''}`}>
      <History />
      <section className="chat-main" aria-labelledby="chatTitle">
        <div className="chat-head">
          <button type="button" className="iconbtn chat-back" aria-label={t('All chats')} title={t('All chats')} onClick={() => navigate('/chat')}><Icon name="left" /></button>
          <h1 id="chatTitle">{heading}</h1>
          {title && !onDrafts && id && <ChatMenu id={id} title={title} />}
          <button type="button" className="iconbtn chat-small" aria-label={t('Continue in the small panel')} title={t('Continue in the small panel')} onClick={minimize}><Icon name="minimize" /></button>
        </div>
        {onDrafts ? <DraftList onChat={() => navigate(paths.chat(null))} /> : <Conversation />}
      </section>
    </div>
  )
}

/** In the list it is small and names its chat. */
function ChatMenu({ id, title, inList = false }: { id: string; title: string; inList?: boolean }) {
  const { openMenu, openDialog } = useUi()
  const { repo } = useWorkspace()
  const { chatId, openChat } = useChat()
  const name = inList ? `${t('Chat actions')}: ${title}` : t('Chat actions')
  return (
    <button type="button" className={inList ? 'item-action' : 'iconbtn'} aria-label={name} title={t('Chat actions')} aria-haspopup="menu" onClick={(e) => openMenu({
      label: title, anchor: e.currentTarget, items: [
        { label: t('Rename'), icon: 'edit', onSelect: () => openDialog(
          <FormDialog title={t('Rename chat')} submitLabel={t('Save')} save={async (text) => {
            if (!text('title')) return { error: t('Enter a chat name.') }
            return { ...await repo.renameChat(id, text('title')), done: t('Chat renamed.') }
          }}><Field label={t('Chat name')} name="title" required maxLength={80} defaultValue={title} /></FormDialog>) },
        'divider',
        { label: t('Delete'), icon: 'trash', danger: true, onSelect: () => openDialog(
          <ConfirmDialog title={t('Delete chat?')} name={title} desc={t('Its messages are deleted and cannot be restored. Drafts and everything you saved are kept.')}
            confirmLabel={t('Delete')} run={() => repo.deleteChat(id)} done={t('Chat deleted.')} onDone={() => { if (id === chatId) openChat(null) }} />) },
      ],
    })}><Icon name="more" /></button>
  )
}

const label = (group: ChatGroup) => (group === 'today' ? t('Today') : group === 'yesterday' ? t('Yesterday') : group === 'week' ? t('Previous 7 days')
  : group.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }))

function History() {
  const navigate = useNavigate()
  const { id } = useRoute()
  const { repo, drafts } = useWorkspace()
  const { chatId } = useChat()
  const plan = usePlan()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])
  const list = useInfiniteQuery({
    queryKey: ['chats', query], queryFn: ({ pageParam }) => repo.listChats(query, pageParam), initialPageParam: 0,
    getNextPageParam: (last, all) => (last.length === 50 ? all.length * 50 : undefined),
    // The old results stay until the new ones arrive.
    placeholderData: (previous) => previous,
  })
  // A chat that moved up while paging can arrive twice.
  const chats = [...new Map(list.data?.pages.flat().map((c) => [c.id, c])).values()]
  const groups: { name: string; chats: ChatSummary[] }[] = []
  for (const chat of chats) {
    const name = label(chatGroup(chat.updated_at))
    if (groups.at(-1)?.name === name) groups.at(-1)!.chats.push(chat)
    else groups.push({ name, chats: [chat] })
  }
  const item = (key: string, name: string, on: boolean) => (
    <button key={key} type="button" className={on ? 'chat-item on' : 'chat-item'} aria-current={on ? 'page' : undefined} title={name} onClick={() => navigate(paths.chat(key))}>{name}</button>
  )
  return (
    <nav className="chat-history" aria-label={t('Chat history')}>
      <button type="button" className="btn" onClick={() => navigate(paths.chat(null))}><Icon name="plus" />{t('New chat')}</button>
      <label className="repo-search"><Icon name="search" /><input type="search" aria-label={t('Search chats')} placeholder={t('Search chats')} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
      <div className="chat-list">
        {groups.map((g) => <section key={g.name}><h2>{g.name}</h2>{g.chats.map((c) => <div key={c.id} className="chat-row">{item(c.id, c.title, id !== 'drafts' && c.id === chatId)}<ChatMenu id={c.id} title={c.title} inList /></div>)}</section>)}
        {list.hasNextPage && <button type="button" className="chat-item" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t('Show more')}</button>}
        {!!plan?.hidden_chats && !list.hasNextPage && <p className="ws-muted chat-hidden">{t('Chats older than {n} days are hidden on this plan.', { n: plan.history_days ?? 0 })} <button type="button" className="link" onClick={() => navigate('/plan')}>{t('See plans')}</button></p>}
        {list.isSuccess && !chats.length && <p className="ws-muted">{query ? t('No chats found.') : t('Your chats appear here.')}</p>}
        {list.isError && <p className="ai-problem">{t('Chats could not be loaded.')} <button type="button" className="btn" onClick={() => void list.refetch()}>{t('Try again')}</button></p>}
      </div>
      {item('drafts', drafts?.length ? t('Drafts ({n})', { n: drafts.length }) : t('Drafts'), id === 'drafts')}
    </nav>
  )
}
