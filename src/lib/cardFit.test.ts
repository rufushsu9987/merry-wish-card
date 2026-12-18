import { describe, expect, it } from 'vitest'
import {
  COLUMN_IMPROVEMENT_EPSILON,
  countLines,
  findFitLayout,
  findFitScale,
  fitsWithinBounds,
  getCandidateWishColumns,
  getCardDensityClass,
  getWishColumnGap,
  MIN_FIT_SCALE,
  SINGLE_COLUMN_MIN_SCALE,
} from './cardFit'

describe('countLines', () => {
  it('returns 1 for empty and single-line text', () => {
    expect(countLines('')).toBe(1)
    expect(countLines('Merry Christmas')).toBe(1)
  })

  it('handles LF, CRLF, and CR line breaks', () => {
    expect(countLines('a\nb\r\nc\rd')).toBe(4)
  })

  it('counts 100 one-character lines, alternating blank lines, and 140 newlines', () => {
    expect(countLines('a\n'.repeat(100).trim())).toBe(100)
    expect(countLines('a\n\n'.repeat(70).trim())).toBe(139)
    expect(countLines('\n'.repeat(140))).toBe(141)
  })
})

describe('getCardDensityClass', () => {
  it('returns empty class for empty and short cards', () => {
    expect(getCardDensityClass('', '', '')).toBe('')
    expect(getCardDensityClass('Alex', 'Merry Christmas!', 'Sam')).toBe('')
  })

  it('returns card-long for medium text or 5-7 lines or long names', () => {
    expect(getCardDensityClass('Alex', 'x'.repeat(111), 'Sam')).toBe('card-long')
    expect(getCardDensityClass('Alex', 'a\nb\nc\nd\ne', 'Sam')).toBe('card-long')
    expect(getCardDensityClass('A'.repeat(29), 'Merry Christmas', 'Sam')).toBe('card-long')
    expect(getCardDensityClass('Alex', 'Merry Christmas', 'S'.repeat(29))).toBe('card-long')
  })

  it('returns card-dense for long messages, >7 lines, >240 total chars, or 100-line wishes', () => {
    expect(getCardDensityClass('Alex', 'x'.repeat(191), 'Sam')).toBe('card-dense')
    expect(getCardDensityClass('Alex', 'a\n'.repeat(8).trim(), 'Sam')).toBe('card-dense')
    expect(getCardDensityClass('A'.repeat(60), 'x'.repeat(130), 'S'.repeat(60))).toBe('card-dense')
    expect(getCardDensityClass('Alex', 'a\n'.repeat(100).trim(), 'Sam')).toBe('card-dense')
  })
})

describe('fitsWithinBounds', () => {
  it('accepts content within bounds and subpixel epsilon', () => {
    expect(
      fitsWithinBounds({
        availableWidth: 200,
        availableHeight: 260,
        contentWidth: 200,
        contentHeight: 260.4,
      }),
    ).toBe(true)
  })

  it('rejects vertical or horizontal overflow beyond epsilon', () => {
    expect(
      fitsWithinBounds({
        availableWidth: 200,
        availableHeight: 260,
        contentWidth: 200,
        contentHeight: 261,
      }),
    ).toBe(false)
    expect(
      fitsWithinBounds({
        availableWidth: 200,
        availableHeight: 260,
        contentWidth: 201,
        contentHeight: 100,
      }),
    ).toBe(false)
  })

  it('guards against zero or negative unmeasured container bounds', () => {
    expect(
      fitsWithinBounds({
        availableWidth: 0,
        availableHeight: 260,
        contentWidth: 100,
        contentHeight: 300,
      }),
    ).toBe(true)
    expect(
      fitsWithinBounds({
        availableWidth: 200,
        availableHeight: 0,
        contentWidth: 100,
        contentHeight: 300,
      }),
    ).toBe(true)
  })
})

describe('findFitScale', () => {
  it('returns scale 1 in a single probe when content fits at full size', () => {
    let probes = 0
    const result = findFitScale({
      fits: () => {
        probes += 1
        return true
      },
    })
    expect(result).toEqual({ scale: 1, overflows: false })
    expect(probes).toBe(1)
  })

  it('returns minScale with overflows=true in two probes when extreme multi-line content overflows', () => {
    let probes = 0
    // Simulates 100 one-character lines requiring ~1500px at scale 1 in a 260px frame.
    const result = findFitScale({
      fits: (scale) => {
        probes += 1
        return 1500 * scale <= 260
      },
    })
    expect(result).toEqual({ scale: MIN_FIT_SCALE, overflows: true })
    expect(probes).toBe(2)
  })

  it('binary-searches to the highest fitting scale without exceeding the fit boundary', () => {
    const scenarios = [
      { label: 'wrapped prose / CJK / emoji', threshold: 0.783 },
      { label: 'multi-line + max 60-char to/from', threshold: 0.612 },
      { label: 'tight 320px viewport fit', threshold: 0.451 },
    ]

    for (const scenario of scenarios) {
      const fits = (scale: number) => scale <= scenario.threshold
      const result = findFitScale({ fits })
      expect(result.overflows).toBe(false)
      expect(fits(result.scale)).toBe(true)
      expect(result.scale).toBeGreaterThanOrEqual(scenario.threshold - 0.003)
      expect(result.scale).toBeLessThanOrEqual(scenario.threshold)
    }
  })

  it('handles minScale >= maxScale safely', () => {
    expect(findFitScale({ minScale: 1, maxScale: 1, fits: () => true })).toEqual({
      scale: 1,
      overflows: false,
    })
    expect(findFitScale({ minScale: 1, maxScale: 1, fits: () => false })).toEqual({
      scale: 1,
      overflows: true,
    })
  })
})

