import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { useWorkspace } from '../../data/workspace-context'
import { ChatContext, chatQuery, type ChatStore } from './chat-context'

/** Lives in the shell, so a question keeps running while the owner moves between pages, the panel and the chat page. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { repo } = useWorkspace()
  const client = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { page, id } = useRoute()
  const [chatId, setChatId] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [pending, setPending] = useState<ChatStore['pending']>(null)
  const [problem, setProblem] = useState<ChatStore['problem']>(null)
  const [images, setImages] = useState<ChatStore['images']>({})
  const [leftAt, setLeftAt] = useState('/dashboard')

  const onPage = page === 'chat'
  // On the page the address decides which chat is open, except on the list of drafts.
  const follows = onPage && id !== 'drafts'
  const routed = id && id !== 'new' ? id : null
  if (follows && chatId !== routed) setChatId(routed)
  if (!onPage && leftAt !== pathname) setLeftAt(pathname)

  const now = useRef({ chatId, follows })
  useEffect(() => { now.current = { chatId, follows } })
  /** Continues in another chat, unless the owner has opened a different one meanwhile. */
  const moveOn = (from: string | null, to: string | null) => {
    if (now.current.chatId !== from) return
    if (now.current.follows) navigate(paths.chat(to), { replace: true })
    else setChatId(to)
  }

  const send = async () => {
    const sent = { chat: chatId, text: text.trim(), image }
    if (pending || (!sent.text && !sent.image)) return
    setPending(sent)
    setText('')
    setImage('')
    setProblem(null)
    const answer = await repo.ask({ message: sent.text, chat: sent.chat, ...(image && { image: image.slice(image.indexOf(',') + 1) }) })
    void client.invalidateQueries({ queryKey: ['plan'] })
    if ('problem' in answer) {
      setPending(null)
      // Back to the form, so nothing has to be written again.
      setText((current) => current || sent.text)
      setImage((current) => current || sent.image)
      const gone = answer.problem === 'gone'
      setProblem({ chat: gone ? null : sent.chat, kind: answer.problem })
      if (gone) moveOn(sent.chat, null)
      return
    }
    if (sent.image) setImages((all) => ({ ...all, [answer.message]: sent.image }))
    void client.invalidateQueries({ queryKey: ['chats'] })
    // Loaded before the pending question goes away, so nothing flickers. A failure shows in the chat itself.
    await (sent.chat ? client.invalidateQueries({ queryKey: ['chat', sent.chat] }) : client.prefetchInfiniteQuery(chatQuery(repo, answer.chat)))
    setPending(null)
    moveOn(sent.chat, answer.chat)
  }

  return (
    <ChatContext value={{
      chatId, panelOpen, setPanelOpen, text, setText, image, setImage, send, pending, problem, images,
      openChat: (next) => { if (onPage) navigate(paths.chat(next)); else setChatId(next) },
      minimize: () => { setPanelOpen(true); navigate(leftAt) },
    }}>{children}</ChatContext>
  )
}
