import type { ConveneCredential, ServerRegion } from '@shared/types'

const GACHA_PATH = '/aki/gacha/index.html'
const OPEN_WEBVIEW_RE = /OpenWebView.*?sdkJson.*?"url":"([^"]+)"/
const LOG_TIMESTAMP_RE = /\[(\d{4}\.\d{2}\.\d{2}-\d{2}\.\d{2}\.\d{2}:\d{3})\]/
const FALLBACK_URL_RE =
  /https:\/\/aki-gm-resources(?:-oversea)?\.aki-game\.(?:com|net)\/aki\/gacha\/index\.html#\/record[^\s"'<>]*/g
const NON_ASCII_RE = /[^\x00-\x7f]/

/**
 * Decodes Wuthering Waves v3.4+ XOR-obfuscated `Client.log` bytes.
 * Key selection depends on the parity of each encoded byte (odd -> 0xA5, even -> 0xEF).
 * Note: This transformation is NOT self-inverse.
 */
export function decodeClientLogXor(raw: Uint8Array): string {
  const start =
    raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf
      ? 3
      : 0
  const decoded = new Uint8Array(raw.length - start)
  for (let i = start; i < raw.length; i++) {
    const b = raw[i]
    decoded[i - start] = b ^ ((b & 1) !== 0 ? 0xa5 : 0xef)
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(decoded)
}

/**
 * Encodes plain UTF-8 bytes into v3.4+ Client.log XOR format (primarily for unit tests).
 * Notice:
 * - For even encoded byte e: p = e ^ 0xEF -> p has LSB = 0 ^ 1 = 1 (odd!).
 * - For odd encoded byte e: p = e ^ 0xA5 -> p has LSB = 1 ^ 1 = 0 (even!).
 * Therefore, encoding is the exact inverse using plaintext parity:
 *   plain odd  -> XOR 0xEF (produces even encoded byte)
 *   plain even -> XOR 0xA5 (produces odd encoded byte)
 */
export function encodeClientLogXorForTest(plain: string, includeBom = true): Uint8Array {
  const bytes = new TextEncoder().encode(plain)
  const offset = includeBom ? 3 : 0
  const out = new Uint8Array(bytes.length + offset)
  if (includeBom) {
    out[0] = 0xef
    out[1] = 0xbb
    out[2] = 0xbf
  }
  for (let i = 0; i < bytes.length; i++) {
    const p = bytes[i]
    out[i + offset] = p ^ ((p & 1) !== 0 ? 0xef : 0xa5)
  }
  return out
}

function normalizeLoggedUrl(rawUrl: string): string {
  let clean = rawUrl.replace(/\\u0026/gi, '&').trim()
  const nonAsciiIdx = clean.search(NON_ASCII_RE)
  if (nonAsciiIdx >= 0) {
    clean = clean.slice(0, nonAsciiIdx)
  }
  return clean.replace(/[.,;:!?)\]}]+$/, '')
}

export function isValidConveneHost(host: string): boolean {
  return (
    host === 'aki-gm-resources.aki-game.com' ||
    host === 'aki-gm-resources-oversea.aki-game.net' ||
    host === 'aki-gm-resources.aki-game.net'
  )
}

export function isValidConveneUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    const hash = parsed.hash || ''
    return (
      parsed.protocol === 'https:' &&
      isValidConveneHost(parsed.hostname) &&
      parsed.pathname === GACHA_PATH &&
      (hash === '#/record' || hash.startsWith('#/record?'))
    )
  } catch {
    return false
  }
}

/**
 * Extracts the newest valid convene record URL from decoded log text.
 * Prefers `OpenWebView ... sdkJson` lines ordered by log timestamp, then falls
 * back to scanning all matching URLs from newest to oldest.
 */
export function extractConveneUrlFromText(text: string): string | null {
  let latestUrl: string | null = null
  let latestTime: string | null = null

  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('OpenWebView') || !line.includes('sdkJson')) continue
    const match = OPEN_WEBVIEW_RE.exec(line)
    if (!match) continue

    const candidate = normalizeLoggedUrl(match[1])
    if (!isValidConveneUrl(candidate)) continue

    const tsMatch = LOG_TIMESTAMP_RE.exec(line)
    const ts = tsMatch ? tsMatch[1] : null
    if (latestUrl === null || (ts !== null && (latestTime === null || ts >= latestTime))) {
      latestUrl = candidate
      if (ts !== null) latestTime = ts
    }
  }

  if (latestUrl) {
    try {
      parseConveneUrl(latestUrl)
      return latestUrl
    } catch {
      // Fall through to scanning all fallback URLs from newest to oldest
    }
  }

  const matches = Array.from(text.matchAll(FALLBACK_URL_RE))
  for (let i = matches.length - 1; i >= 0; i--) {
    const candidate = normalizeLoggedUrl(matches[i][0])
    if (!isValidConveneUrl(candidate)) continue
    try {
      parseConveneUrl(candidate)
      return candidate
    } catch {
      continue
    }
  }

  return null
}

