import { syntheticResourceIdForName } from '@shared/mergeRecords'
import type { AccountData, GachaRecord, ServerRegion } from '@shared/types'
import { WUWA_POOLS } from './config'

const KNOWN_POOL_IDS = new Set(WUWA_POOLS.map((p) => p.id))
const CST_OFFSET_MS = 8 * 60 * 60 * 1000

export interface WuwaTrackerPull {
  cardPoolType: number
  resourceId?: number | null
  qualityLevel: number
  name: string
  time: string
  resourceType?: string
  count?: number
}

export interface WuwaTrackerExport {
  playerId: string
  pulls: WuwaTrackerPull[]
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Converts a UTC ISO-8601 timestamp (from WuWa Tracker) into Kuro server local
 * wall-clock time string (`YYYY-MM-DD HH:mm:ss` in CST UTC+8).
 */
export function utcIsoToServerCst(isoTime: string): string {
  const trimmed = isoTime.trim()
  // Already in wall-clock YYYY-MM-DD HH:mm:ss format without timezone indicator
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed
  }
  const ms = Date.parse(trimmed)
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid timestamp in WuWa Tracker file: ${isoTime}`)
  }
  const shifted = new Date(ms + CST_OFFSET_MS)
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(
    shifted.getUTCDate()
  )} ${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}:${pad2(
    shifted.getUTCSeconds()
  )}`
}

/**
 * Converts Kuro server wall-clock CST (UTC+8) string `YYYY-MM-DD HH:mm:ss`
 * into UTC ISO-8601 string `YYYY-MM-DDTHH:mm:ss.000Z` for WuWa Tracker.
 */
export function serverCstToUtcIso(cstTime: string): string {
  const match = cstTime
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/)
  if (!match) {
    const ms = Date.parse(cstTime)
    if (!Number.isNaN(ms)) return new Date(ms).toISOString()
    throw new Error(`Invalid server time: ${cstTime}`)
  }
  const [, y, mo, d, h, mi, s] = match
  const utcMs =
    Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)) -
    CST_OFFSET_MS
  return new Date(utcMs).toISOString()
}

function inferResourceType(resourceId: number, fallbackType?: string): string {
  if (fallbackType && fallbackType.trim()) return fallbackType.trim()
  if (resourceId > 0) {
    return resourceId < 100_000 ? 'Resonator' : 'Weapon'
  }
  return ''
}

export function isWuwaTrackerPayload(raw: unknown): raw is WuwaTrackerExport {
  if (!raw || typeof raw !== 'object') return false
  const obj = raw as Record<string, unknown>
  return (
    typeof obj.playerId === 'string' &&
    obj.playerId.trim().length > 0 &&
    Array.isArray(obj.pulls)
  )
}

/**
 * Parses a WuWa Tracker (`wuwatracker.com`) JSON export into our normalized `AccountData`.
 * Backfills missing legacy `resourceId` entries via same-file name map or deterministic negative ID.
 */
export function parseWuwaTrackerJson(raw: WuwaTrackerExport): AccountData {
  const uid = raw.playerId.trim()
  const serverRegion: ServerRegion = uid.startsWith('1') ? 'cn' : 'global'

  // Pass 1: collect positive resourceId by item name for backfilling legacy pulls
  const nameToId = new Map<string, number>()
  for (const item of raw.pulls) {
    if (
      item &&
      typeof item.resourceId === 'number' &&
      item.resourceId > 0 &&
      typeof item.name === 'string' &&
      item.name.length > 0
    ) {
      if (!nameToId.has(item.name)) {
        nameToId.set(item.name, Math.trunc(item.resourceId))
      }
    }
  }

  const pools: Record<string, GachaRecord[]> = {}

  for (const item of raw.pulls) {
    if (!item || typeof item !== 'object') continue
    const poolKey = String(Math.trunc(Number(item.cardPoolType)))
    if (!KNOWN_POOL_IDS.has(poolKey)) continue

    const name = String(item.name ?? '')
    const directId =
      typeof item.resourceId === 'number' && Number.isFinite(item.resourceId)
        ? Math.trunc(item.resourceId)
        : 0

    let resourceId: number
    if (directId > 0) {
      resourceId = directId
    } else if (nameToId.has(name)) {
      resourceId = nameToId.get(name)!
    } else {
      resourceId = syntheticResourceIdForName(name)
    }

    const record: GachaRecord = {
      cardPoolType: poolKey,
      resourceId,
      qualityLevel: Math.trunc(Number(item.qualityLevel)) || 3,
      resourceType: inferResourceType(resourceId, item.resourceType),
      name,
      count: Math.trunc(Number(item.count)) || 1,
      time: utcIsoToServerCst(String(item.time ?? ''))
    }

    if (!pools[poolKey]) pools[poolKey] = []
    pools[poolKey].push(record)
  }

  // Ensure each pool is stored newest-first (WuWa Tracker exports can be oldest-first or newest-first)
  for (const poolKey of Object.keys(pools)) {
    const list = pools[poolKey]
    if (list.length >= 2 && list[0].time < list[list.length - 1].time) {
      list.reverse()
    }
  }

  return {
    schemaVersion: 1,
    gameId: 'wuwa',
    uid,
    serverRegion,
    lang: 'en',
    updatedAt: new Date().toISOString(),
    pools
  }
}

/**
 * Exports normalized `AccountData` to WuWa Tracker compatible JSON (`wuwatracker-pulls`).
 */
export function toWuwaTrackerJson(account: AccountData): WuwaTrackerExport {
  const pulls: WuwaTrackerPull[] = []

  const poolKeys = Object.keys(account.pools).sort(
    (a, b) => Number(a) - Number(b)
  )
  for (const poolKey of poolKeys) {
    const records = account.pools[poolKey] ?? []
    for (const rec of records) {
      pulls.push({
        cardPoolType: Number(poolKey),
        resourceId: rec.resourceId > 0 ? rec.resourceId : undefined,
        qualityLevel: rec.qualityLevel,
        resourceType: rec.resourceType || undefined,
        name: rec.name,
        count: rec.count || 1,
        time: serverCstToUtcIso(rec.time)
      })
    }
  }

  return {
    playerId: account.uid,
    pulls
  }
}
