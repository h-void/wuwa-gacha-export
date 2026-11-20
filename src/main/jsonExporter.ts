import {
  isWuwaTrackerPayload,
  parseWuwaTrackerJson,
  toWuwaTrackerJson
} from '@games/wuwa/wuwaTracker'
import { mergeBackupRecords } from '@shared/mergeRecords'
import type {
  AccountData,
  GameId,
  ImportResult,
  NativeBackupBundle
} from '@shared/types'
import type { LocalStorage } from './storage'

export function createNativeBackupBundle(
  accounts: AccountData[],
  appVersion: string
): NativeBackupBundle {
  return {
    schema: 'wuwa-gacha-export-v1',
    exportedAt: new Date().toISOString(),
    appVersion,
    accounts
  }
}

export function isNativeBackupBundle(raw: unknown): raw is NativeBackupBundle {
  if (!raw || typeof raw !== 'object') return false
  const obj = raw as Record<string, unknown>
  return (
    (obj.schema === 'wuwa-gacha-export-v1' || obj.schema === 'kuro-gacha-export-v1') &&
    Array.isArray(obj.accounts)
  )
}

export function isSingleAccountJson(raw: unknown): raw is AccountData {
  if (!raw || typeof raw !== 'object') return false
  const obj = raw as Record<string, unknown>
  return (
    typeof obj.uid === 'string' &&
    obj.uid.length > 0 &&
    typeof obj.pools === 'object' &&
    obj.pools !== null &&
    !Array.isArray(obj.pools)
  )
}

export function createWuwaTrackerExportJson(account: AccountData): string {
  return JSON.stringify(toWuwaTrackerJson(account), null, 2)
}

/**
 * Parses and merges either a native `wuwa-gacha-export-v1` backup JSON,
 * a single `gacha-list-<uid>.json` file, or a `wuwatracker.com` JSON export.
 */
export async function importJsonStringIntoStorage(
  content: string,
  storage: LocalStorage,
  defaultGameId: GameId = 'wuwa'
): Promise<ImportResult> {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('文件内容不是有效的 JSON 格式')
  }

  let format: ImportResult['format']
  let incomingAccounts: AccountData[]

  if (isNativeBackupBundle(parsed)) {
    format = 'native'
    incomingAccounts = parsed.accounts
  } else if (isSingleAccountJson(parsed)) {
    format = 'native'
    incomingAccounts = [
      {
        ...parsed,
        schemaVersion: 1,
        gameId: parsed.gameId ?? defaultGameId
      }
    ]
  } else if (isWuwaTrackerPayload(parsed)) {
    format = 'wuwa-tracker'
    incomingAccounts = [parseWuwaTrackerJson(parsed)]
  } else {
    throw new Error('无法识别该 JSON 格式（仅支持原生备份或 WuWa Tracker 导出文件）')
  }

  let totalAdded = 0
  let totalDup = 0
  const savedAccounts: AccountData[] = []

  for (const incoming of incomingAccounts) {
    const gameId = incoming.gameId ?? defaultGameId
    const existing = await storage.loadAccount(gameId, incoming.uid)
    const mergedPools: AccountData['pools'] = { ...(existing?.pools ?? {}) }

    for (const [poolId, incomingList] of Object.entries(incoming.pools ?? {})) {
      if (!Array.isArray(incomingList) || incomingList.length === 0) continue
      const localList = mergedPools[poolId] ?? []
      const res = mergeBackupRecords(localList, incomingList)
      mergedPools[poolId] = res.merged
      totalAdded += res.addedCount
      totalDup += res.duplicateCount
    }

    const mergedAccount: AccountData = {
      schemaVersion: 1,
      gameId,
      uid: incoming.uid,
      serverRegion:
        existing?.serverRegion ??
        incoming.serverRegion ??
        (incoming.uid.startsWith('1') ? 'cn' : 'global'),
      lang: existing?.lang ?? incoming.lang ?? 'zh-Hans',
      updatedAt: new Date().toISOString(),
      pools: mergedPools
    }

    await storage.saveAccount(mergedAccount)
    savedAccounts.push(mergedAccount)
  }

  if (savedAccounts.length > 0) {
    const latest = savedAccounts[0]
    const config = await storage.loadConfig()
    await storage.updateConfig({
      currentGame: latest.gameId,
      currentUidByGame: {
        ...config.currentUidByGame,
        [latest.gameId]: latest.uid
      }
    })
  }

  return {
    format,
    accounts: savedAccounts,
    addedCount: totalAdded,
    duplicateCount: totalDup
  }
}
