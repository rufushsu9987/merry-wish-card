import { useLayoutEffect, useRef } from 'react'
import {
  countLines,
  findFitLayout,
  fitsWithinBounds,
  getCardDensityClass,
  getWishColumnGap,
  MIN_COLUMN_WIDTH_EM,
} from '../lib/cardFit'
import { DEFAULT_THEME, type ThemeId } from '../lib/themes'

export interface CardPreviewProps {
  to: string
  wish: string
  from?: string
  theme?: ThemeId
}

export function CardPreview({ to, wish, from, theme = DEFAULT_THEME }: CardPreviewProps) {
  const recipient = to.trim()
  const message = wish.trim()
  const sender = from?.trim() ?? ''
  const isEmpty = recipient.length === 0 && message.length === 0 && sender.length === 0
  const densityClass = getCardDensityClass(recipient, message, sender)
  const wishLineCount = countLines(message)
  const classes = ['card', `theme-${theme}`, isEmpty ? 'card-empty' : '', densityClass]
    .filter(Boolean)
    .join(' ')

  const cardRef = useRef<HTMLElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const wishRef = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    const cardEl = cardRef.current
    const innerEl = innerRef.current
    const contentEl = contentRef.current
    const wishEl = wishRef.current
    if (!cardEl || !innerEl || !contentEl || !wishEl) return

    let cancelled = false
    let lastInnerWidth = -1
    let lastInnerHeight = -1

    const applyFit = () => {
      const innerRect = innerEl.getBoundingClientRect()
      lastInnerWidth = innerRect.width
      lastInnerHeight = innerRect.height

      const applyCandidate = (columns: number, scale: number) => {
        cardEl.style.setProperty('--card-fit-scale', String(scale))
        if (columns > 1) {
          cardEl.style.setProperty('--card-wish-columns', String(columns))
          cardEl.style.setProperty(
            '--card-wish-column-gap',
            `${getWishColumnGap(columns, innerRect.width)}px`,
          )
        } else {
          cardEl.style.removeProperty('--card-wish-columns')
          cardEl.style.removeProperty('--card-wish-column-gap')
        }
      }

      if (innerRect.width <= 0 || innerRect.height <= 0) {
        applyCandidate(1, 1)
        innerEl.removeAttribute('data-overflow')
        innerEl.removeAttribute('data-wish-columns')
        return
      }

      const result = findFitLayout({
        lineCount: wishLineCount,
        fits: (columns, scale) => {
          applyCandidate(columns, scale)
          if (columns > 1) {
            const gap = getWishColumnGap(columns, innerRect.width)
            const colWidth = (innerRect.width - (columns - 1) * gap) / columns
            const wishFontSize = parseFloat(getComputedStyle(wishEl).fontSize)
            if (
              Number.isFinite(wishFontSize) &&
              wishFontSize > 0 &&
              colWidth < wishFontSize * MIN_COLUMN_WIDTH_EM
            ) {
              return false
            }
          }

          const contentRect = contentEl.getBoundingClientRect()
          const wishRect = wishEl.getBoundingClientRect()
          const horizontalOverhang = Math.max(
            0,
            contentEl.scrollWidth - contentEl.clientWidth - 1,
            wishEl.scrollWidth - wishEl.clientWidth - 1,
          )
          const verticalOverhang = Math.max(
            0,
            contentEl.scrollHeight - contentEl.clientHeight - 1,
            wishEl.scrollHeight - wishEl.clientHeight - 1,
          )
          return fitsWithinBounds({
            availableWidth: innerRect.width,
            availableHeight: innerRect.height,
            contentWidth: Math.max(contentRect.width, wishRect.width) + horizontalOverhang,
            contentHeight: contentRect.height + verticalOverhang,
          })
        },
      })

      applyCandidate(result.columns, result.scale)
      if (result.columns > 1) {
        innerEl.setAttribute('data-wish-columns', String(result.columns))
      } else {
        innerEl.removeAttribute('data-wish-columns')
      }
      if (result.overflows) {
        innerEl.setAttribute('data-overflow', 'true')
      } else {
        innerEl.removeAttribute('data-overflow')
      }
    }

    applyFit()

    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            const rect = innerEl.getBoundingClientRect()
            if (
              Math.abs(rect.width - lastInnerWidth) >= 0.5 ||
              Math.abs(rect.height - lastInnerHeight) >= 0.5
            ) {
              applyFit()
            }
          })
        : null
    observer?.observe(innerEl)

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          applyFit()
        }
      })
    }

    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [recipient, message, sender, densityClass, theme, wishLineCount])

  return (
    <article ref={cardRef} className={classes} aria-label="Christmas card preview">
      <div ref={innerRef} className="card-inner">
        <div ref={contentRef} className="card-content">
          <p className="card-kicker">
            <span aria-hidden="true">❄</span>
            Merry Christmas
            <span aria-hidden="true">❄</span>
          </p>
          <h2 className="card-to">{recipient.length > 0 ? recipient : 'Someone special'}</h2>
          <p ref={wishRef} className={`card-wish${message.length === 0 ? ' is-placeholder' : ''}`}>
            {message.length > 0 ? message : 'Your wish will appear here.'}
          </p>
          {sender.length > 0 ? <p className="card-from">From {sender}</p> : null}
        </div>
      </div>
    </article>
  )
}
