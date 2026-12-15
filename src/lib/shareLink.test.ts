import { describe, expect, it } from 'vitest'
import { buildShareUrl, decodeCard, encodeCard, parseHash, shareHashStatus, type CardData } from './shareLink'

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

describe('encodeCard / decodeCard', () => {
  it('round-trips ASCII with a sender', () => {
    const card: CardData = { v: 1, t: 'Alex', w: 'Warm wishes this Christmas.', f: 'Sam' }
    const payload = encodeCard(card)
    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodeCard(payload)).toEqual(card)
  })

  it('round-trips ASCII and omits an empty sender', () => {
    const card: CardData = { v: 1, t: 'Alex', w: 'Warm wishes this Christmas.' }
    const decoded = decodeCard(encodeCard({ t: card.t, w: card.w, f: '' }))
    expect(decoded).toEqual(card)
    expect(decoded?.f).toBeUndefined()
  })

  it('round-trips CJK, newlines, and emoji', () => {
    const card: CardData = {
      v: 1,
      t: '小明',
      w: '圣诞快乐\n祝你平安\r\n🎄✨🎅',
      f: '李华',
    }
    expect(decodeCard(encodeCard(card))).toEqual(card)
  })

  it('returns null for malformed payloads without throwing', () => {
    expect(decodeCard('')).toBeNull()
    expect(decodeCard('***')).toBeNull()
    expect(decodeCard('!!!!')).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode('{"v":1,"t":')))).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode('not-json')))).toBeNull()
    expect(decodeCard(base64Url(Uint8Array.of(0xff)))).toBeNull()
    expect(decodeCard(encodeCard({ t: 'A', w: 'Hi' }).slice(0, 4))).toBeNull()
  })

  it('returns null for the wrong version or missing fields', () => {
    expect(decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 2, t: 'A', w: 'Hi' }))))).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A' }))))).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, w: 'Hi' }))))).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: '   ', w: 'Hi' }))))).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A', w: '' }))))).toBeNull()
    expect(decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: '1', t: 'A', w: 'Hi' }))))).toBeNull()
  })

  it('returns null when fields or the payload are too long', () => {
    expect(decodeCard(encodeCard({ t: 'A'.repeat(61), w: 'Hi' }))).toBeNull()
    expect(decodeCard(encodeCard({ t: 'A', w: 'x'.repeat(281) }))).toBeNull()
    expect(decodeCard(encodeCard({ t: 'A', w: 'Hi', f: 'B'.repeat(61) }))).toBeNull()
    expect(decodeCard('a'.repeat(1501))).toBeNull()

    const maxCjk = { t: '你'.repeat(60), w: '你'.repeat(280), f: '你'.repeat(60) }
    const payload = encodeCard(maxCjk)
    expect(payload.length).toBeGreaterThan(1500)
    expect(decodeCard(payload)).toBeNull()
    expect(buildShareUrl(maxCjk, 'https://cards.example/')).toBeNull()
  })
})

describe('parseHash and buildShareUrl', () => {
  it('reads a share hash and ignores a hash with no card', () => {
    const card: CardData = { v: 1, t: '小明', w: '🎄\n平安', f: '李华' }
    const url = buildShareUrl(card, 'https://cards.example/path')
    expect(url).not.toBeNull()
    const hash = new URL(url ?? '').hash
    expect(parseHash(hash)).toEqual(card)
    expect(parseHash('')).toBeNull()
    expect(parseHash('#')).toBeNull()
    expect(parseHash('#theme=snow')).toBeNull()
    expect(shareHashStatus('#theme=snow')).toBe('absent')
    expect(shareHashStatus('#c=***')).toBe('invalid')
    expect(shareHashStatus(hash)).toBe('valid')
  })
})