/**
 * Extracts the latest convene URL from raw `Client.log` bytes.
 * Dual-mode: attempts plaintext UTF-8 first (for pre-3.4 or unencrypted logs),
 * then decodes using v3.4+ XOR algorithm.
 */
export function extractConveneUrlFromLogBuffer(raw: Uint8Array): string | null {
  if (raw.length === 0) return null

  // Fast plaintext attempt
  const plainText = new TextDecoder('utf-8', { fatal: false }).decode(raw)
  const fromPlain = extractConveneUrlFromText(plainText)
  if (fromPlain) return fromPlain

  // v3.4+ XOR decode attempt
  const decodedText = decodeClientLogXor(raw)
  return extractConveneUrlFromText(decodedText)
}

export function detectServerRegion(
  host: string,
  playerId: string,
  svrArea?: string
): ServerRegion {
  if (svrArea?.toLowerCase() === 'cn') return 'cn'
  if (svrArea?.toLowerCase() === 'global') return 'global'
  if (host.endsWith('.aki-game.com') || host.endsWith('.aki-game2.com')) {
    return 'cn'
  }
  if (host.endsWith('.aki-game.net') || host.endsWith('.aki-game2.net')) {
    return 'global'
  }
  return playerId.startsWith('1') ? 'cn' : 'global'
}

/**
 * Parses a Wuthering Waves convene history URL (or arbitrary text containing one)
 * into structured API request credentials.
 * Reads query params from both main URL query and `#/record?...` hash fragment,
 * with hash parameters taking precedence (required for Cloud WuWa URLs).
 */
export function parseConveneUrl(rawInput: string): ConveneCredential {
  const trimmed = rawInput.trim()
  let targetUrl = trimmed
  if (!isValidConveneUrl(targetUrl)) {
    const extracted = extractConveneUrlFromText(trimmed)
    if (extracted) {
      targetUrl = extracted
    } else {
      // Allow looser paste where user copied any https URL containing player_id & record_id
      const loose = trimmed.match(/https?:\/\/[^\s"'<>]+/)
      if (loose) {
        targetUrl = normalizeLoggedUrl(loose[0])
      }
    }
  }

  let parsed: URL
  try {
    parsed = new URL(targetUrl)
  } catch {
    throw new Error('无效的唤取记录链接，请检查是否完整复制。')
  }

  const params = new Map<string, string>()
  parsed.searchParams.forEach((value, key) => {
    params.set(key, value)
  })

  const hash = parsed.hash || ''
  const hashQueryIdx = hash.indexOf('?')
  if (hashQueryIdx >= 0) {
    const hashParams = new URLSearchParams(hash.slice(hashQueryIdx + 1))
    hashParams.forEach((value, key) => {
      params.set(key, value)
    })
  }

  const playerId = (params.get('player_id') ?? '').trim()
  const serverId = (params.get('svr_id') ?? '').trim()
  const recordId = (params.get('record_id') ?? '').trim()
  const cardPoolId = (params.get('resources_id') ?? params.get('gacha_id') ?? '').trim()
  const languageCode = (params.get('lang') ?? 'zh-Hans').trim() || 'zh-Hans'
  const svrArea = params.get('svr_area') ?? undefined

  const missing: string[] = []
  if (!playerId) missing.push('player_id')
  if (!serverId) missing.push('svr_id')
  if (!recordId) missing.push('record_id')
  if (!cardPoolId) missing.push('resources_id')

  if (missing.length > 0) {
    throw new Error(`唤取记录链接缺少必要参数：${missing.join(', ')}`)
  }

  const serverRegion = detectServerRegion(parsed.hostname, playerId, svrArea)

  return {
    playerId,
    serverId,
    recordId,
    cardPoolId,
    languageCode,
    serverRegion,
    rawUrl: targetUrl
  }
}
