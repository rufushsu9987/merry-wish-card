export interface CardFormProps {
  to: string
  wish: string
  from: string
  onToChange: (value: string) => void
  onWishChange: (value: string) => void
  onFromChange: (value: string) => void
  shareUrl: string | null
  tooLong: boolean
  copied: boolean
  showLinkFallback: boolean
  onCopy: () => void
}

const TO_MAX = 60
const WISH_MAX = 280
const FROM_MAX = 60

export function CardForm({
  to,
  wish,
  from,
  onToChange,
  onWishChange,
  onFromChange,
  shareUrl,
  tooLong,
  copied,
  showLinkFallback,
  onCopy,
}: CardFormProps) {
  const canShare = shareUrl !== null

  return (
    <>
      <form
        className="fields"
        onSubmit={(event) => {
          event.preventDefault()
          if (canShare) onCopy()
        }}
      >
        <label className="field">
          <span className="field-label">
            To
            <span className="counter">
              {to.length}/{TO_MAX}
            </span>
          </span>
          <input
            name="to"
            value={to}
            maxLength={TO_MAX}
            autoComplete="off"
            placeholder="Recipient"
            onChange={(event) => onToChange(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">
            Wish
            <span className="counter">
              {wish.length}/{WISH_MAX}
            </span>
          </span>
          <textarea
            name="wish"
            value={wish}
            maxLength={WISH_MAX}
            rows={5}
            placeholder="A Christmas wish"
            onChange={(event) => onWishChange(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">
            From <span className="optional">optional</span>
            <span className="counter">
              {from.length}/{FROM_MAX}
            </span>
          </span>
          <input
            name="from"
            value={from}
            maxLength={FROM_MAX}
            autoComplete="off"
            placeholder="Your name"
            onChange={(event) => onFromChange(event.target.value)}
          />
        </label>
      </form>
      <div className="share">
        <button type="button" className="copy-btn" disabled={!canShare} onClick={onCopy}>
          {copied ? 'Copied!' : 'Copy link'}
        </button>
        <p className="share-hint" role="status">
          {copied
            ? 'Link copied. Send it to open this card.'
            : tooLong
              ? 'This card is too long to fit in a link. Shorten the wish.'
              : canShare
                ? 'The link contains the whole card.'
                : 'Add a recipient and a wish to copy a link.'}
        </p>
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
