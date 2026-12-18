export const SINGLE_COLUMN_MIN_SCALE = 0.45
export const MIN_FIT_SCALE = 0.2
export const MAX_FIT_SCALE = 1
export const FIT_SEARCH_ITERATIONS = 10
export const FIT_EPSILON_PX = 0.5
export const COLUMN_IMPROVEMENT_EPSILON = 0.01
export const MIN_COLUMN_WIDTH_EM = 1.35
export const CANDIDATE_WISH_COLUMNS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18] as const

export type CardDensityClass = '' | 'card-long' | 'card-dense'

export interface FitScaleOptions {
  minScale?: number
  maxScale?: number
  iterations?: number
  fits: (scale: number) => boolean
}

export interface FitScaleResult {
  scale: number
  overflows: boolean
}

export interface FitLayoutOptions {
  lineCount: number
  singleColumnMinScale?: number
  minScale?: number
  maxScale?: number
  iterations?: number
  fits: (columns: number, scale: number) => boolean
}

export interface FitLayoutResult {
  columns: number
  scale: number
  overflows: boolean
}

export interface BoxMeasurements {
  availableWidth: number
  availableHeight: number
  contentWidth: number
  contentHeight: number
}

export function countLines(text: string): number {
  return text.length > 0 ? text.split(/\r\n|\r|\n/).length : 1
}

export function getCardDensityClass(
  recipient: string,
  message: string,
  sender: string,
): CardDensityClass {
  const lineCount = countLines(message)
  const totalLength = recipient.length + message.length + sender.length
  if (message.length > 190 || lineCount > 7 || totalLength > 240) {
    return 'card-dense'
  }
  if (message.length > 110 || lineCount > 4 || recipient.length > 28 || sender.length > 28) {
    return 'card-long'
  }
  return ''
}

export function fitsWithinBounds(
  { availableWidth, availableHeight, contentWidth, contentHeight }: BoxMeasurements,
  epsilon: number = FIT_EPSILON_PX,
): boolean {
  if (availableWidth <= 0 || availableHeight <= 0) {
    return true
  }
  return contentWidth <= availableWidth + epsilon && contentHeight <= availableHeight + epsilon
}

export function findFitScale({
  minScale = MIN_FIT_SCALE,
  maxScale = MAX_FIT_SCALE,
  iterations = FIT_SEARCH_ITERATIONS,
  fits,
}: FitScaleOptions): FitScaleResult {
  if (minScale >= maxScale) {
    return { scale: maxScale, overflows: !fits(maxScale) }
  }

  if (fits(maxScale)) {
    return { scale: maxScale, overflows: false }
  }

  if (!fits(minScale)) {
    return { scale: minScale, overflows: true }
  }

  let lo = minScale
  let hi = maxScale
  for (let i = 0; i < iterations; i += 1) {
    const mid = (lo + hi) / 2
    if (fits(mid)) {
      lo = mid
    } else {
      hi = mid
    }
  }

  const rounded = Math.max(minScale, Math.floor(lo * 1000) / 1000)
  return { scale: rounded, overflows: false }
}

export function getWishColumnGap(columns: number, availableWidth: number): number {
  if (columns <= 1 || availableWidth <= 0) {
    return 0
  }
  const maxGapForBudget = (availableWidth * 0.18) / (columns - 1)
  const idealGap = availableWidth * 0.045
  return Math.max(2, Math.min(idealGap, maxGapForBudget))
}

export function getCandidateWishColumns(lineCount: number): number[] {
  if (lineCount <= 1) {
    return [1]
  }
  return CANDIDATE_WISH_COLUMNS.filter((c) => c === 1 || c <= lineCount)
}

export function findFitLayout({
  lineCount,
  singleColumnMinScale = SINGLE_COLUMN_MIN_SCALE,
  minScale = MIN_FIT_SCALE,
  maxScale = MAX_FIT_SCALE,
  iterations = FIT_SEARCH_ITERATIONS,
  fits,
}: FitLayoutOptions): FitLayoutResult {
  const singlePreferred = findFitScale({
    minScale: singleColumnMinScale,
    maxScale,
    iterations,
    fits: (scale) => fits(1, scale),
  })
  if (!singlePreferred.overflows) {
    return { columns: 1, scale: singlePreferred.scale, overflows: false }
  }

  let best: FitLayoutResult | null = null
  for (const columns of getCandidateWishColumns(lineCount)) {
    const searchMax = columns === 1 ? singleColumnMinScale : maxScale
    const probeFloor = best ? best.scale + COLUMN_IMPROVEMENT_EPSILON : minScale
    if (probeFloor > searchMax) {
      continue
    }
    if (!fits(columns, probeFloor)) {
      continue
    }

    const found = findFitScale({
      minScale: probeFloor,
      maxScale: searchMax,
      iterations,
      fits: (scale) => fits(columns, scale),
    })
    if (!found.overflows && (!best || found.scale > best.scale)) {
      best = { columns, scale: found.scale, overflows: false }
      if (best.scale + COLUMN_IMPROVEMENT_EPSILON > maxScale) {
        break
      }
    }
  }

  return best ?? { columns: 1, scale: minScale, overflows: true }
}
