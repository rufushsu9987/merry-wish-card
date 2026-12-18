import { describe, expect, it } from 'vitest'
import {
  buildReplyHash,
  buildShareUrl,
  decodeCard,
  decodeCardResult,
  deriveReplyPrefill,
  encodeCard,
  MAX_FROM_LENGTH,
  MAX_TO_LENGTH,
  parseHash,
  parseHashResult,
  parseRouteHash,
  shareHashStatus,
  type CardData,
} from './shareLink'
import { THEMES } from './themes'

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function decodeBase64UrlJson(payload: string): Record<string, unknown> {
  const base64 = payload.replaceAll('-', '+').replaceAll('_', '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
}

describe('encodeCard / decodeCard', () => {
  it('round-trips ASCII with a sender', () => {
    const card: CardData = { v: 1, t: 'Alex', w: 'Warm wishes this Christmas.', f: 'Sam' }
    const payload = encodeCard(card)
    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decodeCard(payload)).toEqual({ ...card, th: 'classic' })
  })

  it('round-trips ASCII and omits an empty sender', () => {
    const card: CardData = { v: 1, t: 'Alex', w: 'Warm wishes this Christmas.' }
    const decoded = decodeCard(encodeCard({ t: card.t, w: card.w, f: '' }))
    expect(decoded).toEqual({ ...card, th: 'classic' })
    expect(decoded?.f).toBeUndefined()
  })

  it('round-trips CJK, newlines, and emoji', () => {
    const card: CardData = {
      v: 1,
      t: '小明',
      w: '圣诞快乐\n祝你平安\r\n🎄✨🎅',
      f: '李华',
    }
    expect(decodeCard(encodeCard(card))).toEqual({ ...card, th: 'classic' })
  })

  it('decodes an M1-encoded payload without th as classic', () => {
    const m1Fixture =
      'eyJ2IjoxLCJ0IjoiQWxleCIsInciOiJXYXJtIHdpc2hlcyB0aGlzIENocmlzdG1hcy4iLCJmIjoiU2FtIn0'
    expect(decodeCard(m1Fixture)).toEqual({
      v: 1,
      t: 'Alex',
      w: 'Warm wishes this Christmas.',
      f: 'Sam',
      th: 'classic',
    })
  })

  it('round-trips each theme and omits th for classic', () => {
    for (const theme of THEMES) {
      const payload = encodeCard({ t: 'Alex', w: 'Happy holidays!', th: theme.id })
      const rawJson = decodeBase64UrlJson(payload)
      if (theme.id === 'classic') {
        expect(rawJson).not.toHaveProperty('th')
      } else {
        expect(rawJson.th).toBe(theme.id)
      }
      expect(decodeCard(payload)).toEqual({
        v: 1,
        t: 'Alex',
        w: 'Happy holidays!',
        th: theme.id,
      })
    }
  })

  it('falls back to classic on unknown theme strings and rejects non-string th', () => {
    const unknownThemePayload = base64Url(
      new TextEncoder().encode(JSON.stringify({ v: 1, t: 'Alex', w: 'Hi', th: 'pine' })),
    )
    expect(decodeCardResult(unknownThemePayload)).toEqual({
      ok: true,
      card: { v: 1, t: 'Alex', w: 'Hi', th: 'classic' },
    })

    const emptyThemePayload = base64Url(
      new TextEncoder().encode(JSON.stringify({ v: 1, t: 'Alex', w: 'Hi', th: '' })),
    )
    expect(decodeCardResult(emptyThemePayload)).toEqual({
      ok: true,
      card: { v: 1, t: 'Alex', w: 'Hi', th: 'classic' },
    })

    for (const badTheme of [123, true, null, { id: 'snow' }]) {
      const badPayload = base64Url(
        new TextEncoder().encode(JSON.stringify({ v: 1, t: 'Alex', w: 'Hi', th: badTheme })),
      )
      expect(decodeCardResult(badPayload)).toEqual({ ok: false, error: 'bad_field' })
      expect(decodeCard(badPayload)).toBeNull()
    }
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
    expect(
      decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 2, t: 'A', w: 'Hi' })))),
    ).toBeNull()
    expect(
      decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A' })))),
    ).toBeNull()
    expect(
      decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, w: 'Hi' })))),
    ).toBeNull()
    expect(
      decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: '   ', w: 'Hi' })))),
    ).toBeNull()
    expect(
      decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A', w: '' })))),
    ).toBeNull()
    expect(
      decodeCard(base64Url(new TextEncoder().encode(JSON.stringify({ v: '1', t: 'A', w: 'Hi' })))),
    ).toBeNull()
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

  it('returns discriminated error reasons for invalid payloads', () => {
    expect(decodeCardResult('')).toEqual({ ok: false, error: 'empty' })
    expect(decodeCardResult('a'.repeat(1501))).toEqual({ ok: false, error: 'too_long' })
    expect(decodeCardResult('***')).toEqual({ ok: false, error: 'bad_encoding' })
    expect(decodeCardResult('a')).toEqual({ ok: false, error: 'bad_encoding' })
    expect(decodeCardResult(base64Url(Uint8Array.of(0xff)))).toEqual({
      ok: false,
      error: 'bad_encoding',
    })

    expect(decodeCardResult(base64Url(new TextEncoder().encode('{"v":1')))).toEqual({
      ok: false,
      error: 'bad_json',
    })
    expect(decodeCardResult(base64Url(new TextEncoder().encode('null')))).toEqual({
      ok: false,
      error: 'bad_json',
    })
    expect(decodeCardResult(base64Url(new TextEncoder().encode('[]')))).toEqual({
      ok: false,
      error: 'bad_json',
    })

    expect(
      decodeCardResult(base64Url(new TextEncoder().encode(JSON.stringify({ v: 2, t: 'A', w: 'Hi' })))),
    ).toEqual({ ok: false, error: 'bad_version' })
    expect(
      decodeCardResult(base64Url(new TextEncoder().encode(JSON.stringify({ t: 'A', w: 'Hi' })))),
    ).toEqual({ ok: false, error: 'bad_version' })
    expect(
      decodeCardResult(
        base64Url(new TextEncoder().encode(JSON.stringify({ v: '1', t: 'A', w: 'Hi' }))),
      ),
    ).toEqual({ ok: false, error: 'bad_version' })

    expect(
      decodeCardResult(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A' })))),
    ).toEqual({ ok: false, error: 'missing_field' })
    expect(
      decodeCardResult(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: '   ', w: 'Hi' })))),
    ).toEqual({ ok: false, error: 'missing_field' })

    expect(decodeCardResult(encodeCard({ t: 'A'.repeat(61), w: 'Hi' }))).toEqual({
      ok: false,
      error: 'field_too_long',
    })
    expect(decodeCardResult(encodeCard({ t: 'A', w: 'x'.repeat(281) }))).toEqual({
      ok: false,
      error: 'field_too_long',
    })
    expect(decodeCardResult(encodeCard({ t: 'A', w: 'Hi', f: 'B'.repeat(61) }))).toEqual({
      ok: false,
      error: 'field_too_long',
    })

    expect(
      decodeCardResult(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 42, w: 'Hi' })))),
    ).toEqual({ ok: false, error: 'bad_field' })
    expect(
      decodeCardResult(base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A', w: 123 })))),
    ).toEqual({ ok: false, error: 'bad_field' })
    expect(
      decodeCardResult(
        base64Url(new TextEncoder().encode(JSON.stringify({ v: 1, t: 'A', w: 'Hi', f: 99 }))),
      ),
    ).toEqual({ ok: false, error: 'bad_field' })
  })
})

