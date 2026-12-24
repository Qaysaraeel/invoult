import type { Repository } from '../../data/repository'

/** The demo is only for looking around: every change calls `ask`, which offers an account, and nothing is changed. */
export function demoRepository(ask: () => void): Repository {
  const locked = async () => { ask(); return { error: 'Masuk atau daftar dulu untuk melakukan ini.' } }
  const noAnswer = async () => { ask(); return { problem: 'failed' as const } }
  return {
    ask: noAnswer, summarize: noAnswer,
    listChats: async () => [], readChat: async () => null,
    saveDraft: locked, discardDraft: locked, restoreDraft: locked, renameChat: locked, deleteChat: locked, deleteAllChats: locked,
    create: locked, update: locked, remove: locked, swap: locked, insert: locked, patch: locked, discard: locked,
    addRequirements: locked, attach: locked, detach: locked, replace: locked,
    link: async () => ({ ...await locked(), created: 0 }),
    upload: async () => ({ ...await locked(), added: 0 }),
  }
}
