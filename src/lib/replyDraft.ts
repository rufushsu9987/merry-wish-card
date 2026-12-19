import { deriveReplyPrefill, type CardData } from './shareLink'
import type { ThemeId } from './themes'

export const REPLY_ENTRY_STATE_KEY = 'merryWishReplyEntryId'

export interface ReplyDraft {
  to: string
  wish: string
  from: string
  theme: ThemeId
}

export interface ReplyEntryResolution {
  entryId: string
  draft: ReplyDraft
  isNew: boolean
  historyState: Record<string, unknown> | null
}

export interface ReplyDraftStore {
  enterReply: (hash: string, card: CardData, historyState: unknown) => ReplyEntryResolution
  updateDraft: (entryId: string, patch: Partial<ReplyDraft>) => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function readReplyEntryId(historyState: unknown): string | null {
  if (!isRecord(historyState)) return null
  const value = historyState[REPLY_ENTRY_STATE_KEY]
  return typeof value === 'string' && value.length > 0 ? value : null
}

function withReplyEntryId(historyState: unknown, entryId: string): Record<string, unknown> {
  if (isRecord(historyState)) {
    return { ...historyState, [REPLY_ENTRY_STATE_KEY]: entryId }
  }
  return { [REPLY_ENTRY_STATE_KEY]: entryId }
}

function createSessionPrefix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function createReplyDraftStore(createId?: () => string): ReplyDraftStore {
  const entries = new Map<string, { hash: string; draft: ReplyDraft }>()
  let seq = 0
  const prefix = createSessionPrefix()
  const nextId = createId ?? (() => `${prefix}-${++seq}`)

  return {
    enterReply(hash, card, historyState) {
      const existingId = readReplyEntryId(historyState)
      if (existingId !== null) {
        const existing = entries.get(existingId)
        if (existing && existing.hash === hash) {
          return {
            entryId: existingId,
            draft: { ...existing.draft },
            isNew: false,
            historyState: null,
          }
        }
      }

      const prefill = deriveReplyPrefill(card)
      const draft: ReplyDraft = {
        to: prefill.to,
        wish: prefill.wish,
        from: prefill.from,
        theme: prefill.theme,
      }
      const entryId = nextId()
      entries.set(entryId, { hash, draft })
      return {
        entryId,
        draft: { ...draft },
        isNew: true,
        historyState: withReplyEntryId(historyState, entryId),
      }
    },

    updateDraft(entryId, patch) {
      const existing = entries.get(entryId)
      if (!existing) return
      existing.draft = { ...existing.draft, ...patch }
    },
  }
}
