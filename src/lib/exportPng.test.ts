import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  drawCardToCanvas,
  layoutCardText,
  loadThemeImage,
  wrapText,
  type TextRole,
} from './exportPng'
import { getThemeImageUrl, getThemePalette, resolveTheme, THEMES } from './themes'

const fixedMeasure = (value: string) => Array.from(value).length * 10
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const graphemeMeasure = (value: string) =>
  Array.from(graphemeSegmenter.segment(value)).length * 10
const proportionalMeasure = (_role: TextRole, fontSize: number, text: string) =>
  Array.from(graphemeSegmenter.segment(text)).length * fontSize * 0.52

describe('wrapText', () => {
  it('wraps ASCII words without splitting words or keeping edge spaces', () => {
    expect(wrapText('Merry Christmas and a happy new year', 150, fixedMeasure)).toEqual([
      'Merry Christmas',
      'and a happy new',
      'year',
    ])
  })

  it('wraps CJK characters without spaces', () => {
    expect(wrapText('圣诞快乐祝你平安喜乐', 40, fixedMeasure)).toEqual([
      '圣诞快乐',
      '祝你平安',
      '喜乐',
    ])
  })

  it('wraps mixed ASCII and CJK text', () => {
    expect(wrapText('Hi 小明 圣诞快乐!', 60, fixedMeasure)).toEqual([
      'Hi 小明',
      '圣诞快乐!',
    ])
  })

  it('breaks an over-long single word across lines', () => {
    expect(wrapText('abcdefghij', 40, fixedMeasure)).toEqual(['abcd', 'efgh', 'ij'])
  })

  it('preserves emoji codepoints without splitting surrogate pairs', () => {
    expect(wrapText('🎄✨🎅🎁', 20, fixedMeasure)).toEqual(['🎄✨', '🎅🎁'])
  })

  it('keeps multi-codepoint grapheme clusters intact when breaking long tokens', () => {
    expect(wrapText('👨‍👩‍👧‍👦🎄👍🏽', 20, graphemeMeasure)).toEqual(['👨‍👩‍👧‍👦🎄', '👍🏽'])
  })

  it('preserves explicit newlines including blank lines', () => {
    expect(wrapText('Line 1\r\n\r\nLine 3\nLine 4', 100, fixedMeasure)).toEqual([
      'Line 1',
      '',
      'Line 3',
      'Line 4',
    ])
  })
})

