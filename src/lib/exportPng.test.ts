import { describe, expect, it } from 'vitest'
import { layoutCardText, wrapText, type TextRole } from './exportPng'
import { getThemePalette, resolveTheme, THEMES } from './themes'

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

  it('truncates extreme many-line wishes with an ellipsis while keeping totalHeight within bounds', () => {
    const wish = 'a\n'.repeat(140).trim()
    const layout = layoutCardText({
      to: 'Alex',
      wish,
      from: 'Sam',
      contentWidth,
      maxContentHeight,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(true)
    expect(layout.totalHeight).toBeLessThanOrEqual(maxContentHeight)
    expect(layout.wishLines.length).toBeGreaterThan(0)
    expect(layout.wishLines.at(-1)?.endsWith('…')).toBe(true)
    expect(layout.fromLines).toEqual(['From Sam'])
  })

  it('fits a full-width last kept wish line with an ellipsis within contentWidth', () => {
    const fullLine = 'W'.repeat(90)
    const wish = Array.from({ length: 120 }, () => fullLine).join('\n')
    const layout = layoutCardText({
      to: 'Alex',
      wish,
      from: '',
      contentWidth,
      maxContentHeight,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(true)
    expect(layout.totalHeight).toBeLessThanOrEqual(maxContentHeight)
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
      maxContentHeight: 40,
      measureWidth: proportionalMeasure,
    })
    expect(layout.truncated).toBe(true)
    expect(layout.totalHeight).toBeLessThanOrEqual(40)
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
})
