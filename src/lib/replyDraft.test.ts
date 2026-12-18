import { describe, expect, it } from 'vitest'
import {
  createReplyDraftStore,
  readReplyEntryId,
  REPLY_ENTRY_STATE_KEY,
} from './replyDraft'
import { buildReplyHash, type CardData } from './shareLink'

const CARD_A: CardData = {
  v: 1,
  t: 'Alex',
  w: 'Warm wishes this Christmas!',
  f: 'Sam',
  th: 'snow',
}

const CARD_B: CardData = {
  v: 1,
  t: 'Jordan',
  w: 'Happy holidays!',
  f: 'Taylor',
  th: 'gold',
}

describe('replyDraft', () => {
  it('preserves edited reply draft (including cleared fields) across Back and Forward', () => {
    const store = createReplyDraftStore()
    const hashA = buildReplyHash(CARD_A)!

    // Initial entry via "Send one back"
    const initial = store.enterReply(hashA, CARD_A, null)
    expect(initial.isNew).toBe(true)
    expect(initial.draft).toEqual({
      to: 'Sam',
      wish: '',
      from: 'Alex',
      theme: 'snow',
    })
    expect(readReplyEntryId(initial.historyState)).toBe(initial.entryId)

    // User types a reply, edits names, clears from, and switches theme
    store.updateDraft(initial.entryId, { wish: 'Merry Christmas back to you!' })
    store.updateDraft(initial.entryId, { to: 'Sammy' })
    store.updateDraft(initial.entryId, { from: '' })
    store.updateDraft(initial.entryId, { theme: 'gold' })

    // User clicks Back to #c=..., then Forward to #reply=... (history.state is restored)
    const resumed = store.enterReply(hashA, CARD_A, initial.historyState)
    expect(resumed.isNew).toBe(false)
    expect(resumed.entryId).toBe(initial.entryId)
    expect(resumed.historyState).toBeNull()
    expect(resumed.draft).toEqual({
      to: 'Sammy',
      wish: 'Merry Christmas back to you!',
      from: '',
      theme: 'gold',
    })
  })

  it('re-applies fresh prefill when starting a new reply for the same card', () => {
    const store = createReplyDraftStore()
    const hashA = buildReplyHash(CARD_A)!

    const first = store.enterReply(hashA, CARD_A, null)
    store.updateDraft(first.entryId, {
      to: 'Edited Sam',
      wish: 'Previous draft wish',
      from: 'Edited Alex',
      theme: 'classic',
    })

    // User went Back to #c=... and clicked "Send one back" again (new history entry -> state is null)
    const second = store.enterReply(hashA, CARD_A, null)
    expect(second.isNew).toBe(true)
    expect(second.entryId).not.toBe(first.entryId)
    expect(readReplyEntryId(second.historyState)).toBe(second.entryId)
    expect(second.draft).toEqual({
      to: 'Sam',
      wish: '',
      from: 'Alex',
      theme: 'snow',
    })

    // Old entry still retains its own draft if navigated back to it
    const backToFirst = store.enterReply(hashA, CARD_A, first.historyState)
    expect(backToFirst.isNew).toBe(false)
    expect(backToFirst.draft.wish).toBe('Previous draft wish')
  })

  it('re-applies prefill when navigating to a different card reply hash', () => {
    const store = createReplyDraftStore()
    const hashA = buildReplyHash(CARD_A)!
    const hashB = buildReplyHash(CARD_B)!

    const first = store.enterReply(hashA, CARD_A, null)
    store.updateDraft(first.entryId, { wish: 'Draft for A', theme: 'classic' })

    // Fresh navigation to another card's reply hash
    const freshB = store.enterReply(hashB, CARD_B, null)
    expect(freshB.isNew).toBe(true)
    expect(freshB.draft).toEqual({
      to: 'Taylor',
      wish: '',
      from: 'Jordan',
      theme: 'gold',
    })

    // Even if a prior entry's historyState is paired with a different hash, prefill applies fresh
    const mismatchedB = store.enterReply(hashB, CARD_B, first.historyState)
    expect(mismatchedB.isNew).toBe(true)
    expect(mismatchedB.entryId).not.toBe(first.entryId)
    expect(mismatchedB.draft).toEqual({
      to: 'Taylor',
      wish: '',
      from: 'Jordan',
      theme: 'gold',
    })
  })

  it('re-applies prefill after a page reload even when history.state persists', () => {
    const hashA = buildReplyHash(CARD_A)!

    const session1 = createReplyDraftStore()
    const beforeReload = session1.enterReply(hashA, CARD_A, null)
    session1.updateDraft(beforeReload.entryId, {
      wish: 'Unsaved before reload',
      theme: 'gold',
    })

    // Browser reload creates a fresh in-memory store while keeping history.state
    const session2 = createReplyDraftStore()
    const afterReload = session2.enterReply(hashA, CARD_A, beforeReload.historyState)
    expect(afterReload.isNew).toBe(true)
    expect(afterReload.entryId).not.toBe(beforeReload.entryId)
    expect(readReplyEntryId(afterReload.historyState)).toBe(afterReload.entryId)
    expect(afterReload.draft).toEqual({
      to: 'Sam',
      wish: '',
      from: 'Alex',
      theme: 'snow',
    })
  })

  it('tracks multiple reply entries independently in history', () => {
    const store = createReplyDraftStore()
    const hashA = buildReplyHash(CARD_A)!
    const hashB = buildReplyHash(CARD_B)!

    const entryA = store.enterReply(hashA, CARD_A, null)
    store.updateDraft(entryA.entryId, { wish: 'Wish for Sam', theme: 'classic' })

    const entryB = store.enterReply(hashB, CARD_B, null)
    store.updateDraft(entryB.entryId, { wish: 'Wish for Taylor', to: 'Tay' })

    const restoredA = store.enterReply(hashA, CARD_A, entryA.historyState)
    expect(restoredA.isNew).toBe(false)
    expect(restoredA.draft).toEqual({
      to: 'Sam',
      wish: 'Wish for Sam',
      from: 'Alex',
      theme: 'classic',
    })

    const restoredB = store.enterReply(hashB, CARD_B, entryB.historyState)
    expect(restoredB.isNew).toBe(false)
    expect(restoredB.draft).toEqual({
      to: 'Tay',
      wish: 'Wish for Taylor',
      from: 'Jordan',
      theme: 'gold',
    })
  })

  it('preserves unrelated history.state keys, guards invalid states, and clones drafts', () => {
    const store = createReplyDraftStore(() => 'custom-1')
    const hashA = buildReplyHash(CARD_A)!

    expect(readReplyEntryId(null)).toBeNull()
    expect(readReplyEntryId(undefined)).toBeNull()
    expect(readReplyEntryId('str')).toBeNull()
    expect(readReplyEntryId(['a'])).toBeNull()
    expect(readReplyEntryId({ [REPLY_ENTRY_STATE_KEY]: '' })).toBeNull()
    expect(readReplyEntryId({ [REPLY_ENTRY_STATE_KEY]: 123 })).toBeNull()

    const initial = store.enterReply(hashA, CARD_A, { scrollY: 120, nested: { ok: true } })
    expect(initial.historyState).toEqual({
      scrollY: 120,
      nested: { ok: true },
      [REPLY_ENTRY_STATE_KEY]: 'custom-1',
    })

    // Mutating returned draft object does not corrupt store state
    initial.draft.wish = 'Mutated externally'
    const resumed = store.enterReply(hashA, CARD_A, initial.historyState)
    expect(resumed.draft.wish).toBe('')

    // Updating unknown entryId is a safe no-op
    expect(() => store.updateDraft('missing-id', { wish: 'ignored' })).not.toThrow()
  })
})
