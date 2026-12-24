import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import type { ChatMessage } from '../../data/types'
import type { Repository } from '../../data/repository'
import { useWorkspace } from '../../data/workspace-context'
import { toYmd } from '../../lib/format'

export type Problem = Extract<Awaited<ReturnType<Repository['ask']>>, { problem: string }>['problem']

/** One conversation shared by the panel and the page. A `chatId` of null is a new chat that has no messages yet. */
export type ChatStore = {
  chatId: string | null
  /** Opens a chat in the panel, or on the page when that is open. */
  openChat: (id: string | null) => void
  panelOpen: boolean
  setPanelOpen: (open: boolean) => void
  /** Leaves the page and continues in the panel. */
  minimize: () => void
  text: string
  setText: (text: string) => void
  /** Data URL of the attached image, or ''. */
  image: string
  setImage: (image: string) => void
  send: () => Promise<void>
  /** The question being answered, in any chat. */
  pending: { chat: string | null; text: string; image: string } | null
  problem: { chat: string | null; kind: Problem } | null
  /** Images sent since the page was loaded, by message. They are not stored. */
  images: Record<number, string>
}
export const ChatContext = createContext<ChatStore | null>(null)

export function useChat() {
  const store = useContext(ChatContext)
  if (!store) throw new Error('useChat must be used inside ChatProvider')
  return store
}

const PAGE = 50
export const chatQuery = (repo: Repository, id: string) => infiniteQueryOptions({
  queryKey: ['chat', id],
  queryFn: ({ pageParam }) => repo.readChat(id, pageParam),
  initialPageParam: null as number | null,
  getNextPageParam: (last) => (last?.messages.length === PAGE ? last.messages[0]!.id : undefined),
})

/** The open chat, oldest message first. */
export function useOpenChat() {
  const { repo, prefs } = useWorkspace()
  const { chatId } = useChat()
  const query = useInfiniteQuery({ ...chatQuery(repo, chatId ?? ''), enabled: !!chatId && prefs.assistant })
  const pages = query.data?.pages
  const messages = [...(pages ?? [])].reverse().flatMap((p) => p?.messages ?? [])
  return { query, title: pages?.[0]?.title, missing: !!chatId && pages?.[0] === null, messages: latestDrafts(messages) }
}

/** A corrected draft belongs to several answers; only the last one shows it. */
export function latestDrafts(messages: ChatMessage[]) {
  const seen = new Set<string>()
  return messages.toReversed().map((m) => ({ ...m, drafts: m.drafts.filter((d) => !seen.has(d.id) && seen.add(d.id)) })).reverse()
}

export type ChatGroup = 'today' | 'yesterday' | 'week' | Date
/** The heading a chat is listed under; older chats go by month. */
export function chatGroup(updated: string, now = new Date()): ChatGroup {
  const day = (back: number) => toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back))
  const used = new Date(updated)
  const ymd = toYmd(used)
  return ymd >= day(0) ? 'today' : ymd === day(1) ? 'yesterday' : ymd >= day(7) ? 'week' : new Date(used.getFullYear(), used.getMonth())
}
