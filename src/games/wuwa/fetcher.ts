import type {
  ConveneCredential,
  FetchProgressEvent,
  GachaRecord,
  LocaleCode
} from '@shared/types'
import { CN_API_ENDPOINT, GLOBAL_API_ENDPOINT, WUWA_POOLS } from './config'

export class KuroApiError extends Error {
  public readonly code: number
  public readonly apiMessage: string

  constructor(code: number, apiMessage: string) {
    const hint =
      code === -1
        ? '唤取记录链接已失效，请重新在游戏内打开「唤取记录」页面后再试。'
        : ''
    const detail = apiMessage ? `(${apiMessage})` : ''
    super(`API 错误码 ${code} ${detail}${hint ? ` - ${hint}` : ''}`.trim())
    this.name = 'KuroApiError'
    this.code = code
    this.apiMessage = apiMessage
  }
}

interface KuroApiItem {
  cardPoolType?: string
  resourceId: number
  qualityLevel: number
  resourceType?: string
  name: string
  count?: number
  time: string
}

interface KuroApiResponse {
  code: number
  message?: string
  data?: KuroApiItem[] | null
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function getApiEndpoint(cred: ConveneCredential): string {
  return cred.serverRegion === 'cn' ? CN_API_ENDPOINT : GLOBAL_API_ENDPOINT
}

export interface FetchWuwaOptions {
  locale?: LocaleCode
  rateLimitMs?: number
  timeoutMs?: number
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  onProgress?: (event: FetchProgressEvent) => void
}

/**
 * Fetches a single Wuthering Waves pool (all records within the server's 180-day window,
 * newest-first, no pagination required).
 */
export async function fetchWuwaPool(
  cred: ConveneCredential,
  cardPoolType: number,
  options: Pick<FetchWuwaOptions, 'timeoutMs' | 'signal' | 'fetchImpl'> = {}
): Promise<GachaRecord[]> {
  const endpoint = getApiEndpoint(cred)
  const fetchFn = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? 15_000

  const timeoutController = new AbortController()
  const timer = setTimeout(() => timeoutController.abort(), timeoutMs)
  const onParentAbort = (): void => timeoutController.abort()
  options.signal?.addEventListener('abort', onParentAbort, { once: true })

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        playerId: cred.playerId,
        serverId: cred.serverId,
        recordId: cred.recordId,
        cardPoolId: cred.cardPoolId,
        languageCode: cred.languageCode,
        cardPoolType
      }),
      signal: timeoutController.signal
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`)
    }

    const payload = (await response.json()) as KuroApiResponse
    if (typeof payload?.code !== 'number') {
      throw new Error('接口返回格式异常')
    }
    if (payload.code !== 0) {
      throw new KuroApiError(payload.code, payload.message ?? '')
    }

    const list = Array.isArray(payload.data) ? payload.data : []
    const poolKey = String(cardPoolType)
    return list.map((item) => ({
      cardPoolType: poolKey,
      resourceId: Number(item.resourceId) || 0,
      qualityLevel: Number(item.qualityLevel) || 3,
      resourceType: item.resourceType ?? '',
      name: item.name ?? '',
      count: Number(item.count) || 1,
      time: item.time ?? ''
    }))
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onParentAbort)
  }
}

/**
 * Fetches all 13 Wuthering Waves convene pools sequentially with polite rate limiting.
 */
export async function fetchAllWuwaPools(
  cred: ConveneCredential,
  options: FetchWuwaOptions = {}
): Promise<Record<string, GachaRecord[]>> {
  const locale = options.locale ?? 'zh-CN'
  const rateLimitMs = options.rateLimitMs ?? 550
  const result: Record<string, GachaRecord[]> = {}

  for (let i = 0; i < WUWA_POOLS.length; i++) {
    const pool = WUWA_POOLS[i]
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }

    const poolName = pool.names[locale] ?? pool.names['zh-CN']
    options.onProgress?.({
      phase: 'fetching',
      poolId: pool.id,
      poolName,
      poolIndex: i + 1,
      poolTotal: WUWA_POOLS.length,
      message: `正在拉取 ${poolName} (${i + 1}/${WUWA_POOLS.length})...`
    })

    const records = await fetchWuwaPool(cred, pool.numericId, options)
    if (records.length > 0) {
      result[pool.id] = records
    }

    options.onProgress?.({
      phase: 'fetching',
      poolId: pool.id,
      poolName,
      poolIndex: i + 1,
      poolTotal: WUWA_POOLS.length,
      fetchedCount: records.length,
      message: `${poolName}：获取到 ${records.length} 条记录`
    })

    if (i < WUWA_POOLS.length - 1) {
      await delay(rateLimitMs, options.signal)
    }
  }

  return result
}