describe('layoutCardText', () => {
  const contentWidth = 784
  const maxContentHeight = 912

  it('uses full scale for short cards without truncation', () => {
    const layout = layoutCardText({
      to: 'Alex',
      wish: 'Merry Christmas!',
      from: 'Sam',
      contentWidth,
      maxContentHeight,
      measureWidth: proportionalMeasure,
    })
    expect(layout.toFontSize).toBe(56)
    expect(layout.wishFontSize).toBe(38)
    expect(layout.truncated).toBe(false)
    expect(layout.totalHeight).toBeLessThanOrEqual(maxContentHeight)
  })

  it('scales down to fit a 30-line wish without overflowing', () => {
    const wish = 'a\n'.repeat(30).trim()
    const layout = layoutCardText({
      to: 'Alex',
      wish,
      from: 'Sam',
      contentWidth,
      maxContentHeight,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(false)
    expect(layout.wishLines).toHaveLength(30)
    expect(layout.totalHeight).toBeLessThanOrEqual(maxContentHeight)
  })

  it('shrinks line height at minimum scale to fit a 45-line wish', () => {
    const wish = 'a\n'.repeat(45).trim()
    const layout = layoutCardText({
      to: 'Alex',
      wish,
      from: 'Sam',
      contentWidth,
      maxContentHeight,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(false)
    expect(layout.wishLines).toHaveLength(45)
    expect(layout.totalHeight).toBeLessThanOrEqual(maxContentHeight)
  })

  it('fits extreme many-line wishes via multi-column layout without truncation', () => {
    const wish = 'a\n'.repeat(140).trim()
    const layout = layoutCardText({
      to: 'Alex',
      wish,
      from: 'Sam',
      contentWidth,
      maxContentHeight,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(false)
    expect(layout.wishColumnCount).toBeGreaterThan(1)
    expect(layout.wishColumns.flat()).toEqual(layout.wishLines)
    expect(layout.wishLines).toHaveLength(140)
    expect(layout.totalHeight).toBeLessThanOrEqual(maxContentHeight)
    expect(layout.fromLines).toEqual(['From Sam'])
    for (const line of layout.wishLines) {
      expect(proportionalMeasure('wish', layout.wishFontSize, line)).toBeLessThanOrEqual(
        layout.wishColumnWidth + 0.5,
      )
    }
  })

  it('fits a full-width last kept wish line with an ellipsis within contentWidth', () => {
    const fullLine = 'W'.repeat(90)
    const wish = Array.from({ length: 120 }, () => fullLine).join('\n')
    const layout = layoutCardText({
      to: 'Alex',
      wish,
      from: '',
      contentWidth,
      maxContentHeight: 300,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(true)
    expect(layout.totalHeight).toBeLessThanOrEqual(300)
    const lastLine = layout.wishLines.at(-1) ?? ''
    expect(lastLine.endsWith('…')).toBe(true)
    expect(proportionalMeasure('wish', layout.wishFontSize, lastLine)).toBeLessThanOrEqual(
      contentWidth,
    )
  })

  it('handles extremely small maxContentHeight without exceeding bounds', () => {
    const layout = layoutCardText({
      to: 'Alex',
      wish: 'Merry Christmas and happy new year!',
      from: 'Sam',
      contentWidth,
      maxContentHeight: 24,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(true)
    expect(layout.totalHeight).toBeLessThanOrEqual(24)
  })

  it('fits extreme valid wishes with 60-char to/from inside artwork safe bounds without truncation', () => {
    const artworkContentWidth = 486
    const artworkMaxHeight = 600
    const maxTo = 'A'.repeat(60)
    const maxFrom = 'B'.repeat(60)

    const cases = [
      { label: '100 lines', wish: 'a\n'.repeat(100).trim(), expectMultiCol: true },
      { label: '140 lines of x', wish: 'x\n'.repeat(140).trim(), expectMultiCol: true },
      { label: 'alternating blank lines', wish: 'hi\n\n'.repeat(70).trim(), expectMultiCol: true },
      { label: '279 lines', wish: 'a' + '\n'.repeat(278) + 'b', expectMultiCol: true },
      { label: '280 W chars', wish: 'W'.repeat(280), expectMultiCol: false },
      { label: '280 CJK chars', wish: '你'.repeat(280), expectMultiCol: false },
      { label: '140 CJK lines', wish: '你\n'.repeat(140).trim(), expectMultiCol: true },
      { label: '140 emoji chars', wish: '🎄'.repeat(140), expectMultiCol: false },
    ]

    for (const testCase of cases) {
      const layout = layoutCardText({
        to: maxTo,
        wish: testCase.wish,
        from: maxFrom,
        contentWidth: artworkContentWidth,
        maxContentHeight: artworkMaxHeight,
        measureWidth: proportionalMeasure,
      })
      expect(layout.truncated, testCase.label).toBe(false)
      expect(layout.totalHeight, testCase.label).toBeLessThanOrEqual(artworkMaxHeight)
      expect(layout.toLines.length, testCase.label).toBeGreaterThan(0)
      expect(layout.fromLines.length, testCase.label).toBeGreaterThan(0)
      expect(layout.wishColumns.flat(), testCase.label).toEqual(layout.wishLines)
      if (testCase.expectMultiCol) {
        expect(layout.wishColumnCount, testCase.label).toBeGreaterThan(1)
      }
      for (const line of layout.wishLines) {
        expect(
          proportionalMeasure('wish', layout.wishFontSize, line),
          testCase.label,
        ).toBeLessThanOrEqual(layout.wishColumnWidth + 0.5)
      }
    }
  })
})

describe('themes', () => {
  it('exposes exactly classic, snow, and gold themes', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['classic', 'snow', 'gold'])
    for (const theme of THEMES) {
      expect(getThemePalette(theme.id).accent).toBeTruthy()
    }
    expect(getThemePalette('snow').footer).toBe('#4b6882')
  })

  it('resolves valid, missing, and unknown theme strings', () => {
    expect(resolveTheme(undefined)).toBe('classic')
    expect(resolveTheme('unknown')).toBe('classic')
    expect(resolveTheme('snow')).toBe('snow')
    expect(resolveTheme('gold')).toBe('gold')
  })

  it('returns the expected artwork path for each theme', () => {
    expect(getThemeImageUrl('classic')).toBe('/themes/classic.webp')
    expect(getThemeImageUrl('snow')).toBe('/themes/snow.webp')
    expect(getThemeImageUrl('gold')).toBe('/themes/gold.webp')
  })
})

function createMockCanvasContext() {
  const fillTexts: Array<{ text: string; x: number; y: number; align: string }> = []
  const drawImages: Array<unknown[]> = []
  let clipCalls = 0
  let strokeCalls = 0

  const gradient = { addColorStop: () => undefined }
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
    createLinearGradient: () => gradient,
    fillRect: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    arc: () => undefined,
    arcTo: () => undefined,
    rect: () => undefined,
    fill: () => undefined,
    stroke: () => {
      strokeCalls += 1
    },
    clip: () => {
      clipCalls += 1
    },
    save: () => undefined,
    restore: () => undefined,
    measureText: (text: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(ctx.font)
      const size = match ? Number(match[1]) : 16
      return { width: Array.from(text).length * size * 0.5 }
    },
    fillText: (text: string, x: number, y: number) => {
      fillTexts.push({ text, x, y, align: ctx.textAlign })
    },
    drawImage: (...args: unknown[]) => {
      drawImages.push(args)
    },
  }

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    fillTexts,
    drawImages,
    getClipCalls: () => clipCalls,
    getStrokeCalls: () => strokeCalls,
  }
}

describe('drawCardToCanvas', () => {
  it('draws theme artwork inside the clipped card and keeps text inside the safe center', () => {
    const mock = createMockCanvasContext()
    const fakeImage = { naturalWidth: 900, naturalHeight: 1205 } as unknown as CanvasImageSource

    drawCardToCanvas(
      mock.ctx,
      { t: 'Alex', w: 'Merry Christmas and warm wishes!', f: 'Sam', th: 'gold' },
      fakeImage,
    )

    expect(mock.drawImages).toHaveLength(1)
    expect(mock.drawImages[0]).toEqual([fakeImage, 0, 0, 900, 1205, 90, 72, 900, 1205])
    expect(mock.getClipCalls()).toBeGreaterThanOrEqual(2)
    expect(mock.getStrokeCalls()).toBe(0)
    expect(mock.fillTexts.length).toBeGreaterThanOrEqual(4)

    for (const entry of mock.fillTexts) {
      expect(entry.x).toBeGreaterThanOrEqual(297)
      expect(entry.x).toBeLessThanOrEqual(783)
      expect(entry.y).toBeGreaterThanOrEqual(340)
      expect(entry.y).toBeLessThanOrEqual(1050)
    }
  })

  it('keeps 100-line and alternating blank-line wishes with 60-char to/from inside artwork safe box', () => {
    const fakeImage = { naturalWidth: 900, naturalHeight: 1205 } as unknown as CanvasImageSource
    for (const wish of ['a\n'.repeat(100).trim(), 'a\n\n'.repeat(70).trim()]) {
      const mock = createMockCanvasContext()
      drawCardToCanvas(
        mock.ctx,
        { t: 'A'.repeat(60), w: wish, f: 'B'.repeat(60), th: 'snow' },
        fakeImage,
      )
      expect(mock.getClipCalls()).toBeGreaterThanOrEqual(2)
      expect(mock.fillTexts.length).toBeGreaterThanOrEqual(4)
      for (const entry of mock.fillTexts) {
        expect(entry.x).toBeGreaterThanOrEqual(297)
        expect(entry.x).toBeLessThanOrEqual(783)
        expect(entry.y).toBeGreaterThanOrEqual(340)
        expect(entry.y).toBeLessThanOrEqual(1050)
      }
    }
  })

  it('draws all 140 "x" wish lines across multiple columns inside artwork safe box', () => {
    const fakeImage = { naturalWidth: 900, naturalHeight: 1205 } as unknown as CanvasImageSource
    const mock = createMockCanvasContext()
    drawCardToCanvas(
      mock.ctx,
      { t: 'Alex', w: 'x\n'.repeat(140).trim(), f: 'Sam', th: 'classic' },
      fakeImage,
    )

    const xEntries = mock.fillTexts.filter((entry) => entry.text === 'x')
    expect(xEntries).toHaveLength(140)
    const distinctColumns = new Set(xEntries.map((entry) => Math.round(entry.x)))
    expect(distinctColumns.size).toBeGreaterThan(1)
    for (const entry of mock.fillTexts) {
      expect(entry.x).toBeGreaterThanOrEqual(297)
      expect(entry.x).toBeLessThanOrEqual(783)
      expect(entry.y).toBeGreaterThanOrEqual(340)
      expect(entry.y).toBeLessThanOrEqual(1050)
    }
  })

  it('falls back to gradient and border drawing when no theme image is available', () => {
    const mock = createMockCanvasContext()

    drawCardToCanvas(mock.ctx, { t: 'Alex', w: 'Happy Holidays', f: 'Sam', th: 'classic' }, null)

    expect(mock.drawImages).toHaveLength(0)
    expect(mock.getStrokeCalls()).toBe(3)
  })
})

describe('loadThemeImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('resolves null safely when Image is unavailable', async () => {
    await expect(loadThemeImage('/themes/classic.webp')).resolves.toBeNull()
  })

  it('resolves null when the image fails to load', async () => {
    class FailingImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      naturalWidth = 0
      naturalHeight = 0
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.())
      }
    }

    vi.stubGlobal('Image', FailingImage)
    await expect(loadThemeImage('/themes/snow.webp')).resolves.toBeNull()
  })

  it('resolves the loaded image when onload succeeds with valid dimensions', async () => {
    class LoadedImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      naturalWidth = 900
      naturalHeight = 1205
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }

    vi.stubGlobal('Image', LoadedImage)
    const image = await loadThemeImage('/themes/gold.webp')
    expect(image).not.toBeNull()
    expect(image?.naturalWidth).toBe(900)
    expect(image?.naturalHeight).toBe(1205)
  })
})
