import {
  CURRENCY_PER_PULL,
  getPoolConfig,
  WUWA_POOL_ORDER,
  WUWA_STANDARD_FIVE_STAR_CHAR_IDS,
} from "@/data/pools";
import type {
  AccountData,
  AccountOverviewStats,
  AnnotatedRecord,
  FiftyFiftyOutcome,
  FiveStarHit,
  GachaRecord,
  PityBucket,
  PoolConfig,
  PoolStats,
} from "@/types/gacha";

const STANDARD_SET = new Set<number>(WUWA_STANDARD_FIVE_STAR_CHAR_IDS);

function buildPityBuckets(hardPity5: number, hits: FiveStarHit[]): PityBucket[] {
  const bucketCount = Math.max(1, Math.ceil(hardPity5 / 10));
  const buckets: PityBucket[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const min = i * 10 + 1;
    const max = Math.min((i + 1) * 10, hardPity5);
    buckets.push({ label: `${min}-${max}`, min, max, count: 0 });
  }
  for (const hit of hits) {
    const idx = Math.min(buckets.length - 1, Math.max(0, Math.floor((hit.pullsUsed - 1) / 10)));
    const target = buckets[idx];
    if (target) target.count += 1;
  }
  return buckets;
}

export function computePoolStats(
  newestFirstRecords: readonly GachaRecord[],
  poolConfig: PoolConfig,
): PoolStats {
  const chronological = newestFirstRecords.toReversed();

  let fiveStarCount = 0;
  let fourStarCount = 0;
  let threeStarCount = 0;
  let pity5 = 0;
  let pity4 = 0;
  let isNextGuaranteed = false;
  let fiftyFiftyWins = 0;
  let fiftyFiftyLosses = 0;

  let completedFiveStarPulls = 0;
  let currentUpCyclePulls = 0;
  let completedUpCyclePulls = 0;
  let completedUpCycleCount = 0;

  const fiveStarHistory: FiveStarHit[] = [];
  const annotatedRecords: AnnotatedRecord[] = [];

  for (let i = 0; i < chronological.length; i++) {
    const rec = chronological[i];
    if (!rec) continue;
    const rank = rec.qualityLevel;
    pity5 += 1;
    pity4 += 1;
    currentUpCyclePulls += 1;

    if (rank >= 5) {
      fiveStarCount += 1;
      const pullsUsed = pity5;
      completedFiveStarPulls += pullsUsed;

      let outcome: FiftyFiftyOutcome = "na";
      if (poolConfig.hasFiftyFifty) {
        const isStandardChar = STANDARD_SET.has(rec.resourceId);
        if (isNextGuaranteed) {
          outcome = "guaranteed";
          isNextGuaranteed = false;
          completedUpCyclePulls += currentUpCyclePulls;
          completedUpCycleCount += 1;
          currentUpCyclePulls = 0;
        } else if (isStandardChar) {
          outcome = "lost";
          fiftyFiftyLosses += 1;
          isNextGuaranteed = true;
        } else {
          outcome = "won";
          fiftyFiftyWins += 1;
          completedUpCyclePulls += currentUpCyclePulls;
          completedUpCycleCount += 1;
          currentUpCyclePulls = 0;
        }
      }

      fiveStarHistory.push({
        name: rec.name,
        resourceId: rec.resourceId,
        resourceType: rec.resourceType,
        time: rec.time,
        pullsUsed,
        outcome,
        poolId: poolConfig.id,
      });

      annotatedRecords.push({
        ...rec,
        totalIndex: i + 1,
        pityIndex: pullsUsed,
        outcome,
      });

      pity5 = 0;
      pity4 = 0;
    } else if (rank === 4) {
      fourStarCount += 1;
      annotatedRecords.push({ ...rec, totalIndex: i + 1, pityIndex: pity5 });
      pity4 = 0;
    } else {
      threeStarCount += 1;
      annotatedRecords.push({ ...rec, totalIndex: i + 1, pityIndex: pity5 });
    }
  }

  const totalPulls = chronological.length;
  const fiftyFiftyAttempts = fiftyFiftyWins + fiftyFiftyLosses;

  return {
    poolId: poolConfig.id,
    totalPulls,
    currencySpent: totalPulls * CURRENCY_PER_PULL,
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
    avgPullsPerFiveStar: fiveStarCount > 0 ? completedFiveStarPulls / fiveStarCount : null,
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
    firstTime: chronological[0]?.time ?? null,
    lastTime: chronological.at(-1)?.time ?? null,
    fiveStarHistory,
    annotatedRecords,
    pityDistribution: buildPityBuckets(poolConfig.hardPity5, fiveStarHistory),
  };
}

export function computeAccountStats(account: AccountData): AccountOverviewStats {
  const presentIds = Object.keys(account.pools).filter((id) => {
    const list = account.pools[id];
    return Array.isArray(list) && list.length > 0;
  });

  const orderedPoolIds: string[] = [];
  for (const id of WUWA_POOL_ORDER) {
    if (presentIds.includes(id)) orderedPoolIds.push(id);
  }
  for (const id of presentIds) {
    if (!orderedPoolIds.includes(id)) orderedPoolIds.push(id);
  }

  const pools: Record<string, PoolStats> = {};
  let totalPulls = 0;
  let fiveStarCount = 0;
  let fourStarCount = 0;
  let threeStarCount = 0;
  let totalFiveStarPullCost = 0;
  let limitedFiveStarWins = 0;
  let limitedFiveStarLosses = 0;

  const monthMap = new Map<string, { count: number; fiveStars: number }>();

  for (const poolId of orderedPoolIds) {
    const records = account.pools[poolId] ?? [];
    const stats = computePoolStats(records, getPoolConfig(poolId));
    pools[poolId] = stats;

    totalPulls += stats.totalPulls;
    fiveStarCount += stats.fiveStarCount;
    fourStarCount += stats.fourStarCount;
    threeStarCount += stats.threeStarCount;

    for (const hit of stats.fiveStarHistory) {
      totalFiveStarPullCost += hit.pullsUsed;
    }

    if (stats.hasFiftyFifty) {
      limitedFiveStarWins += stats.fiftyFiftyWins;
      limitedFiveStarLosses += stats.fiftyFiftyLosses;
    }

    for (const rec of records) {
      const month = rec.time.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(month)) {
        const entry = monthMap.get(month) ?? { count: 0, fiveStars: 0 };
        entry.count += 1;
        if (rec.qualityLevel >= 5) entry.fiveStars += 1;
        monthMap.set(month, entry);
      }
    }
  }

  const monthlyPulls = Array.from(monthMap.entries())
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, count: v.count, fiveStars: v.fiveStars }));

  const attempts = limitedFiveStarWins + limitedFiveStarLosses;

  return {
    totalPulls,
    currencySpent: totalPulls * CURRENCY_PER_PULL,
    fiveStarCount,
    fourStarCount,
    threeStarCount,
    avgPullsPerFiveStar: fiveStarCount > 0 ? totalFiveStarPullCost / fiveStarCount : null,
    limitedFiveStarWins,
    limitedFiveStarLosses,
    limitedFiftyFiftyWinRate: attempts > 0 ? limitedFiveStarWins / attempts : null,
    activePoolCount: orderedPoolIds.length,
    monthlyPulls,
    pools,
    orderedPoolIds,
  };
}
