import { useEffect, useMemo, useRef, useState } from 'react'
import { CardForm } from './components/CardForm'
import { CardPreview } from './components/CardPreview'
import { downloadCardPng, EXPORT_ERROR_MESSAGE } from './lib/exportPng'
import { createReplyDraftStore, readReplyEntryId } from './lib/replyDraft'
import {
  buildReplyHash,
  buildShareUrl,
  deriveReplyPrefill,
  MAX_FROM_LENGTH,
  MAX_TO_LENGTH,
  MAX_WISH_LENGTH,
  parseRouteHash,
  type CardData,
  type CardInput,
  type DecodeError,
} from './lib/shareLink'
import { DEFAULT_THEME, resolveTheme, type ThemeId } from './lib/themes'
import './App.css'

const EMPTY = { to: '', wish: '', from: '' }

function errorReason(error: DecodeError): string {
  switch (error) {
    case 'empty':
      return 'The link is missing its card data.'
    case 'too_long':
      return 'This card link is too long to open.'
    case 'bad_encoding':
      return 'This card link looks incomplete or corrupted. Ask the sender to copy it again.'
    case 'bad_json':
      return 'This card link could not be read. Ask the sender to copy it again.'
    case 'bad_version':
      return 'This card was created with an unsupported link version.'
    case 'missing_field':
      return 'This card is missing a recipient or a wish.'
    case 'field_too_long':
      return 'Some text in this card exceeds the allowed length.'
    case 'bad_field':
      return 'Part of this card link is not valid.'
  }
}

function draftCard(to: string, wish: string, from: string, theme: ThemeId): CardData | null {
  if (
    to.length > MAX_TO_LENGTH ||
    wish.length > MAX_WISH_LENGTH ||
    from.length > MAX_FROM_LENGTH
  ) {
    return null
  }
  const t = to.trim()
  const w = wish.trim()
  const f = from.trim()
  if (t.length === 0 || w.length === 0) return null
  return f.length > 0 ? { v: 1, t, w, f, th: theme } : { v: 1, t, w, th: theme }
}

