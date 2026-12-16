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
  const classes = isEmpty ? `card theme-${theme} card-empty` : `card theme-${theme}`

  return (
    <article className={classes} aria-label="Christmas card preview">
      <p className="card-kicker">
        <span aria-hidden="true">❄</span>
        Merry Christmas
        <span aria-hidden="true">❄</span>
      </p>
      <h2 className="card-to">{recipient.length > 0 ? recipient : 'Someone special'}</h2>
      <p className={`card-wish${message.length === 0 ? ' is-placeholder' : ''}`}>
        {message.length > 0 ? message : 'Your wish will appear here.'}
      </p>
      {sender.length > 0 ? <p className="card-from">From {sender}</p> : null}
    </article>
  )
}
