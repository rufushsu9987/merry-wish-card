import {
  countLines,
  getCandidateWishColumns,
  getWishColumnGap,
  MIN_COLUMN_WIDTH_EM,
} from './cardFit'
import type { CardInput } from './shareLink'
import { getThemeImageUrl, getThemePalette, resolveTheme } from './themes'

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350
export const EXPORT_FILENAME = 'merry-wish-card.png'
export const EXPORT_ERROR_MESSAGE =
  'Could not create the image. Please try again or take a screenshot.'

const SERIF_FONT = 'Palatino, "Palatino Linotype", Georgia, serif'
const SANS_FONT = '"Segoe UI", system-ui, sans-serif'

const TOKEN_PATTERN =
  /\s+|[\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]+/gu

const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

interface LayoutStep {
  scale: number
  toLineRatio: number
  wishLineRatio: number
  fromLineRatio: number
  gapScale: number
}

const LAYOUT_STEPS: readonly LayoutStep[] = [
  ...[1, 0.88, 0.78, 0.7, 0.62, 0.54, 0.46, 0.4].map((scale) => ({
    scale,
    toLineRatio: 1.22,
    wishLineRatio: 1.5,
    fromLineRatio: 1.3,
    gapScale: 1,
  })),
  { scale: 0.4, toLineRatio: 1.16, wishLineRatio: 1.32, fromLineRatio: 1.2, gapScale: 0.8 },
  { scale: 0.4, toLineRatio: 1.12, wishLineRatio: 1.18, fromLineRatio: 1.15, gapScale: 0.65 },
]

const MULTI_COLUMN_SCALES = [
  1, 0.92, 0.85, 0.78, 0.72, 0.66, 0.6, 0.55, 0.5, 0.45, 0.4, 0.36, 0.32, 0.28, 0.24, 0.2,
] as const

function splitGraphemes(value: string): string[] {
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

function fitLineWithEllipsis(
  line: string,
  maxWidth: number,
  measureWidth: (value: string) => number,
): string {
  const ellipsis = '…'
  const graphemes = splitGraphemes(line.trimEnd())
  while (graphemes.length > 0) {
    const candidate = `${graphemes.join('').trimEnd()}${ellipsis}`
    if (measureWidth(candidate) <= maxWidth) return candidate
    graphemes.pop()
  }
  return ellipsis
}

const BACKDROP_DOTS: ReadonlyArray<readonly [number, number, number]> = [
  [120, 140, 4],
  [260, 75, 2.5],
  [460, 48, 3],
  [790, 56, 3.5],
  [960, 110, 4],
  [54, 420, 3],
  [1030, 390, 3.5],
  [48, 860, 3.5],
  [1024, 910, 3],
  [135, 1298, 4],
  [540, 1310, 2.5],
  [945, 1295, 4],
]

export function wrapText(
  text: string,
  maxWidth: number,
  measureWidth: (value: string) => number,
): string[] {
  const paragraphs = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n').split('\n')
  const lines: string[] = []

  for (const paragraph of paragraphs) {
    if (paragraph.length === 0) {
      lines.push('')
      continue
    }

    const tokens = paragraph.match(TOKEN_PATTERN) ?? []
    let current = ''
    let pendingSpace = ''

    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        if (current.length > 0) pendingSpace = token
        continue
      }

      if (current.length > 0) {
        const candidate = `${current}${pendingSpace}${token}`
        if (measureWidth(candidate) <= maxWidth) {
          current = candidate
          pendingSpace = ''
          continue
        }
        lines.push(current)
        current = ''
        pendingSpace = ''
      }

      if (measureWidth(token) <= maxWidth) {
        current = token
        continue
      }

      // Break over-wide tokens by grapheme cluster so long words wrap and emoji sequences stay intact.
      let chunk = ''
      for (const grapheme of splitGraphemes(token)) {
        const next = `${chunk}${grapheme}`
        if (chunk.length > 0 && measureWidth(next) > maxWidth) {
          lines.push(chunk)
          chunk = grapheme
        } else {
          chunk = next
        }
      }
      current = chunk
    }

    if (current.length > 0 || lines.length === 0) {
      lines.push(current)
    } else if (paragraph.trim().length === 0) {
      lines.push('')
    }
  }

  return lines
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

