import { useEffect, useMemo, useState } from 'react'
import { CardForm } from './components/CardForm'
import { CardPreview } from './components/CardPreview'
import { buildShareUrl, parseHash, shareHashStatus, type CardData } from './lib/shareLink'
import './App.css'

const EMPTY = { to: '', wish: '', from: '' }

function draftCard(to: string, wish: string, from: string): CardData | null {
  const t = to.trim()
  const w = wish.trim()
  const f = from.trim()
  if (t.length === 0 || w.length === 0) return null
  return f.length > 0 ? { v: 1, t, w, f } : { v: 1, t, w }
}

export function App() {
  const [to, setTo] = useState('')
  const [wish, setWish] = useState('')
  const [from, setFrom] = useState('')
  const [viewCard, setViewCard] = useState<CardData | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [showLinkFallback, setShowLinkFallback] = useState(false)

  useEffect(() => {
    const syncFromHash = () => {
      const status = shareHashStatus(window.location.hash)
      if (status === 'valid') {
        setViewCard(parseHash(window.location.hash))
        setNotice(null)
        return
      }
      setViewCard(null)
      setNotice(status === 'invalid' ? 'That link could not be read. You can create a new card.' : null)
    }
    syncFromHash()
    window.addEventListener('hashchange', syncFromHash)
    return () => window.removeEventListener('hashchange', syncFromHash)
  }, [])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const draft = useMemo(() => draftCard(to, wish, from), [to, wish, from])
  const shareUrl = draft ? buildShareUrl(draft, window.location.href) : null
  const tooLong = draft !== null && shareUrl === null

  function updateField(setter: (value: string) => void) {
    return (value: string) => {
      setter(value)
      setCopied(false)
      setShowLinkFallback(false)
    }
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

  function createOwn() {
    setTo(EMPTY.to)
    setWish(EMPTY.wish)
    setFrom(EMPTY.from)
    setViewCard(null)
    setNotice(null)
    setCopied(false)
    setShowLinkFallback(false)
    const next = `${window.location.pathname}${window.location.search}`
    window.history.replaceState(null, '', next)
  }

  return (
    <div className="page">
      <header className="masthead">
        <p className="brand">Merry Wish Card</p>
        <h1>{viewCard ? 'A card for you' : 'Send a Christmas wish'}</h1>
      </header>
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      {viewCard ? (
        <section className="view">
          <CardPreview to={viewCard.t} wish={viewCard.w} from={viewCard.f} />
          <button type="button" className="text-btn" onClick={createOwn}>
            Create your own
          </button>
        </section>
      ) : (
        <div className="composer">
          <CardForm
            to={to}
            wish={wish}
            from={from}
            onToChange={updateField(setTo)}
            onWishChange={updateField(setWish)}
            onFromChange={updateField(setFrom)}
            shareUrl={shareUrl}
            tooLong={tooLong}
            copied={copied}
            showLinkFallback={showLinkFallback}
            onCopy={() => void copyLink()}
          />
          <CardPreview to={to} wish={wish} from={from} />
        </div>
      )}
    </div>
  )
}