export function App() {
  const [to, setTo] = useState('')
  const [wish, setWish] = useState('')
  const [from, setFrom] = useState('')
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME)
  const [viewCard, setViewCard] = useState<CardData | null>(null)
  const [replyCard, setReplyCard] = useState<CardData | null>(null)
  const [hashError, setHashError] = useState<DecodeError | null>(null)
  const [copied, setCopied] = useState(false)
  const [showLinkFallback, setShowLinkFallback] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const [pngError, setPngError] = useState<string | null>(null)
  const [formKey, setFormKey] = useState(0)
  const [replyDraftStore] = useState(createReplyDraftStore)
  const activeReplyEntryIdRef = useRef<string | null>(null)
  const lastSyncedRef = useRef<{ hash: string; entryId: string | null } | null>(null)
  const hasReplyFormStateRef = useRef(false)

  useEffect(() => {
    const syncFromHash = () => {
      const currentHash = window.location.hash
      const currentEntryId = readReplyEntryId(window.history.state)
      if (
        lastSyncedRef.current?.hash === currentHash &&
        lastSyncedRef.current.entryId === currentEntryId
      ) {
        return
      }

      const result = parseRouteHash(currentHash)

      if (result.mode === 'view') {
        lastSyncedRef.current = { hash: currentHash, entryId: currentEntryId }
        activeReplyEntryIdRef.current = null
        setViewCard(result.card)
        setReplyCard(null)
        setHashError(null)
        setPngError(null)
        return
      }
      if (result.mode === 'reply') {
        const resolution = replyDraftStore.enterReply(
          currentHash,
          result.card,
          window.history.state,
        )
        if (resolution.historyState !== null) {
          window.history.replaceState(resolution.historyState, '')
        }
        lastSyncedRef.current = { hash: currentHash, entryId: resolution.entryId }
        activeReplyEntryIdRef.current = resolution.entryId
        hasReplyFormStateRef.current = true
        setTo(resolution.draft.to)
        setWish(resolution.draft.wish)
        setFrom(resolution.draft.from)
        setTheme(resolution.draft.theme)
        setViewCard(null)
        setReplyCard(result.card)
        setHashError(null)
        setCopied(false)
        setShowLinkFallback(false)
        setPngError(null)
        setFormKey((prev) => prev + 1)
        return
      }
      if (result.mode === 'invalid') {
        lastSyncedRef.current = { hash: currentHash, entryId: currentEntryId }
        activeReplyEntryIdRef.current = null
        setViewCard(null)
        setReplyCard(null)
        setHashError(result.error)
        setPngError(null)
        return
      }
      lastSyncedRef.current = { hash: currentHash, entryId: currentEntryId }
      activeReplyEntryIdRef.current = null
      setViewCard(null)
      setReplyCard(null)
      setHashError(null)
      setPngError(null)
      if (hasReplyFormStateRef.current) {
        hasReplyFormStateRef.current = false
        setTo(EMPTY.to)
        setWish(EMPTY.wish)
        setFrom(EMPTY.from)
        setTheme(DEFAULT_THEME)
        setCopied(false)
        setShowLinkFallback(false)
        setFormKey((prev) => prev + 1)
      }
    }
    syncFromHash()
    window.addEventListener('hashchange', syncFromHash)
    window.addEventListener('popstate', syncFromHash)
    return () => {
      window.removeEventListener('hashchange', syncFromHash)
      window.removeEventListener('popstate', syncFromHash)
    }
  }, [replyDraftStore])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const draft = useMemo(() => draftCard(to, wish, from, theme), [to, wish, from, theme])
  const shareUrl = draft ? buildShareUrl(draft, window.location.href) : null
  const tooLong = draft !== null && shareUrl === null

  function updateField(field: 'to' | 'wish' | 'from', setter: (value: string) => void) {
    return (value: string) => {
      setter(value)
      if (activeReplyEntryIdRef.current !== null) {
        replyDraftStore.updateDraft(activeReplyEntryIdRef.current, { [field]: value })
      }
      setCopied(false)
      setShowLinkFallback(false)
      setPngError(null)
    }
  }

  function handleThemeChange(nextTheme: ThemeId) {
    setTheme(nextTheme)
    if (activeReplyEntryIdRef.current !== null) {
      replyDraftStore.updateDraft(activeReplyEntryIdRef.current, { theme: nextTheme })
    }
    setCopied(false)
    setShowLinkFallback(false)
    setPngError(null)
  }

  async function copyLink() {
    if (!shareUrl) return
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setShowLinkFallback(false)
    } catch {
      setCopied(false)
      setShowLinkFallback(true)
    }
  }

  async function handleDownloadPng(card: CardInput) {
    setExportingPng(true)
    setPngError(null)
    try {
      await downloadCardPng(card)
    } catch {
      setPngError(EXPORT_ERROR_MESSAGE)
    } finally {
      setExportingPng(false)
    }
  }

  function startReply(card: CardData) {
    const replyHash = buildReplyHash(card)
    if (!replyHash) return
    window.location.hash = replyHash
  }

  function createOwn() {
    setTo(EMPTY.to)
    setWish(EMPTY.wish)
    setFrom(EMPTY.from)
    setTheme(DEFAULT_THEME)
    setViewCard(null)
    setReplyCard(null)
    setHashError(null)
    setCopied(false)
    setShowLinkFallback(false)
    setPngError(null)
    setFormKey((prev) => prev + 1)
    lastSyncedRef.current = { hash: '', entryId: null }
    activeReplyEntryIdRef.current = null
    hasReplyFormStateRef.current = false
    const next = `${window.location.pathname}${window.location.search}`
    if (window.location.hash) {
      window.history.pushState(null, '', next)
    } else {
      window.history.replaceState(null, '', next)
    }
  }

  const replyPrefill = useMemo(
    () => (replyCard ? deriveReplyPrefill(replyCard) : null),
    [replyCard],
  )

  const heading = hashError
    ? "This card couldn't be opened"
    : viewCard
      ? 'A card for you'
      : replyPrefill
        ? 'Send a wish back'
        : 'Send a Christmas wish'

  return (
    <div className="page">
      <header className="masthead">
        <p className="brand">Merry Wish Card</p>
        <h1>{heading}</h1>
        {!hashError && !viewCard && replyPrefill ? (
          <div className="reply-context">
            <p className="reply-context-text">
              {replyPrefill.replyingTo
                ? `Replying to ${replyPrefill.replyingTo}`
                : 'Replying to this card'}
            </p>
            <button type="button" className="text-btn" onClick={createOwn}>
              Create your own
            </button>
          </div>
        ) : null}
      </header>
      {hashError ? (
        <section className="error-panel">
          <p className="error-reason" role="alert">
            {errorReason(hashError)}
          </p>
          <button type="button" className="copy-btn" onClick={createOwn}>
            Create a new card
          </button>
        </section>
      ) : viewCard ? (
        <section className="view">
          <CardPreview
            to={viewCard.t}
            wish={viewCard.w}
            from={viewCard.f}
            theme={resolveTheme(viewCard.th)}
          />
          <div className="view-actions">
            <button
              type="button"
              className="copy-btn"
              onClick={() => startReply(viewCard)}
            >
              Send one back
            </button>
            <button
              type="button"
              className="download-btn"
              disabled={exportingPng}
              aria-busy={exportingPng}
              onClick={() => void handleDownloadPng(viewCard)}
            >
              {exportingPng ? 'Saving PNG...' : 'Download PNG'}
            </button>
            <button type="button" className="text-btn" onClick={createOwn}>
              Create your own
            </button>
          </div>
          {pngError ? (
            <p className="field-error" role="alert">
              {pngError}
            </p>
          ) : null}
        </section>
      ) : (
        <div className="composer">
          <CardForm
            key={formKey}
            to={to}
            wish={wish}
            from={from}
            theme={theme}
            onToChange={updateField('to', setTo)}
            onWishChange={updateField('wish', setWish)}
            onFromChange={updateField('from', setFrom)}
            onThemeChange={handleThemeChange}
            shareUrl={shareUrl}
            canDownload={draft !== null}
            tooLong={tooLong}
            copied={copied}
            showLinkFallback={showLinkFallback}
            exportingPng={exportingPng}
            pngError={pngError}
            onCopy={() => void copyLink()}
            onDownloadPng={() => {
              if (draft) void handleDownloadPng(draft)
            }}
            isReply={replyPrefill !== null}
          />
          <CardPreview to={to} wish={wish} from={from} theme={theme} />
        </div>
      )}
    </div>
  )
}