export type TextRole = 'to' | 'wish' | 'from'

export interface CardLayoutInput {
  to: string
  wish: string
  from: string
  contentWidth: number
  maxContentHeight: number
  measureWidth: (role: TextRole, fontSize: number, text: string) => number
}

export interface CardTextLayout {
  toFontSize: number
  toLineHeight: number
  toLines: string[]
  wishFontSize: number
  wishLineHeight: number
  wishLines: string[]
  wishColumns: string[][]
  wishColumnCount: number
  wishColumnWidth: number
  wishColumnGap: number
  fromFontSize: number
  fromLineHeight: number
  fromLines: string[]
  gapAfterTo: number
  gapBeforeFrom: number
  totalHeight: number
  truncated: boolean
}

function splitIntoColumns(lines: readonly string[], columnCount: number): string[][] {
  if (lines.length === 0) return []
  if (columnCount <= 1) return [[...lines]]
  const count = Math.min(columnCount, lines.length)
  const rowsPerColumn = Math.ceil(lines.length / count)
  const columns: string[][] = []
  for (let i = 0; i < lines.length; i += rowsPerColumn) {
    columns.push(lines.slice(i, i + rowsPerColumn))
  }
  return columns
}

function computeTotalHeight(
  toLines: readonly string[],
  toLineHeight: number,
  gapAfterTo: number,
  wishRowCount: number,
  wishLineHeight: number,
  fromLines: readonly string[],
  fromLineHeight: number,
  gapBeforeFrom: number,
): number {
  return (
    toLines.length * toLineHeight +
    (wishRowCount > 0 ? gapAfterTo + wishRowCount * wishLineHeight : 0) +
    (fromLines.length > 0 ? gapBeforeFrom + fromLines.length * fromLineHeight : 0)
  )
}

function trimLinesToFit(
  lines: readonly string[],
  maxLines: number,
  maxWidth: number,
  measureWidth: (value: string) => number,
): string[] {
  if (maxLines <= 0 || lines.length === 0) return []
  if (lines.length <= maxLines) return [...lines]
  const kept = lines.slice(0, maxLines)
  kept[kept.length - 1] = fitLineWithEllipsis(kept[kept.length - 1], maxWidth, measureWidth)
  return kept
}

