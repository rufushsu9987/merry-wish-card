import { DEFAULT_THEME, isThemeId, resolveTheme, type ThemeId } from './themes'

export interface CardData {
  v: 1
  t: string
  w: string
  f?: string
  th?: ThemeId
}

export interface CardInput {
  t: string
  w: string
  f?: string
  th?: ThemeId
}

export type DecodeError =
  | 'empty'
  | 'too_long'
  | 'bad_encoding'
  | 'bad_json'
  | 'bad_version'
  | 'missing_field'
  | 'field_too_long'
  | 'bad_field'

export type DecodeResult =
  | { ok: true; card: CardData }
  | { ok: false; error: DecodeError }

export type HashResult =
  | { status: 'absent' }
  | { status: 'valid'; card: CardData }
  | { status: 'invalid'; error: DecodeError }

export type RouteHashResult =
  | { mode: 'compose' }
  | { mode: 'view'; card: CardData }
  | { mode: 'reply'; card: CardData }
  | { mode: 'invalid'; error: DecodeError }

export interface ReplyPrefill {
  to: string
  wish: string
  from: string
  theme: ThemeId
  replyingTo: string | null
}

export const MAX_PAYLOAD_LENGTH = 1500
export const MAX_TO_LENGTH = 60
export const MAX_WISH_LENGTH = 280
export const MAX_FROM_LENGTH = 60

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

export function encodeCard(input: CardInput): string {
  const data: CardData = { v: 1, t: input.t, w: input.w }
  if (input.f !== undefined && input.f.length > 0) {
    data.f = input.f
  }
  if (input.th !== undefined && input.th !== DEFAULT_THEME) {
    data.th = input.th
  }
  return encodePayload(JSON.stringify(data))
}

export function decodeCardResult(payload: string): DecodeResult {
  if (payload.length === 0) return { ok: false, error: 'empty' }
  if (payload.length > MAX_PAYLOAD_LENGTH) return { ok: false, error: 'too_long' }
  if (!BASE64URL_PATTERN.test(payload)) return { ok: false, error: 'bad_encoding' }

  let json: string
  try {
    json = decodePayload(payload)
  } catch {
    return { ok: false, error: 'bad_encoding' }
  }

  return parseCardResult(json)
}

export function decodeCard(payload: string): CardData | null {
  const result = decodeCardResult(payload)
  return result.ok ? result.card : null
}

export function parseHashResult(hash: string): HashResult {
  const payload = hashPayload(hash)
  if (payload == null) return { status: 'absent' }
  const result = decodeCardResult(payload)
  return result.ok
    ? { status: 'valid', card: result.card }
    : { status: 'invalid', error: result.error }
}

export function parseHash(hash: string): CardData | null {
  const result = parseHashResult(hash)
  return result.status === 'valid' ? result.card : null
}

/** `absent` when the hash has no card param; `invalid` when it does but cannot be read. */
export function shareHashStatus(hash: string): 'absent' | 'valid' | 'invalid' {
  return parseHashResult(hash).status
}

export function buildShareUrl(input: CardInput, pageUrl: string): string | null {
  const payload = encodeCard(input)
  if (payload.length > MAX_PAYLOAD_LENGTH) return null
  const hashless = pageUrl.split('#')[0]
  return `${hashless}#c=${payload}`
}

export function buildReplyHash(input: CardInput): string | null {
  const payload = encodeCard(input)
  if (payload.length > MAX_PAYLOAD_LENGTH) return null
  return `#reply=${payload}`
}

export function parseRouteHash(hash: string): RouteHashResult {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (raw.length === 0) return { mode: 'compose' }
  const params = new URLSearchParams(raw)

  if (params.has('c')) {
    const result = decodeCardResult(params.get('c') ?? '')
    return result.ok
      ? { mode: 'view', card: result.card }
      : { mode: 'invalid', error: result.error }
  }

  if (params.has('reply')) {
    const result = decodeCardResult(params.get('reply') ?? '')
    return result.ok
      ? { mode: 'reply', card: result.card }
      : { mode: 'invalid', error: result.error }
  }

  return { mode: 'compose' }
}

export function deriveReplyPrefill(card: CardData): ReplyPrefill {
  const originalSender = card.f?.trim() ?? ''
  const originalRecipient = card.t.trim()
  const to = clampLength(originalSender, MAX_TO_LENGTH)
  const from = clampLength(originalRecipient, MAX_FROM_LENGTH)
  return {
    to,
    wish: '',
    from,
    theme: resolveTheme(card.th),
    replyingTo: to.length > 0 ? to : null,
  }
}

function clampLength(value: string, max: number): string {
  if (value.length <= max) return value
  const sliced = value.slice(0, max)
  const lastCode = sliced.charCodeAt(sliced.length - 1)
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    return sliced.slice(0, -1)
  }
  return sliced
}

function hashPayload(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (raw.length === 0) return null
  const params = new URLSearchParams(raw)
  if (!params.has('c')) return null
  return params.get('c') ?? ''
}

function parseCardResult(json: string): DecodeResult {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return { ok: false, error: 'bad_json' }
  }

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, error: 'bad_json' }
  }

  const record = value as Record<string, unknown>
  if (record.v !== 1) return { ok: false, error: 'bad_version' }

  const toCheck = validateRequiredField(record.t, MAX_TO_LENGTH)
  if (!toCheck.ok) return toCheck

  const wishCheck = validateRequiredField(record.w, MAX_WISH_LENGTH)
  if (!wishCheck.ok) return wishCheck

  if (record.f !== undefined) {
    if (typeof record.f !== 'string') return { ok: false, error: 'bad_field' }
    if (record.f.length > MAX_FROM_LENGTH) return { ok: false, error: 'field_too_long' }
  }

  if (record.th !== undefined && typeof record.th !== 'string') {
    return { ok: false, error: 'bad_field' }
  }

  const th: ThemeId =
    typeof record.th === 'string' && isThemeId(record.th) ? record.th : DEFAULT_THEME

  const card: CardData = { v: 1, t: toCheck.value, w: wishCheck.value, th }
  if (typeof record.f === 'string' && record.f.length > 0) card.f = record.f
  return { ok: true, card }
}

function validateRequiredField(
  value: unknown,
  max: number,
): { ok: true; value: string } | { ok: false; error: DecodeError } {
  if (value === undefined) return { ok: false, error: 'missing_field' }
  if (typeof value !== 'string') return { ok: false, error: 'bad_field' }
  if (value.trim().length === 0) return { ok: false, error: 'missing_field' }
  if (value.length > max) return { ok: false, error: 'field_too_long' }
  return { ok: true, value }
}

function encodePayload(json: string): string {
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function decodePayload(payload: string): string {
  const base64 = payload.replaceAll('-', '+').replaceAll('_', '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}
