export interface CardData {
  v: 1
  t: string
  w: string
  f?: string
}

export interface CardInput {
  t: string
  w: string
  f?: string
}

const MAX_PAYLOAD_LENGTH = 1500
const MAX_TO_LENGTH = 60
const MAX_WISH_LENGTH = 280
const MAX_FROM_LENGTH = 60

export function encodeCard(input: CardInput): string {
  const data: CardData = { v: 1, t: input.t, w: input.w }
  if (input.f !== undefined && input.f.length > 0) {
    data.f = input.f
  }
  return encodePayload(JSON.stringify(data))
}

export function decodeCard(payload: string): CardData | null {
  if (payload.length === 0 || payload.length > MAX_PAYLOAD_LENGTH) return null
  try {
    const json = decodePayload(payload)
    return parseCard(json)
  } catch {
    return null
  }
}

export function parseHash(hash: string): CardData | null {
  const payload = hashPayload(hash)
  if (payload == null || payload.length === 0) return null
  return decodeCard(payload)
}

/** `absent` when the hash has no card param; `invalid` when it does but cannot be read. */
export function shareHashStatus(hash: string): 'absent' | 'valid' | 'invalid' {
  const payload = hashPayload(hash)
  if (payload == null) return 'absent'
  return decodeCard(payload) ? 'valid' : 'invalid'
}

export function buildShareUrl(input: CardInput, pageUrl: string): string | null {
  const payload = encodeCard(input)
  if (payload.length > MAX_PAYLOAD_LENGTH) return null
  const hashless = pageUrl.split('#')[0]
  return `${hashless}#c=${payload}`
}

function hashPayload(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (raw.length === 0) return null
  const params = new URLSearchParams(raw)
  if (!params.has('c')) return null
  return params.get('c') ?? ''
}

function parseCard(json: string): CardData | null {
  const value: unknown = JSON.parse(json)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  if (record.v !== 1) return null
  if (!isBoundedString(record.t, MAX_TO_LENGTH, true)) return null
  if (!isBoundedString(record.w, MAX_WISH_LENGTH, true)) return null
  if (record.f !== undefined && !isBoundedString(record.f, MAX_FROM_LENGTH, false)) return null

  const card: CardData = { v: 1, t: record.t, w: record.w }
  if (typeof record.f === 'string' && record.f.length > 0) card.f = record.f
  return card
}

function isBoundedString(value: unknown, max: number, required: boolean): value is string {
  if (typeof value !== 'string') return false
  if (value.length > max) return false
  if (required && value.trim().length === 0) return false
  return true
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