export function layoutCardText({
  to,
  wish,
  from,
  contentWidth,
  maxContentHeight,
  measureWidth,
}: CardLayoutInput): CardTextLayout {
  let chosen: Omit<CardTextLayout, 'truncated'> | null = null

  // Phase 1: preserve exact single-column layout for normal/medium/poem wishes.
  for (const step of LAYOUT_STEPS) {
    const toFontSize = Math.round(56 * step.scale)
    const toLineHeight = Math.round(toFontSize * step.toLineRatio)
    const wishFontSize = Math.round(38 * step.scale)
    const wishLineHeight = Math.round(wishFontSize * step.wishLineRatio)
    const fromFontSize = Math.round(36 * step.scale)
    const fromLineHeight = Math.round(fromFontSize * step.fromLineRatio)
    const gapAfterTo = Math.round(32 * step.scale * step.gapScale)
    const gapBeforeFrom = from.length > 0 ? Math.round(44 * step.scale * step.gapScale) : 0

    const toLines = wrapText(to, contentWidth, (s) => measureWidth('to', toFontSize, s))
    const wishLines = wrapText(wish, contentWidth, (s) => measureWidth('wish', wishFontSize, s))
    const wishColumns = wishLines.length > 0 ? [wishLines] : []
    const fromLines =
      from.length > 0
        ? wrapText(`From ${from}`, contentWidth, (s) => measureWidth('from', fromFontSize, s))
        : []

    const totalHeight = computeTotalHeight(
      toLines,
      toLineHeight,
      gapAfterTo,
      wishLines.length,
      wishLineHeight,
      fromLines,
      fromLineHeight,
      gapBeforeFrom,
    )

    chosen = {
      toFontSize,
      toLineHeight,
      toLines,
      wishFontSize,
      wishLineHeight,
      wishLines,
      wishColumns,
      wishColumnCount: 1,
      wishColumnWidth: contentWidth,
      wishColumnGap: 0,
      fromFontSize,
      fromLineHeight,
      fromLines,
      gapAfterTo,
      gapBeforeFrom,
      totalHeight,
    }

    if (totalHeight <= maxContentHeight) {
      return { ...chosen, truncated: false }
    }
  }

  // Phase 2: try multi-column wish flow and extended scale down to 0.2.
  const buildColumnLayout = (
    columns: number,
    wishColumnWidth: number,
    wishColumnGap: number,
    scale: number,
  ): Omit<CardTextLayout, 'truncated'> | null => {
    const toFontSize = Math.max(6, Math.round(56 * scale))
    const wishFontSize = Math.max(6, Math.round(38 * scale))
    const fromFontSize = Math.max(6, Math.round(36 * scale))
    if (columns > 1 && wishColumnWidth < wishFontSize * MIN_COLUMN_WIDTH_EM) {
      return null
    }

    const toLineRatio = 1.1 + 0.12 * scale
    const wishLineRatio = 1.14 + 0.24 * scale
    const fromLineRatio = 1.12 + 0.16 * scale
    const gapScale = 0.55 + 0.45 * scale
    const toLineHeight = Math.max(toFontSize + 1, Math.round(toFontSize * toLineRatio))
    const wishLineHeight = Math.max(wishFontSize + 1, Math.round(wishFontSize * wishLineRatio))
    const fromLineHeight = Math.max(fromFontSize + 1, Math.round(fromFontSize * fromLineRatio))
    const gapAfterTo = Math.round(32 * scale * gapScale)
    const gapBeforeFrom = from.length > 0 ? Math.round(44 * scale * gapScale) : 0

    const toLines = wrapText(to, contentWidth, (s) => measureWidth('to', toFontSize, s))
    const wishLines = wrapText(wish, wishColumnWidth, (s) =>
      measureWidth('wish', wishFontSize, s),
    )
    if (
      columns > 1 &&
      wishLines.some(
        (line) => line.length > 0 && measureWidth('wish', wishFontSize, line) > wishColumnWidth + 0.5,
      )
    ) {
      return null
    }

    const wishColumns = splitIntoColumns(wishLines, columns)
    const wishRowCount =
      wishColumns.length > 0 ? Math.max(...wishColumns.map((col) => col.length)) : 0
    const fromLines =
      from.length > 0
        ? wrapText(`From ${from}`, contentWidth, (s) => measureWidth('from', fromFontSize, s))
        : []

    const totalHeight = computeTotalHeight(
      toLines,
      toLineHeight,
      gapAfterTo,
      wishRowCount,
      wishLineHeight,
      fromLines,
      fromLineHeight,
      gapBeforeFrom,
    )
    if (totalHeight > maxContentHeight) {
      return null
    }

    return {
      toFontSize,
      toLineHeight,
      toLines,
      wishFontSize,
      wishLineHeight,
      wishLines,
      wishColumns,
      wishColumnCount: columns,
      wishColumnWidth,
      wishColumnGap,
      fromFontSize,
      fromLineHeight,
      fromLines,
      gapAfterTo,
      gapBeforeFrom,
      totalHeight,
    }
  }

  let best: { scale: number; layout: Omit<CardTextLayout, 'truncated'> } | null = null
  for (const columns of getCandidateWishColumns(countLines(wish))) {
    const wishColumnGap = getWishColumnGap(columns, contentWidth)
    const wishColumnWidth = (contentWidth - (columns - 1) * wishColumnGap) / columns
    const eligibleScales = MULTI_COLUMN_SCALES.filter(
      (scale) => !(columns === 1 && scale >= 0.4) && (!best || scale > best.scale),
    )
    if (eligibleScales.length === 0) {
      continue
    }
    const minEligibleScale = eligibleScales[eligibleScales.length - 1]
    const minLayout = buildColumnLayout(columns, wishColumnWidth, wishColumnGap, minEligibleScale)
    if (!minLayout) {
      continue
    }

    let matched = false
    for (const scale of eligibleScales) {
      if (scale === minEligibleScale) {
        best = { scale, layout: minLayout }
        matched = true
        break
      }
      const layout = buildColumnLayout(columns, wishColumnWidth, wishColumnGap, scale)
      if (layout) {
        best = { scale, layout }
        matched = true
        break
      }
    }
    if (matched && best && best.scale === MULTI_COLUMN_SCALES[0]) {
      break
    }
  }

  if (best) {
    return { ...best.layout, truncated: false }
  }

  // Phase 3: defensive truncation fallback for impossible bounds / oversized inputs.
  const base = chosen!
  const fixedHeight = computeTotalHeight(
    base.toLines,
    base.toLineHeight,
    base.gapAfterTo,
    0,
    base.wishLineHeight,
    base.fromLines,
    base.fromLineHeight,
    base.gapBeforeFrom,
  )
  const maxWishLines = Math.floor(
    (maxContentHeight - fixedHeight - base.gapAfterTo) / base.wishLineHeight,
  )

  if (maxWishLines >= 1 && base.wishLines.length > maxWishLines) {
    const wishLines = trimLinesToFit(base.wishLines, maxWishLines, contentWidth, (s) =>
      measureWidth('wish', base.wishFontSize, s),
    )
    const wishColumns = wishLines.length > 0 ? [wishLines] : []
    const totalHeight = computeTotalHeight(
      base.toLines,
      base.toLineHeight,
      base.gapAfterTo,
      wishLines.length,
      base.wishLineHeight,
      base.fromLines,
      base.fromLineHeight,
      base.gapBeforeFrom,
    )
    return {
      ...base,
      wishLines,
      wishColumns,
      wishColumnCount: 1,
      wishColumnWidth: contentWidth,
      wishColumnGap: 0,
      totalHeight,
      truncated: true,
    }
  }

  // Fallback for extremely constrained heights: drop wish lines first, then trim from/to.
  let fromLines = base.fromLines
  let gapBeforeFrom = base.gapBeforeFrom
  const toHeight = base.toLines.length * base.toLineHeight

  if (fromLines.length > 0) {
    const maxFromLines = Math.floor(
      (maxContentHeight - toHeight - gapBeforeFrom) / base.fromLineHeight,
    )
    if (maxFromLines >= 1) {
      fromLines = trimLinesToFit(fromLines, maxFromLines, contentWidth, (s) =>
        measureWidth('from', base.fromFontSize, s),
      )
    } else {
      fromLines = []
      gapBeforeFrom = 0
    }
  }

  const remainingForTo =
    maxContentHeight -
    (fromLines.length > 0 ? gapBeforeFrom + fromLines.length * base.fromLineHeight : 0)
  const maxToLines = Math.max(0, Math.floor(remainingForTo / base.toLineHeight))
  const toLines = trimLinesToFit(base.toLines, maxToLines, contentWidth, (s) =>
    measureWidth('to', base.toFontSize, s),
  )

  const totalHeight = computeTotalHeight(
    toLines,
    base.toLineHeight,
    0,
    0,
    base.wishLineHeight,
    fromLines,
    base.fromLineHeight,
    gapBeforeFrom,
  )

  return {
    ...base,
    toLines,
    wishLines: [],
    wishColumns: [],
    wishColumnCount: 1,
    wishColumnWidth: contentWidth,
    wishColumnGap: 0,
    fromLines,
    gapAfterTo: 0,
    gapBeforeFrom,
    totalHeight,
    truncated: true,
  }
}

