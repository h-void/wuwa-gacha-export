import ExcelJS from 'exceljs'
import { getGameConfig } from '@games/registry'
import { TRANSLATIONS } from '@shared/i18n'
import { computeAccountStats } from '@shared/stats'
import type { AccountData, FiftyFiftyOutcome, LocaleCode } from '@shared/types'

function sanitizeSheetName(name: string, used: Set<string>, fallbackKey: string): string {
  let clean = name.replace(/[*?:\/\\\[\]]/g, ' ').trim().slice(0, 31) || `Pool_${fallbackKey}`
  if (used.has(clean)) {
    clean = `${clean.slice(0, 26)}_${fallbackKey}`.slice(0, 31)
  }
  used.add(clean)
  return clean
}

function styleCell(
  cell: ExcelJS.Cell,
  options: { fill?: string; color?: string; bold?: boolean; align?: 'left' | 'center' | 'right' }
): void {
  cell.border = {
    top: { style: 'thin', color: { argb: 'FFD6D3CD' } },
    left: { style: 'thin', color: { argb: 'FFD6D3CD' } },
    bottom: { style: 'thin', color: { argb: 'FFD6D3CD' } },
    right: { style: 'thin', color: { argb: 'FFD6D3CD' } }
  }
  if (options.fill) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: options.fill }
    }
  }
  cell.font = {
    name: 'Microsoft YaHei',
    size: 10,
    color: { argb: options.color ?? 'FF27272A' },
    bold: Boolean(options.bold)
  }
  if (options.align) {
    cell.alignment = { horizontal: options.align, vertical: 'middle' }
  }
}

function formatOutcome(outcome: FiftyFiftyOutcome | undefined, locale: LocaleCode): string {
  const t = TRANSLATIONS[locale].pool
  if (outcome === 'won') return t.outcomeWon
  if (outcome === 'lost') return t.outcomeLost
  if (outcome === 'guaranteed') return t.outcomeGuaranteed
  return ''
}