describe('parseHash, parseHashResult, and buildShareUrl', () => {
  it('reads a share hash and ignores a hash with no card', () => {
    const card: CardData = { v: 1, t: '小明', w: '🎄\n平安', f: '李华', th: 'gold' }
    const url = buildShareUrl(card, 'https://cards.example/path')
    expect(url).not.toBeNull()
    const hash = new URL(url ?? '').hash
    expect(parseHash(hash)).toEqual(card)
    expect(parseHashResult(hash)).toEqual({ status: 'valid', card })
    expect(parseHash('')).toBeNull()
    expect(parseHash('#')).toBeNull()
    expect(parseHash('#theme=snow')).toBeNull()
    expect(parseHashResult('#theme=snow')).toEqual({ status: 'absent' })
    expect(parseHashResult('#c=')).toEqual({ status: 'invalid', error: 'empty' })
    expect(parseHashResult('#c')).toEqual({ status: 'invalid', error: 'empty' })
    expect(parseHashResult('#c=***')).toEqual({ status: 'invalid', error: 'bad_encoding' })
    expect(shareHashStatus('#theme=snow')).toBe('absent')
    expect(shareHashStatus('#c')).toBe('invalid')
    expect(shareHashStatus('#c=***')).toBe('invalid')
    expect(shareHashStatus(hash)).toBe('valid')
  })
})