const IMAGE_LOAD_TIMEOUT_MS = 8000

export function loadThemeImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') {
    return Promise.resolve(null)
  }

  return new Promise((resolve) => {
    const img = new Image()
    let settled = false
    const timer = globalThis.setTimeout(() => {
      finish(null)
    }, IMAGE_LOAD_TIMEOUT_MS)

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return
      settled = true
      globalThis.clearTimeout(timer)
      img.onload = null
      img.onerror = null
      resolve(result)
    }

    img.onload = () => {
      finish(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null)
    }
    img.onerror = () => {
      finish(null)
    }
    img.src = src
  })
}

function getImageDimensions(
  image: CanvasImageSource,
): { width: number; height: number } | null {
  const candidate = image as {
    naturalWidth?: unknown
    naturalHeight?: unknown
    width?: unknown
    height?: unknown
  }
  const width =
    typeof candidate.naturalWidth === 'number' && candidate.naturalWidth > 0
      ? candidate.naturalWidth
      : typeof candidate.width === 'number'
        ? candidate.width
        : 0
  const height =
    typeof candidate.naturalHeight === 'number' && candidate.naturalHeight > 0
      ? candidate.naturalHeight
      : typeof candidate.height === 'number'
        ? candidate.height
        : 0
  return width > 0 && height > 0 ? { width, height } : null
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  dims: { width: number; height: number },
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const srcRatio = dims.width / dims.height
  const dstRatio = dw / dh
  let sx = 0
  let sy = 0
  let sw = dims.width
  let sh = dims.height

  if (srcRatio > dstRatio) {
    sw = dims.height * dstRatio
    sx = (dims.width - sw) / 2
  } else if (srcRatio < dstRatio) {
    sh = dims.width / dstRatio
    sy = (dims.height - sh) / 2
  }

  ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh)
}

