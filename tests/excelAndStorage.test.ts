import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ExcelJS from 'exceljs'
import { afterEach, describe, expect, it } from 'vitest'
import { GAME_IDS, getGameConfig } from '@games/registry'
import { createExcelBuffer } from '../src/main/excelExporter'
import {
  createNativeBackupBundle,
  createWuwaTrackerExportJson,
  importJsonStringIntoStorage
} from '../src/main/jsonExporter'
import { LocalStorage } from '../src/main/storage'
import type { AccountData } from '@shared/types'

const tempDirs: string[] = []

async function makeTempStorage(): Promise<LocalStorage> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wuwa-gacha-test-'))
  tempDirs.push(dir)
  const storage = new LocalStorage(dir)
  await storage.ensureInitialized()
  return storage
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await fs.rm(dir, { recursive: true, force: true })
  }
})

const SAMPLE_ACCOUNT: AccountData = {
  schemaVersion: 1,
  gameId: 'wuwa',
  uid: '106485288',
  serverRegion: 'cn',
  lang: 'zh-Hans',
  updatedAt: '2026-06-01T10:00:00.000Z',
  pools: {
    '1': [
      {
        cardPoolType: '1',
        resourceId: 1211,
        qualityLevel: 5,
        resourceType: '角色',
        name: '达妮娅',
        count: 1,
        time: '2026-05-21 10:39:03'
      },
      {
        cardPoolType: '1',
        resourceId: 1503,
        qualityLevel: 5,
        resourceType: '角色',
        name: '维里奈',
        count: 1,
        time: '2026-05-20 10:39:03'
      }
    ],
    '2': [
      {
        cardPoolType: '2',
        resourceId: 21010095,
        qualityLevel: 5,
        resourceType: '武器',
        name: '限定专武',
        count: 1,
        time: '2026-05-22 10:39:03'
      }
    ]
  }
}

describe('Registry, LocalStorage, JSON backup, and Excel export', () => {
  it('registers wuwa as an HTTP-API game adapter with 13 pools', () => {
    expect(GAME_IDS).toContain('wuwa')
    const cfg = getGameConfig('wuwa')
    expect(cfg.pools).toHaveLength(13)
  })

  it('persists accounts, supports native & WuWa Tracker imports, and backs up deleted accounts', async () => {
    const storage = await makeTempStorage()
    await storage.saveAccount(SAMPLE_ACCOUNT)

    const listed = await storage.listAccounts('wuwa')
    expect(listed).toHaveLength(1)
    expect(listed[0].uid).toBe('106485288')
    expect(listed[0].totalPulls).toBe(3)

    // Export native bundle and import into a fresh storage
    const nativeObj = createNativeBackupBundle([SAMPLE_ACCOUNT], '1.0.0')
    expect(nativeObj.schema).toBe('wuwa-gacha-export-v1')
    const nativeBundle = JSON.stringify(nativeObj)
    const storage2 = await makeTempStorage()
    const importedNative = await importJsonStringIntoStorage(nativeBundle, storage2, 'wuwa')
    expect(importedNative.format).toBe('native')
    expect(importedNative.addedCount).toBe(3)

    // Re-importing same bundle adds 0 duplicates
    const importedAgain = await importJsonStringIntoStorage(nativeBundle, storage2, 'wuwa')
    expect(importedAgain.addedCount).toBe(0)
    expect(importedAgain.duplicateCount).toBe(3)

    // Legacy kuro-gacha-export-v1 backup schema remains importable
    const legacyBundle = JSON.stringify({ ...nativeObj, schema: 'kuro-gacha-export-v1' })
    const storageLegacy = await makeTempStorage()
    const importedLegacy = await importJsonStringIntoStorage(legacyBundle, storageLegacy, 'wuwa')
    expect(importedLegacy.format).toBe('native')
    expect(importedLegacy.addedCount).toBe(3)

    // Export WuWa Tracker JSON and import into a fresh storage
    const wtJson = createWuwaTrackerExportJson(SAMPLE_ACCOUNT)
    const storage3 = await makeTempStorage()
    const importedWt = await importJsonStringIntoStorage(wtJson, storage3, 'wuwa')
    expect(importedWt.format).toBe('wuwa-tracker')
    expect(importedWt.addedCount).toBe(3)

    // Delete account creates a backup file in backups/wuwa/
    await storage.deleteAccount('wuwa', '106485288')
    expect(await storage.listAccounts('wuwa')).toHaveLength(0)
    const backups = await fs.readdir(path.join(storage.baseDir, 'backups', 'wuwa'))
    expect(backups.some((f) => f.startsWith('deleted-106485288-'))).toBe(true)
  })

  it('generates a valid multi-sheet Excel workbook with Summary, pool sheets, and rawData', async () => {
    const buffer = await createExcelBuffer(SAMPLE_ACCOUNT, 'zh-CN')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(Buffer.from(buffer) as unknown as Parameters<ExcelJS.Xlsx['load']>[0])

    const sheetNames = wb.worksheets.map((ws) => ws.name)
    expect(sheetNames).toContain('总览统计')
    expect(sheetNames).toContain('角色活动唤取')
    expect(sheetNames).toContain('武器活动唤取')
    expect(sheetNames).toContain('rawData')

    const charSheet = wb.getWorksheet('角色活动唤取')!
    // Row 1: header; Row 2: Verina (chronological #1, lost 50/50); Row 3: Denia (#2, guaranteed)
    expect(charSheet.getRow(2).getCell(2).value).toBe('维里奈')
    expect(charSheet.getRow(2).getCell(7).value).toBe('歪')
    expect(charSheet.getRow(3).getCell(2).value).toBe('达妮娅')
    expect(charSheet.getRow(3).getCell(7).value).toBe('大保底')
  })
})