describe('deriveReplyPrefill', () => {
  it('swaps sender and recipient, keeps theme, and clears wish', () => {
    const prefill = deriveReplyPrefill({
      v: 1,
      t: '  Alex  ',
      w: 'Warm wishes!',
      f: '  Sam  ',
      th: 'snow',
    })
    expect(prefill).toEqual({
      to: 'Sam',
      wish: '',
      from: 'Alex',
      theme: 'snow',
      replyingTo: 'Sam',
    })
  })

  it('handles missing or whitespace-only sender and defaults omitted theme to classic', () => {
    expect(
      deriveReplyPrefill({
        v: 1,
        t: 'Alex',
        w: 'Warm wishes!',
      }),
    ).toEqual({
      to: '',
      wish: '',
      from: 'Alex',
      theme: 'classic',
      replyingTo: null,
    })

    expect(
      deriveReplyPrefill({
        v: 1,
        t: 'Alex',
        w: 'Warm wishes!',
        f: '   ',
        th: 'gold',
      }),
    ).toEqual({
      to: '',
      wish: '',
      from: 'Alex',
      theme: 'gold',
      replyingTo: null,
    })
  })

  it('preserves CJK/emoji and clamps long names without splitting surrogate pairs', () => {
    expect(
      deriveReplyPrefill({
        v: 1,
        t: '小明🎄',
        w: '圣诞快乐',
        f: '李华✨',
        th: 'gold',
      }),
    ).toEqual({
      to: '李华✨',
      wish: '',
      from: '小明🎄',
      theme: 'gold',
      replyingTo: '李华✨',
    })

    const longWithTrailingEmoji = `${'a'.repeat(MAX_TO_LENGTH - 1)}🎄`
    const longRecipientWithEmoji = `${'b'.repeat(MAX_FROM_LENGTH - 1)}🎅`
    const prefill = deriveReplyPrefill({
      v: 1,
      t: longRecipientWithEmoji,
      w: 'Hi',
      f: longWithTrailingEmoji,
    })
    expect(prefill.to).toBe('a'.repeat(MAX_TO_LENGTH - 1))
    expect(prefill.from).toBe('b'.repeat(MAX_FROM_LENGTH - 1))
    expect(prefill.to.length).toBeLessThanOrEqual(MAX_TO_LENGTH)
    expect(prefill.from.length).toBeLessThanOrEqual(MAX_FROM_LENGTH)
  })
})

describe('parseRouteHash and buildReplyHash', () => {
  it('parses view, reply, compose, and invalid hashes', () => {
    const card: CardData = { v: 1, t: 'Alex', w: 'Merry Christmas!', f: 'Sam', th: 'snow' }
    const shareUrl = buildShareUrl(card, 'https://cards.example/')
    expect(shareUrl).not.toBeNull()
    const viewHash = new URL(shareUrl ?? '').hash
    expect(parseRouteHash(viewHash)).toEqual({ mode: 'view', card })

    const replyHash = buildReplyHash(card)
    expect(replyHash).toMatch(/^#reply=[A-Za-z0-9_-]+$/)
    expect(parseRouteHash(replyHash ?? '')).toEqual({ mode: 'reply', card })

    expect(parseRouteHash('')).toEqual({ mode: 'compose' })
    expect(parseRouteHash('#')).toEqual({ mode: 'compose' })
    expect(parseRouteHash('#theme=snow')).toEqual({ mode: 'compose' })

    expect(parseRouteHash('#c=')).toEqual({ mode: 'invalid', error: 'empty' })
    expect(parseRouteHash('#c')).toEqual({ mode: 'invalid', error: 'empty' })
    expect(parseRouteHash('#c=***')).toEqual({ mode: 'invalid', error: 'bad_encoding' })

    expect(parseRouteHash('#reply=')).toEqual({ mode: 'invalid', error: 'empty' })
    expect(parseRouteHash('#reply')).toEqual({ mode: 'invalid', error: 'empty' })
    expect(parseRouteHash('#reply=***')).toEqual({ mode: 'invalid', error: 'bad_encoding' })
    expect(parseRouteHash(`#reply=${'a'.repeat(1501)}`)).toEqual({
      mode: 'invalid',
      error: 'too_long',
    })
    const missingFieldsPayload = base64Url(
      new TextEncoder().encode(JSON.stringify({ v: 1, t: 'Alex' })),
    )
    expect(parseRouteHash(`#reply=${missingFieldsPayload}`)).toEqual({
      mode: 'invalid',
      error: 'missing_field',
    })
  })

  it('prioritizes #c= when both c and reply are present and outputs standard #c= share links from reply URLs', () => {
    const viewCard: CardData = { v: 1, t: 'Alex', w: 'Original wish', th: 'classic' }
    const replyCard: CardData = { v: 1, t: 'Sam', w: 'Other wish', th: 'gold' }
    const combinedHash = `#c=${encodeCard(viewCard)}&reply=${encodeCard(replyCard)}`
    expect(parseRouteHash(combinedHash)).toEqual({ mode: 'view', card: viewCard })

    const nextShareUrl = buildShareUrl(
      { t: 'Sam', w: 'Thanks!', f: 'Alex', th: 'gold' },
      'https://cards.example/#reply=abc',
    )
    expect(nextShareUrl).toMatch(/^https:\/\/cards\.example\/#c=[A-Za-z0-9_-]+$/)
  })

  it('returns null from buildReplyHash when payload exceeds MAX_PAYLOAD_LENGTH', () => {
    const oversized = { t: '你'.repeat(60), w: '你'.repeat(280), f: '你'.repeat(60) }
    expect(buildReplyHash(oversized)).toBeNull()
  })
})