describe('getWishColumnGap & getCandidateWishColumns', () => {
  it('returns 0 gap for single column or non-positive width', () => {
    expect(getWishColumnGap(1, 200)).toBe(0)
    expect(getWishColumnGap(4, 0)).toBe(0)
  })

  it('caps column gap within 18% budget and enforces minimum 2px', () => {
    expect(getWishColumnGap(2, 200)).toBeCloseTo(9, 5)
    expect(getWishColumnGap(10, 200)).toBeCloseTo(4, 5)
    expect(getWishColumnGap(18, 100)).toBe(2)
  })

  it('returns [1] for single-line wishes and filters candidates by lineCount', () => {
    expect(getCandidateWishColumns(1)).toEqual([1])
    expect(getCandidateWishColumns(5)).toEqual([1, 2, 3, 4, 5])
    expect(getCandidateWishColumns(140)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18])
  })
})

describe('findFitLayout', () => {
  it('keeps normal/medium wishes single-column at >= SINGLE_COLUMN_MIN_SCALE without multi-column probes', () => {
    const probedColumns = new Set<number>()
    const result = findFitLayout({
      lineCount: 10,
      fits: (columns, scale) => {
        probedColumns.add(columns)
        return columns === 1 && scale <= 0.72
      },
    })
    expect(result.columns).toBe(1)
    expect(result.overflows).toBe(false)
    expect(result.scale).toBeGreaterThanOrEqual(0.715)
    expect(result.scale).toBeLessThanOrEqual(0.72)
    expect(Array.from(probedColumns)).toEqual([1])
  })

  it('keeps single-line dense wishes single-column below SINGLE_COLUMN_MIN_SCALE', () => {
    const result = findFitLayout({
      lineCount: 1,
      fits: (columns, scale) => columns === 1 && scale <= 0.38,
    })
    expect(result.columns).toBe(1)
    expect(result.overflows).toBe(false)
    expect(result.scale).toBeGreaterThanOrEqual(0.375)
    expect(result.scale).toBeLessThanOrEqual(0.38)
  })

  it('selects multi-column with highest readable scale for 140-line wishes', () => {
    const availableHeight = 231
    const availableWidth = 155
    const result = findFitLayout({
      lineCount: 140,
      fits: (columns, scale) => {
        const fontSize = 11.5 * scale
        const lineHeight = fontSize * 1.15
        const gap = getWishColumnGap(columns, availableWidth)
        const colWidth = (availableWidth - (columns - 1) * gap) / columns
        if (columns > 1 && colWidth < fontSize * 1.35) return false
        const rows = Math.ceil(140 / columns)
        const headerFooter = 40 * scale
        return rows * lineHeight + headerFooter <= availableHeight
      },
    })
    expect(result.overflows).toBe(false)
    expect(result.columns).toBeGreaterThan(1)
    expect(result.scale).toBeGreaterThan(SINGLE_COLUMN_MIN_SCALE)
  })

  it('selects multi-column and fits alternating blank-line and 279-line wishes', () => {
    const availableHeight = 200
    const availableWidth = 140
    for (const lineCount of [139, 279]) {
      const result = findFitLayout({
        lineCount,
        fits: (columns, scale) => {
          const fontSize = 11 * scale
          const lineHeight = fontSize * 1.15
          const gap = getWishColumnGap(columns, availableWidth)
          const colWidth = (availableWidth - (columns - 1) * gap) / columns
          if (columns > 1 && colWidth < fontSize * 1.35) return false
          const rows = Math.ceil(lineCount / columns)
          return rows * lineHeight + 50 * scale <= availableHeight
        },
      })
      expect(result.overflows).toBe(false)
      expect(result.columns).toBeGreaterThan(1)
      expect(result.scale).toBeGreaterThanOrEqual(MIN_FIT_SCALE)
    }
  })

  it('prefers fewer columns when higher column counts do not beat COLUMN_IMPROVEMENT_EPSILON', () => {
    const result = findFitLayout({
      lineCount: 20,
      fits: (columns, scale) => {
        if (columns === 1) return scale <= 0.35
        if (columns === 2) return scale <= 0.7
        return scale <= 0.7 + COLUMN_IMPROVEMENT_EPSILON * 0.5
      },
    })
    expect(result.overflows).toBe(false)
    expect(result.columns).toBe(2)
  })

  it('returns overflows=true at MIN_FIT_SCALE when even maximum columns cannot fit', () => {
    const result = findFitLayout({
      lineCount: 50,
      fits: () => false,
    })
    expect(result).toEqual({ columns: 1, scale: MIN_FIT_SCALE, overflows: true })
  })
})
