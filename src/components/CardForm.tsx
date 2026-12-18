import { useEffect, useRef, useState } from 'react'
import { MAX_FROM_LENGTH, MAX_TO_LENGTH, MAX_WISH_LENGTH } from '../lib/shareLink'
import { THEMES, type ThemeId } from '../lib/themes'

export interface CardFormProps {
  to: string
  wish: string
  from: string
  theme: ThemeId
  onToChange: (value: string) => void
  onWishChange: (value: string) => void
  onFromChange: (value: string) => void
  onThemeChange: (value: ThemeId) => void
  shareUrl: string | null
  canDownload: boolean
  tooLong: boolean
  copied: boolean
  showLinkFallback: boolean
  exportingPng: boolean
  pngError: string | null
  onCopy: () => void
  onDownloadPng: () => void
  isReply?: boolean
}

export function CardForm({
  to,
  wish,
  from,
  theme,
  onToChange,
  onWishChange,
  onFromChange,
  onThemeChange,
  shareUrl,
  canDownload,
  tooLong,
  copied,
  showLinkFallback,
  exportingPng,
  pngError,
  onCopy,
  onDownloadPng,
  isReply = false,
}: CardFormProps) {
  const [touched, setTouched] = useState({ to: false, wish: false })
  const [attempted, setAttempted] = useState(false)
  const toRef = useRef<HTMLInputElement>(null)
  const wishRef = useRef<HTMLTextAreaElement>(null)
  const fromRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isReply) {
      wishRef.current?.focus()
    }
  }, [isReply])

  const toOver = to.length > MAX_TO_LENGTH
  const wishOver = wish.length > MAX_WISH_LENGTH
  const fromOver = from.length > MAX_FROM_LENGTH
  const toEmpty = to.trim().length === 0
  const wishEmpty = wish.trim().length === 0
  const hasMissingRequired = toEmpty || wishEmpty
  const hasOverLimit = toOver || wishOver || fromOver

  const toError = toOver
    ? `Recipient name must be ${MAX_TO_LENGTH} characters or fewer.`
    : (touched.to || attempted) && toEmpty
      ? 'Please add who this card is for'
      : null

  const wishError = wishOver
    ? `Wish must be ${MAX_WISH_LENGTH} characters or fewer.`
    : (touched.wish || attempted) && wishEmpty
      ? 'Please write a wish'
      : null

  const fromError = fromOver ? `Sender name must be ${MAX_FROM_LENGTH} characters or fewer.` : null

  const canCopy = shareUrl !== null && canDownload

  function focusFirstInvalid(focusWishOnTooLong: boolean) {
    if (toOver || toEmpty) {
      toRef.current?.focus()
    } else if (wishOver || wishEmpty) {
      wishRef.current?.focus()
    } else if (fromOver) {
      fromRef.current?.focus()
    } else if (focusWishOnTooLong && tooLong) {
      wishRef.current?.focus()
    }
  }

  function handleShareClick() {
    setAttempted(true)
    if (canCopy) {
      onCopy()
    } else {
      focusFirstInvalid(true)
    }
  }

  function handleDownloadClick() {
    if (exportingPng) return
    setAttempted(true)
    if (canDownload) {
      onDownloadPng()
    } else {
      focusFirstInvalid(false)
    }
  }

  return (
    <>
      <form
        id="card-form"
        className="fields"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          handleShareClick()
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="card-to">
            To
            <span className={`counter${toOver ? ' is-over' : ''}`}>
              {to.length}/{MAX_TO_LENGTH}
            </span>
          </label>
          <input
            ref={toRef}
            id="card-to"
            name="to"
            value={to}
            autoComplete="off"
            placeholder={isReply ? 'Who sent you this card?' : 'Recipient'}
            aria-invalid={Boolean(toError)}
            aria-describedby={toError ? 'error-to' : undefined}
            onBlur={() => setTouched((prev) => ({ ...prev, to: true }))}
            onChange={(event) => onToChange(event.target.value)}
          />
          {toError ? (
            <p id="error-to" className="field-error" role="alert">
              {toError}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="card-wish">
            Wish
            <span className={`counter${wishOver ? ' is-over' : ''}`}>
              {wish.length}/{MAX_WISH_LENGTH}
            </span>
          </label>
          <textarea
            ref={wishRef}
            id="card-wish"
            name="wish"
            value={wish}
            rows={5}
            placeholder={isReply ? 'Write your Christmas wish back' : 'A Christmas wish'}
            aria-invalid={Boolean(wishError)}
            aria-describedby={wishError ? 'error-wish' : undefined}
            onBlur={() => setTouched((prev) => ({ ...prev, wish: true }))}
            onChange={(event) => onWishChange(event.target.value)}
          />
          {wishError ? (
            <p id="error-wish" className="field-error" role="alert">
              {wishError}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="card-from">
            From <span className="optional">optional</span>
            <span className={`counter${fromOver ? ' is-over' : ''}`}>
              {from.length}/{MAX_FROM_LENGTH}
            </span>
          </label>
          <input
            ref={fromRef}
            id="card-from"
            name="from"
            value={from}
            autoComplete="off"
            placeholder="Your name"
            aria-invalid={Boolean(fromError)}
            aria-describedby={fromError ? 'error-from' : undefined}
            onChange={(event) => onFromChange(event.target.value)}
          />
          {fromError ? (
            <p id="error-from" className="field-error" role="alert">
              {fromError}
            </p>
          ) : null}
        </div>

        <fieldset className="field theme-fieldset">
          <legend className="field-label">Theme</legend>
          <div className="theme-picker">
            {THEMES.map((option) => {
              const active = theme === option.id
              return (
                <label
                  key={option.id}
                  className={active ? 'theme-option is-active' : 'theme-option'}
                >
                  <input
                    type="radio"
                    name="theme"
                    className="sr-only"
                    value={option.id}
                    checked={active}
                    onChange={() => onThemeChange(option.id)}
                  />
                  <span
                    className="theme-swatch"
                    style={{ backgroundColor: option.swatch }}
                    aria-hidden="true"
                  />
                  <span>{option.label}</span>
                </label>
              )
            })}
          </div>
        </fieldset>
      </form>

      <div className="share">
        <div className="share-actions">
          <button
            type="submit"
            form="card-form"
            className="copy-btn"
            aria-disabled={!canCopy || undefined}
          >
            {copied ? 'Copied!' : 'Copy link'}
          </button>
          <button
            type="button"
            className="download-btn"
            disabled={exportingPng}
            aria-disabled={!canDownload || undefined}
            aria-busy={exportingPng}
            onClick={handleDownloadClick}
          >
            {exportingPng ? 'Saving PNG...' : 'Download PNG'}
          </button>
        </div>
        <p className="share-hint" role={tooLong ? 'alert' : 'status'}>
          {copied
            ? 'Link copied. Send it to open this card.'
            : tooLong
              ? 'This card is too long to fit in a link. Shorten the wish to copy a link, or download the PNG.'
              : canCopy
                ? 'The link contains the whole card.'
                : !hasMissingRequired && hasOverLimit
                  ? 'Shorten the highlighted fields to share or download.'
                  : 'Add a recipient and a wish to share or download.'}
        </p>
        {pngError ? (
          <p className="field-error" role="alert">
            {pngError}
          </p>
        ) : null}
        {showLinkFallback && shareUrl ? (
          <label className="field fallback">
            <span className="field-label">Share link</span>
            <input
              readOnly
              value={shareUrl}
              aria-label="Share link"
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
        ) : null}
      </div>
    </>
  )
}
