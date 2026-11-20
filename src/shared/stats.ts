import type {
  AccountData,
  AccountOverviewStats,
  AnnotatedRecord,
  FiftyFiftyOutcome,
  FiveStarHit,
  GachaRecord,
  GameConfig,
  PityBucket,
  PoolConfig,
  PoolStats
} from './types'

function createFallbackPoolConfig(poolId: string): PoolConfig {
  const num = parseInt(poolId, 10) || 0
  return {
    id: poolId,
    numericId: num,
    names: {
      'zh-CN': `未知卡池 #${poolId}`,
      'zh-TW': `未知卡池 #${poolId}`,
      'en-US': `Unknown Pool #${poolId}`
    },
    shortNames: {
      'zh-CN': `卡池 ${poolId}`,
      'zh-TW': `卡池 ${poolId}`,
      'en-US': `Pool ${poolId}`
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: 'standard'
  }
}

function buildPityBuckets(hardPity5: number, hits: FiveStarHit[]): PityBucket[] {
  const bucketCount = Math.ceil(hardPity5 / 10)
  const buckets: PityBucket[] = []
  for (let i = 0; i < bucketCount; i++) {
    const min = i * 10 + 1
    const max = Math.min((i + 1) * 10, hardPity5)
    buckets.push({
      label: `${min}-${max}`,
      min,
      max,
      count: 0
    })
  }
  for (const hit of hits) {
    const idx = Math.min(
      buckets.length - 1,
      Math.max(0, Math.floor((hit.pullsUsed - 1) / 10))
    )
    if (buckets[idx]) buckets[idx].count += 1
  }
  return buckets
}

/**
 * Computes full statistics for a single pool.
 * Input `newestFirstRecords` is stored newest-first; internally traversed oldest -> newest.
 */
export function computePoolStats(
  newestFirstRecords: GachaRecord[],
  poolConfig: PoolConfig,
  gameConfig: GameConfig
): PoolStats {
  const chronological = [...newestFirstRecords].reverse()
  const standardSet = new Set(gameConfig.standardFiveStarCharIds)

  let fiveStarCount = 0
  let fourStarCount = 0
  let threeStarCount = 0
  let pity5 = 0
  let pity4 = 0
  let isNextGuaranteed = false
  let fiftyFiftyWins = 0
  let fiftyFiftyLosses = 0

  let completedFiveStarPulls = 0
  let currentUpCyclePulls = 0
  let completedUpCyclePulls = 0
  let completedUpCycleCount = 0

  const fiveStarHistory: FiveStarHit[] = []
  const annotatedRecords: AnnotatedRecord[] = []

  for (let i = 0; i < chronological.length; i++) {
    const rec = chronological[i]
    const rank = Number(rec.qualityLevel)
    pity5 += 1
    pity4 += 1
    currentUpCyclePulls += 1

    let outcome: FiftyFiftyOutcome | undefined

    if (rank >= 5) {
      fiveStarCount += 1
      const pullsUsed = pity5
      completedFiveStarPulls += pullsUsed

      if (poolConfig.hasFiftyFifty) {
        const isStandardChar = standardSet.has(Number(rec.resourceId))
        if (isNextGuaranteed) {
          outcome = 'guaranteed'
          isNextGuaranteed = false
          completedUpCyclePulls += currentUpCyclePulls
          completedUpCycleCount += 1
          currentUpCyclePulls = 0
        } else if (isStandardChar) {
          outcome = 'lost'
          fiftyFiftyLosses += 1
          isNextGuaranteed = true
        } else {
          outcome = 'won'
          fiftyFiftyWins += 1
          completedUpCyclePulls += currentUpCyclePulls
          completedUpCycleCount += 1
          currentUpCyclePulls = 0
        }
      } else {
        outcome = 'na'
      }

      fiveStarHistory.push({
        name: rec.name,
        resourceId: rec.resourceId,
        resourceType: rec.resourceType,
        time: rec.time,
        pullsUsed,
        outcome,
        poolId: poolConfig.id
      })

      annotatedRecords.push({
        ...rec,
        totalIndex: i + 1,
        pityIndex: pullsUsed,
        outcome
      })

      pity5 = 0
      // In Wuthering Waves, a 5-star pull also resets the 4-star pity counter
      pity4 = 0
    } else if (rank === 4) {
      fourStarCount += 1
      annotatedRecords.push({
        ...rec,
        totalIndex: i + 1,
        pityIndex: pity5
      })
      pity4 = 0
    } else {
      threeStarCount += 1
      annotatedRecords.push({
        ...rec,
        totalIndex: i + 1,
        pityIndex: pity5
      })
    }
  }

  const totalPulls = chronological.length
  const fiftyFiftyAttempts = fiftyFiftyWins + fiftyFiftyLosses

  return {
    poolId: poolConfig.id,
    totalPulls,
    currencySpent: totalPulls * gameConfig.currencyPerPull,
    fiveStarCount,
    fourStarCount,
    threeStarCount,
    fiveStarRate: totalPulls > 0 ? fiveStarCount / totalPulls : 0,
    fourStarRate: totalPulls > 0 ? fourStarCount / totalPulls : 0,
    pity5,
    hardPity5: poolConfig.hardPity5,
    softPity5Start: poolConfig.softPity5Start,
    remainingPity5: Math.max(0, poolConfig.hardPity5 - pity5),
    pity4,
    hardPity4: poolConfig.hardPity4,
    avgPullsPerFiveStar:
      fiveStarCount > 0 ? completedFiveStarPulls / fiveStarCount : null,
    avgPullsPerLimitedUp:
      poolConfig.hasFiftyFifty && completedUpCycleCount > 0
        ? completedUpCyclePulls / completedUpCycleCount
        : null,
    hasFiftyFifty: poolConfig.hasFiftyFifty,
    fiftyFiftyWins,
    fiftyFiftyLosses,
    fiftyFiftyWinRate:
      poolConfig.hasFiftyFifty && fiftyFiftyAttempts > 0
        ? fiftyFiftyWins / fiftyFiftyAttempts
        : null,
    isNextGuaranteed: poolConfig.hasFiftyFifty ? isNextGuaranteed : false,
    firstTime: chronological.length > 0 ? chronological[0].time : null,
    lastTime:
      chronological.length > 0
        ? chronological[chronological.length - 1].time
        : null,
    fiveStarHistory,
    annotatedRecords,
    pityDistribution: buildPityBuckets(poolConfig.hardPity5, fiveStarHistory)
  }
}

export function computeAccountStats(
  account: AccountData,
  gameConfig: GameConfig
): AccountOverviewStats {
  const poolConfigById = new Map(gameConfig.pools.map((p) => [p.id, p]))
  const pools: Record<string, PoolStats> = {}

  const presentIds = Object.keys(account.pools).filter(
    (id) => Array.isArray(account.pools[id]) && account.pools[id].length > 0
  )

  const orderedPoolIds: string[] = []
  for (const id of gameConfig.poolOrder) {
    if (presentIds.includes(id)) orderedPoolIds.push(id)
  }
  for (const id of presentIds) {
    if (!orderedPoolIds.includes(id)) orderedPoolIds.push(id)
  }

  let totalPulls = 0
  let fiveStarCount = 0
  let fourStarCount = 0
  let threeStarCount = 0
  let totalFiveStarPullCost = 0
  let limitedFiveStarWins = 0
  let limitedFiveStarLosses = 0

  const monthMap = new Map<string, { count: number; fiveStars: number }>()

  for (const poolId of orderedPoolIds) {
    const records = account.pools[poolId] ?? []
    const cfg = poolConfigById.get(poolId) ?? createFallbackPoolConfig(poolId)
    const stats = computePoolStats(records, cfg, gameConfig)
    pools[poolId] = stats

    totalPulls += stats.totalPulls
    fiveStarCount += stats.fiveStarCount
    fourStarCount += stats.fourStarCount
    threeStarCount += stats.threeStarCount

    for (const hit of stats.fiveStarHistory) {
      totalFiveStarPullCost += hit.pullsUsed
    }

    if (stats.hasFiftyFifty) {
      limitedFiveStarWins += stats.fiftyFiftyWins
      limitedFiveStarLosses += stats.fiftyFiftyLosses
    }

    for (const rec of records) {
      const month = rec.time.slice(0, 7)
      if (/^\d{4}-\d{2}$/.test(month)) {
        const entry = monthMap.get(month) ?? { count: 0, fiveStars: 0 }
        entry.count += 1
        if (Number(rec.qualityLevel) >= 5) entry.fiveStars += 1
        monthMap.set(month, entry)
      }
    }
  }

  const monthlyPulls = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, count: v.count, fiveStars: v.fiveStars }))

  const attempts = limitedFiveStarWins + limitedFiveStarLosses

  return {
    totalPulls,
    currencySpent: totalPulls * gameConfig.currencyPerPull,
    fiveStarCount,
    fourStarCount,
    threeStarCount,
    avgPullsPerFiveStar:
      fiveStarCount > 0 ? totalFiveStarPullCost / fiveStarCount : null,
    limitedFiveStarWins,
    limitedFiveStarLosses,
    limitedFiftyFiftyWinRate: attempts > 0 ? limitedFiveStarWins / attempts : null,
    activePoolCount: orderedPoolIds.length,
    monthlyPulls,
    pools,
    orderedPoolIds
  }
}