export async function createExcelBuffer(
  account: AccountData,
  locale: LocaleCode = 'zh-CN'
): Promise<Uint8Array> {
  const gameConfig = getGameConfig(account.gameId)
  const overview = computeAccountStats(account, gameConfig)
  if (overview.totalPulls === 0) {
    throw new Error('当前账号暂无可导出的抽卡记录')
  }

  const t = TRANSLATIONS[locale]
  const poolConfigById = new Map(gameConfig.pools.map((p) => [p.id, p]))
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Kuro Gacha Export'
  workbook.created = new Date()

  const usedNames = new Set<string>()

  // 1. Summary sheet
  const summarySheet = workbook.addWorksheet(
    sanitizeSheetName(t.excel.summarySheet, usedNames, 'summary'),
    { views: [{ state: 'frozen', ySplit: 1 }] }
  )
  const sh = t.excel.summaryHeaders
  summarySheet.columns = [
    { header: sh.pool, key: 'pool', width: 24 },
    { header: sh.total, key: 'total', width: 12 },
    { header: sh.fiveStars, key: 'fiveStars', width: 12 },
    { header: sh.fourStars, key: 'fourStars', width: 12 },
    { header: sh.avgFiveStar, key: 'avgFiveStar', width: 14 },
    { header: sh.fiftyFifty, key: 'fiftyFifty', width: 16 },
    { header: sh.currentPity, key: 'currentPity', width: 16 },
    { header: sh.currency, key: 'currency', width: 16 }
  ]

  for (const poolId of overview.orderedPoolIds) {
    const stats = overview.pools[poolId]
    const poolName = poolConfigById.get(poolId)?.names[locale] ?? `Pool #${poolId}`
    summarySheet.addRow({
      pool: poolName,
      total: stats.totalPulls,
      fiveStars: stats.fiveStarCount,
      fourStars: stats.fourStarCount,
      avgFiveStar: stats.avgPullsPerFiveStar !== null ? Number(stats.avgPullsPerFiveStar.toFixed(2)) : '-',
      fiftyFifty:
        stats.fiftyFiftyWinRate !== null
          ? `${(stats.fiftyFiftyWinRate * 100).toFixed(1)}% (${stats.fiftyFiftyWins}/${stats.fiftyFiftyWins + stats.fiftyFiftyLosses})`
          : '-',
      currentPity: `${stats.pity5}/${stats.hardPity5}${stats.isNextGuaranteed ? ` (${t.pool.guaranteedBadge})` : ''}`,
      currency: stats.currencySpent
    })
  }

  summarySheet.eachRow((row, rowNumber) => {
    row.eachCell((cell) => {
      if (rowNumber === 1) {
        styleCell(cell, { fill: 'FFE6E2D8', color: 'FF1F242D', bold: true, align: 'center' })
      } else {
        styleCell(cell, { fill: rowNumber % 2 === 0 ? 'FFFAF9F6' : 'FFFFFFFF' })
      }
    })
  })

  // 2. Per-pool sheets (chronological oldest -> newest)
  const h = t.excel.headers
  for (const poolId of overview.orderedPoolIds) {
    const stats = overview.pools[poolId]
    const poolName = poolConfigById.get(poolId)?.names[locale] ?? `Pool_${poolId}`
    const sheet = workbook.addWorksheet(
      sanitizeSheetName(poolName, usedNames, poolId),
      { views: [{ state: 'frozen', ySplit: 1 }] }
    )
    sheet.columns = [
      { header: h.time, key: 'time', width: 22 },
      { header: h.name, key: 'name', width: 20 },
      { header: h.type, key: 'type', width: 12 },
      { header: h.rank, key: 'rank', width: 8 },
      { header: h.total, key: 'total', width: 10 },
      { header: h.pity, key: 'pity', width: 10 },
      { header: h.remark, key: 'remark', width: 14 }
    ]

    for (const rec of stats.annotatedRecords) {
      sheet.addRow({
        time: rec.time,
        name: rec.name,
        type: rec.resourceType,
        rank: rec.qualityLevel,
        total: rec.totalIndex,
        pity: rec.pityIndex,
        remark: formatOutcome(rec.outcome, locale)
      })
    }

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell) => {
          styleCell(cell, { fill: 'FFE6E2D8', color: 'FF1F242D', bold: true, align: 'center' })
        })
        return
      }
      const rec = stats.annotatedRecords[rowNumber - 2]
      const rank = rec?.qualityLevel ?? 3
      const color =
        rank >= 5 ? 'FFB8741E' : rank === 4 ? 'FF7E3AF2' : 'FF6B7280'
      const fill =
        rank >= 5 ? 'FFFFFBEB' : rank === 4 ? 'FFFAF5FF' : 'FFFFFFFF'
      row.eachCell((cell) => {
        styleCell(cell, { fill, color, bold: rank >= 4 })
      })
    })
  }

  // 3. Raw data sheet for lossless archiving
  const rawSheet = workbook.addWorksheet(
    sanitizeSheetName('rawData', usedNames, 'raw'),
    { views: [{ state: 'frozen', ySplit: 1 }] }
  )
  rawSheet.columns = [
    { header: 'uid', key: 'uid', width: 14 },
    { header: 'cardPoolType', key: 'cardPoolType', width: 14 },
    { header: 'resourceId', key: 'resourceId', width: 14 },
    { header: 'qualityLevel', key: 'qualityLevel', width: 12 },
    { header: 'resourceType', key: 'resourceType', width: 14 },
    { header: 'name', key: 'name', width: 22 },
    { header: 'count', key: 'count', width: 8 },
    { header: 'time', key: 'time', width: 22 }
  ]
  for (const poolId of overview.orderedPoolIds) {
    const list = account.pools[poolId] ?? []
    for (const rec of list) {
      rawSheet.addRow({
        uid: account.uid,
        cardPoolType: poolId,
        resourceId: rec.resourceId,
        qualityLevel: rec.qualityLevel,
        resourceType: rec.resourceType,
        name: rec.name,
        count: rec.count,
        time: rec.time
      })
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer()
  return new Uint8Array(arrayBuffer as ArrayBuffer)
}
