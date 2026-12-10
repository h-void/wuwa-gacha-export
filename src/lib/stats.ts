import { matchBannerPhase } from "@/data/banners";
import {
  CURRENCY_PER_PULL,
  getPoolConfig,
  getPoolOrder,
  getStandardFiveStarCharIds,
} from "@/data/pools";
import type {
  AccountData,
  AccountOverviewStats,
  AnnotatedRecord,
  BannerSegmentStats,
  FiftyFiftyOutcome,
  FiveStarHit,
  GachaRecord,
  PityBucket,
  PitySummary,
  PoolConfig,
  PoolStats,
} from "@/types/gacha";

export function buildPityBuckets(
  hardPity5: number,
  hits: readonly FiveStarHit[],
  step = 10,
): PityBucket[] {
  const safeStep = Math.max(1, Math.floor(step));
  const bucketCount = Math.max(1, Math.ceil(hardPity5 / safeStep));
  const buckets: PityBucket[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const min = i * safeStep + 1;
    const max = Math.min((i + 1) * safeStep, hardPity5);
    buckets.push({ label: `${min}-${max}`, min, max, count: 0 });
  }
  for (const hit of hits) {
    const idx = Math.min(
      buckets.length - 1,
      Math.max(0, Math.floor((hit.pullsUsed - 1) / safeStep)),
    );
    const target = buckets[idx];
    if (target) target.count += 1;
  }
  return buckets;
}

export function computePitySummary(hits: readonly FiveStarHit[]): PitySummary {
  if (hits.length === 0) {
    return { count: 0, min: null, median: null, max: null, avg: null };
  }
  const sorted = hits.map((h) => h.pullsUsed).toSorted((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? (sorted[mid] ?? null)
      : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return {
    count: sorted.length,
    min: sorted[0] ?? null,
    median,
    max: sorted.at(-1) ?? null,
    avg: sum / sorted.length,
  };
}

export function maskUid(uid: string): string {
  const trimmed = uid.trim();
  if (trimmed.length <= 4) return "****";
  if (trimmed.length <= 6) return `${trimmed.slice(0, 1)}***${trimmed.slice(-1)}`;
  const prefix = trimmed.slice(0, 3);
  const suffix = trimmed.slice(-3);
  return `${prefix}***${suffix}`;
}

export function formatUidForDisplay(uid: string, hideUid: boolean): string {
  return hideUid ? maskUid(uid) : uid;
}

export function computePoolStats(
  newestFirstRecords: readonly GachaRecord[],
  poolConfig: PoolConfig,
): PoolStats {
  const standardSet = new Set<number>(getStandardFiveStarCharIds());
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
        const isStandardChar = standardSet.has(rec.resourceId);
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
  for (const id of getPoolOrder()) {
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

/**
 * Computes segmented statistics for a pool by official banner / rerun phase (default)
 * or by calendar month (`YYYY-MM`), preserving true cross-phase carried pity & 50/50 outcomes.
 * Records outside the known phase schedule (e.g. future 4.x versions or standard pools)
 * automatically fall back to clean monthly buckets.
 */
export function computePoolSegments(
  stats: PoolStats,
  mode: "phase" | "monthly" = "phase",
): BannerSegmentStats[] {
  const buckets = new Map<
    string,
    {
      segmentId: string;
      version?: string;
      phase?: number;
      kind: BannerSegmentStats["kind"];
      startDate: string;
      endDate: string;
      featured: BannerSegmentStats["featured"];
      totalPulls: number;
      fiveStarCount: number;
      fourStarCount: number;
      threeStarCount: number;
      fiveStarPullCost: number;
      fiftyFiftyWins: number;
      fiftyFiftyLosses: number;
      fiveStarHits: FiveStarHit[];
      firstTime: string;
      lastTime: string;
    }
  >();

  for (const rec of stats.annotatedRecords) {
    const matched = mode === "phase" ? matchBannerPhase(stats.poolId, rec.time) : null;
    const month = rec.time.slice(0, 7);
    const safeMonth = /^\d{4}-\d{2}$/.test(month) ? month : "unknown";
    const key = matched ? `phase:${matched.id}` : `month:${safeMonth}`;

    let entry = buckets.get(key);
    if (!entry) {
      entry = {
        segmentId: matched ? matched.id : safeMonth,
        version: matched?.version,
        phase: matched?.phase,
        kind: matched ? matched.kind : "monthly",
        startDate: matched ? matched.startDate : `${safeMonth}-01`,
        endDate: matched ? matched.endDate : `${safeMonth}-31`,
        featured: matched ? matched.featured : [],
        totalPulls: 0,
        fiveStarCount: 0,
        fourStarCount: 0,
        threeStarCount: 0,
        fiveStarPullCost: 0,
        fiftyFiftyWins: 0,
        fiftyFiftyLosses: 0,
        fiveStarHits: [],
        firstTime: rec.time,
        lastTime: rec.time,
      };
      buckets.set(key, entry);
    }

    entry.totalPulls += 1;
    if (rec.time < entry.firstTime) entry.firstTime = rec.time;
    if (rec.time > entry.lastTime) entry.lastTime = rec.time;

    if (rec.qualityLevel >= 5) {
      entry.fiveStarCount += 1;
      entry.fiveStarPullCost += rec.pityIndex;
      if (rec.outcome === "won") entry.fiftyFiftyWins += 1;
      if (rec.outcome === "lost") entry.fiftyFiftyLosses += 1;
      entry.fiveStarHits.push({
        name: rec.name,
        resourceId: rec.resourceId,
        resourceType: rec.resourceType,
        time: rec.time,
        pullsUsed: rec.pityIndex,
        outcome: rec.outcome ?? "na",
        poolId: stats.poolId,
      });
    } else if (rec.qualityLevel === 4) {
      entry.fourStarCount += 1;
    } else {
      entry.threeStarCount += 1;
    }
  }

  return Array.from(buckets.values())
    .map((entry) => ({
      segmentId: entry.segmentId,
      version: entry.version,
      phase: entry.phase,
      kind: entry.kind,
      startDate: entry.startDate,
      endDate: entry.endDate,
      featured: entry.featured,
      totalPulls: entry.totalPulls,
      currencySpent: entry.totalPulls * CURRENCY_PER_PULL,
      fiveStarCount: entry.fiveStarCount,
      fourStarCount: entry.fourStarCount,
      threeStarCount: entry.threeStarCount,
      avgPullsPerFiveStar:
        entry.fiveStarCount > 0 ? entry.fiveStarPullCost / entry.fiveStarCount : null,
      fiftyFiftyWins: entry.fiftyFiftyWins,
      fiftyFiftyLosses: entry.fiftyFiftyLosses,
      fiveStarHits: entry.fiveStarHits,
      firstTime: entry.firstTime,
      lastTime: entry.lastTime,
    }))
    .toSorted((a, b) => b.lastTime.localeCompare(a.lastTime));
}
