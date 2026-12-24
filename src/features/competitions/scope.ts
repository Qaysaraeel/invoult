import type { Competition, Entry } from '../../data/types'

/** A competition workspace, or the workspace of one of its entries. */
export type Scope = { competition: Competition; entry?: Entry }
export const parentOf = ({ competition, entry }: Scope) => (entry ? { entry_id: entry.id } : { competition_id: competition.id })
export const recordOf = ({ competition, entry }: Scope) => entry ?? competition