export function drawCardToCanvas(
  ctx: CanvasRenderingContext2D,
  card: CardInput,
  themeImage?: CanvasImageSource | null,
): void {
  const palette = getThemePalette(resolveTheme(card.th))
  const imageDims = themeImage ? getImageDimensions(themeImage) : null
  const hasArtwork = Boolean(themeImage && imageDims)

  const backdrop = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT)
  backdrop.addColorStop(0, palette.backdropTop)
  backdrop.addColorStop(1, palette.backdropBottom)
  ctx.fillStyle = backdrop
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  ctx.fillStyle = palette.backdropDot
  for (const [dx, dy, radius] of BACKDROP_DOTS) {
    ctx.beginPath()
    ctx.arc(dx, dy, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  const cardX = hasArtwork ? 90 : 72
  const cardY = hasArtwork ? 72 : 84
  const cardW = hasArtwork ? 900 : CARD_WIDTH - cardX * 2
  const cardH = hasArtwork ? 1205 : CARD_HEIGHT - cardY * 2

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)'
  ctx.shadowBlur = 42
  ctx.shadowOffsetY = 18
  const cardFill = ctx.createLinearGradient(0, cardY, 0, cardY + cardH)
  cardFill.addColorStop(0, palette.cardTop)
  cardFill.addColorStop(1, palette.cardBottom)
  ctx.fillStyle = cardFill
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 36)
  ctx.fill()
  ctx.restore()

  if (hasArtwork && themeImage && imageDims) {
    ctx.save()
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 36)
    ctx.clip()
    drawImageCover(ctx, themeImage, imageDims, cardX, cardY, cardW, cardH)
    ctx.restore()
  } else {
    ctx.lineWidth = 3
    ctx.strokeStyle = palette.border
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 36)
    ctx.stroke()

    ctx.lineWidth = 1.5
    ctx.strokeStyle = palette.innerBorder
    roundRectPath(ctx, cardX + 24, cardY + 24, cardW - 48, cardH - 48, 22)
    ctx.stroke()
  }

  const centerX = CARD_WIDTH / 2
  const kickerY = hasArtwork ? cardY + 278 : cardY + 86

  ctx.fillStyle = palette.accent
  ctx.font = `${hasArtwork ? '600 20px' : '600 22px'} ${SANS_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const kickerText = '❄  MERRY CHRISTMAS  ❄'
  ctx.fillText(kickerText, centerX, kickerY)

  if (!hasArtwork) {
    const kickerWidth = ctx.measureText(kickerText).width
    ctx.strokeStyle = palette.innerBorder
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(cardX + 76, kickerY)
    ctx.lineTo(centerX - kickerWidth / 2 - 22, kickerY)
    ctx.moveTo(centerX + kickerWidth / 2 + 22, kickerY)
    ctx.lineTo(cardX + cardW - 76, kickerY)
    ctx.stroke()
  }

  const contentX = hasArtwork ? cardX + 207 : 148
  const contentWidth = hasArtwork ? cardW - 414 : CARD_WIDTH - contentX * 2
  const bodyTop = hasArtwork ? cardY + 324 : cardY + 150
  const bodyBottom = hasArtwork ? cardY + 924 : cardY + cardH - 120
  const availableHeight = bodyBottom - bodyTop

  const toText = card.t.trim() || 'Someone special'
  const wishText = card.w.trim() || 'Your wish will appear here.'
  const fromText = card.f?.trim() ?? ''

  const layout = layoutCardText({
    to: toText,
    wish: wishText,
    from: fromText,
    contentWidth,
    maxContentHeight: availableHeight,
    measureWidth: (role, fontSize, text) => {
      if (role === 'to') {
        ctx.font = `600 ${fontSize}px ${SERIF_FONT}`
      } else if (role === 'wish') {
        ctx.font = `400 ${fontSize}px ${SANS_FONT}`
      } else {
        ctx.font = `400 ${fontSize}px ${SERIF_FONT}`
      }
      return ctx.measureText(text).width
    },
  })

  let cursorY = bodyTop + Math.max(0, (availableHeight - layout.totalHeight) / 2)

  ctx.save()
  ctx.beginPath()
  ctx.rect(contentX, bodyTop, contentWidth, availableHeight)
  ctx.clip()

  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = palette.title
  ctx.font = `600 ${layout.toFontSize}px ${SERIF_FONT}`
  for (const line of layout.toLines) {
    ctx.fillText(line, contentX, cursorY)
    cursorY += layout.toLineHeight
  }

  if (layout.wishColumns.length > 0) {
    cursorY += layout.gapAfterTo
    ctx.fillStyle = palette.body
    ctx.font = `400 ${layout.wishFontSize}px ${SANS_FONT}`
    let maxRows = 0
    for (let colIndex = 0; colIndex < layout.wishColumns.length; colIndex += 1) {
      const colLines = layout.wishColumns[colIndex]
      const colX = contentX + colIndex * (layout.wishColumnWidth + layout.wishColumnGap)
      let colY = cursorY
      for (const line of colLines) {
        if (line.length > 0) {
          ctx.fillText(line, colX, colY)
        }
        colY += layout.wishLineHeight
      }
      if (colLines.length > maxRows) {
        maxRows = colLines.length
      }
    }
    cursorY += maxRows * layout.wishLineHeight
  }

  if (layout.fromLines.length > 0) {
    cursorY += layout.gapBeforeFrom
    ctx.textAlign = 'right'
    ctx.fillStyle = palette.signature
    ctx.font = `400 ${layout.fromFontSize}px ${SERIF_FONT}`
    for (const line of layout.fromLines) {
      ctx.fillText(line, contentX + contentWidth, cursorY)
      cursorY += layout.fromLineHeight
    }
  }

  ctx.restore()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.footer
  ctx.font = `${hasArtwork ? '500 18px' : '500 20px'} ${SANS_FONT}`
  ctx.fillText('Merry Wish Card', centerX, hasArtwork ? cardY + 964 : cardY + cardH - 58)
}

export async function downloadCardPng(card: CardInput): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('Document unavailable')
  }

  const theme = resolveTheme(card.th)
  const [, themeImage] = await Promise.all([
    Promise.resolve(document.fonts?.ready).catch(() => undefined),
    loadThemeImage(getThemeImageUrl(theme)),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D context unavailable')
  }

  drawCardToCanvas(ctx, card, themeImage)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result)
      } else {
        reject(new Error('toBlob returned null'))
      }
    }, 'image/png')
  })

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = EXPORT_FILENAME
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
