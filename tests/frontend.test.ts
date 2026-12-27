import { describe, expect, it } from "vitest";
import {
  applyConveneMetadata,
  formatFeaturedUnitName,
  matchBannerPhase,
  resetConveneMetadata,
  WUWA_BANNER_PHASES,
} from "@/data/banners";
import { localizeResourceType } from "@/data/items";
import { applyPoolMetadata, getPoolConfig, resetPoolMetadata, WUWA_POOLS } from "@/data/pools";
import { formatMessage, LOCALE_OPTIONS, TRANSLATIONS } from "@/i18n";
import {
  buildPityBuckets,
  computeAccountStats,
  computePoolSegments,
  computePoolStats,
  computePitySummary,
  formatUidForDisplay,
  maskUid,
} from "@/lib/stats";
import type { AccountData, GachaRecord, LocaleCode } from "@/types/gacha";

const ALL_LOCALES: LocaleCode[] = ["zh-CN", "zh-TW", "en-US", "ja-JP", "ko-KR"];

function collectKeys(obj: object, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.toSorted();
}

function makeRec(
  time: string,
  resourceId: number,
  qualityLevel: number,
  name: string,
  cardPoolType = "1",
): GachaRecord {
  return {
    cardPoolType,
    resourceId,
    qualityLevel,
    resourceType: resourceId < 100_000 ? "角色" : "武器",
    name,
    count: 1,
    time,
  };
}

describe("5-language i18n & pool localization", () => {
  it("provides complete translations with identical keys for all 5 supported locales", () => {
    expect(LOCALE_OPTIONS.map((o) => o.code)).toEqual(ALL_LOCALES);
    const baseKeys = collectKeys(TRANSLATIONS["zh-CN"]);
    for (const locale of ALL_LOCALES) {
      const bundle = TRANSLATIONS[locale];
      expect(collectKeys(bundle)).toEqual(baseKeys);
      expect(bundle.app.title.length).toBeGreaterThan(0);
      expect(bundle.app.hideUidOn.length).toBeGreaterThan(0);
      expect(bundle.accountsModal.title.length).toBeGreaterThan(0);
      expect(bundle.accountsModal.syncFolderTitle.length).toBeGreaterThan(0);
      expect(bundle.shareCard.title.length).toBeGreaterThan(0);
      expect(bundle.shareCard.updating.length).toBeGreaterThan(0);
    }
    expect(formatMessage(TRANSLATIONS["ja-JP"].overview.activePools, { count: 4 })).toBe(
      "4 種類の集音を記録",
    );
    expect(formatMessage(TRANSLATIONS["ko-KR"].overview.activePools, { count: 4 })).toBe(
      "4개 배너 기록됨",
    );
  });

  it("defines official names & shortNames across all 5 locales for all 13 pools", () => {
    expect(WUWA_POOLS).toHaveLength(13);
    for (const pool of WUWA_POOLS) {
      for (const locale of ALL_LOCALES) {
        expect(pool.names[locale].trim().length).toBeGreaterThan(0);
        expect(pool.shortNames[locale].trim().length).toBeGreaterThan(0);
      }
    }
    expect(getPoolConfig("12").names["ko-KR"]).toBe("여정이 남긴 캐릭터 튜닝");
    expect(getPoolConfig("12").names["ja-JP"]).toBe("追憶キャラクター集音");
  });

  it("localizes Resonator and Weapon resource types across all 5 locales", () => {
    expect(localizeResourceType(1503, "角色", "ja-JP")).toBe("共鳴者");
    expect(localizeResourceType(1503, "Resonators", "ko-KR")).toBe("공명자");
    expect(localizeResourceType(21010013, "武器", "en-US")).toBe("Weapon");
  });
});

describe("Frontend convene statistics parity", () => {
  it("excludes guaranteed hits from 50/50 denominator and resets 4-star pity on 5-star", () => {
    const newestFirst: GachaRecord[] = [
      makeRec("2026-05-06 10:00:00", 21010013, 3, "三星武器"),
      makeRec("2026-05-05 10:00:00", 1211, 5, "达妮娅"),
      makeRec("2026-05-04 10:00:00", 1211, 5, "达妮娅"),
      makeRec("2026-05-03 10:00:00", 21010013, 3, "三星武器"),
      makeRec("2026-05-02 10:00:00", 1503, 5, "维里奈"),
      makeRec("2026-05-01 10:00:00", 21010013, 3, "三星武器"),
    ];
    const stats = computePoolStats(newestFirst, getPoolConfig("1"));
    expect(stats.fiveStarCount).toBe(3);
    expect(stats.fiftyFiftyWins).toBe(1);
    expect(stats.fiftyFiftyLosses).toBe(1);
    expect(stats.fiftyFiftyWinRate).toBeCloseTo(0.5);
    expect(stats.pity5).toBe(1);
    expect(stats.pity4).toBe(1);
    expect(stats.isNextGuaranteed).toBe(false);
  });

  it("aggregates multi-pool overview correctly", () => {
    const account: AccountData = {
      schemaVersion: 1,
      gameId: "wuwa",
      uid: "106485288",
      serverRegion: "cn",
      lang: "zh-Hans",
      updatedAt: "2026-06-01T10:00:00.000Z",
      pools: {
        "1": [makeRec("2026-05-20 10:00:00", 1503, 5, "维里奈", "1")],
        "5": [makeRec("2026-05-19 10:00:00", 1203, 5, "安可", "5")],
      },
    };
    const overview = computeAccountStats(account);
    expect(overview.totalPulls).toBe(2);
    expect(overview.currencySpent).toBe(320);
    expect(overview.orderedPoolIds).toEqual(["1", "5"]);
    expect(overview.pools["5"]?.hardPity5).toBe(50);
  });
});

describe("Banner/rerun phase segmentation, pity summary & UID masking", () => {
  it("tracks debut vs rerun numbers accurately across v1.0–v4.0", () => {
    expect(WUWA_BANNER_PHASES.length).toBeGreaterThanOrEqual(51);
    const v1p1 = matchBannerPhase("1", "2024-05-25 12:00:00");
    expect(v1p1?.id).toBe("1.0-p1");
    expect(v1p1?.featured[0]?.runNumber).toBe(1);

    const v38p1 = matchBannerPhase("1", "2026-11-15 12:00:00");
    expect(v38p1?.id).toBe("3.8-p1");
    expect(v38p1?.featured.find((u) => u.key === "lily")?.runNumber).toBe(1);
    expect(v38p1?.featured.find((u) => u.key === "qiuyuan")?.runNumber).toBe(3);

    const collab = matchBannerPhase("10", "2026-06-15 10:00:00");
    expect(collab?.kind).toBe("collab");
    expect(collab?.featured.map((u) => u.key)).toEqual(["lucy", "rebecca"]);

    const reverb = matchBannerPhase("12", "2026-11-20 10:00:00");
    expect(reverb?.kind).toBe("reverb");
    expect(reverb?.id).toBe("3.8-reverb");

    const v40p1 = matchBannerPhase("1", "2026-12-25 12:00:00");
    expect(v40p1?.id).toBe("4.0-p1");
    expect(v40p1?.featured.find((u) => u.key === "anna")?.runNumber).toBe(1);
    expect(v40p1?.featured.find((u) => u.key === "aemeath")?.runNumber).toBe(3);
    expect(v40p1?.featured.find((u) => u.key === "mornye")?.runNumber).toBe(4);

    const v40p2 = matchBannerPhase("1", "2027-01-20 12:00:00");
    expect(v40p2?.id).toBe("4.0-p2");
    expect(v40p2?.featured.find((u) => u.key === "lucielle")?.runNumber).toBe(1);
    expect(v40p2?.featured.find((u) => u.key === "qingxiao")?.runNumber).toBe(2);
    expect(v40p2?.featured.find((u) => u.key === "denia")?.runNumber).toBe(3);

    const v40Collab = matchBannerPhase("10", "2026-12-25 10:00:00");
    expect(v40Collab?.id).toBe("4.0-collab");
    expect(v40Collab?.featured.find((u) => u.key === "lucy")?.runNumber).toBe(2);
    expect(v40Collab?.featured.find((u) => u.key === "rebecca")?.runNumber).toBe(2);
  });

  it("segments pulls by banner phase while preserving cross-phase pity and falling back to month for future versions", () => {
    const newestFirst: GachaRecord[] = [
      // Future unscheduled patch -> monthly fallback
      makeRec("2027-02-10 10:00:00", 9999, 5, "FutureHero", "1"),
      // v3.8 P1 (hits 5★ on 3rd pull carried from v3.7 P2!)
      makeRec("2026-11-15 12:00:00", 1299, 5, "莉莉", "1"),
      makeRec("2026-11-15 11:59:00", 21010013, 3, "远行者长刃", "1"),
      // v3.7 P2 (1 pull building pity)
      makeRec("2026-10-25 10:00:00", 21010013, 3, "远行者长刃", "1"),
    ];
    const stats = computePoolStats(newestFirst, getPoolConfig("1"));
    const segments = computePoolSegments(stats, "phase");

    expect(segments).toHaveLength(3);
    expect(segments[0]?.kind).toBe("monthly");
    expect(segments[0]?.segmentId).toBe("2027-02");
    expect(segments[1]?.segmentId).toBe("3.8-p1");
    expect(segments[1]?.totalPulls).toBe(2);
    expect(segments[1]?.fiveStarHits[0]?.pullsUsed).toBe(3); // carried from 3.7-p2
    expect(segments[2]?.segmentId).toBe("3.7-p2");
    expect(segments[2]?.totalPulls).toBe(1);
    expect(segments[2]?.fiveStarCount).toBe(0);
  });

  it("computes 5-pull/10-pull buckets, pity summary stats, and masked UID", () => {
    const hits = [
      {
        name: "A",
        resourceId: 1,
        resourceType: "角色",
        time: "2026-05-01 10:00:00",
        pullsUsed: 12,
        outcome: "won" as const,
        poolId: "1",
      },
      {
        name: "B",
        resourceId: 2,
        resourceType: "角色",
        time: "2026-05-02 10:00:00",
        pullsUsed: 68,
        outcome: "lost" as const,
        poolId: "1",
      },
      {
        name: "C",
        resourceId: 3,
        resourceType: "角色",
        time: "2026-05-03 10:00:00",
        pullsUsed: 74,
        outcome: "guaranteed" as const,
        poolId: "1",
      },
    ];

    expect(buildPityBuckets(80, hits, 5)).toHaveLength(16);
    const summary = computePitySummary(hits);
    expect(summary).toEqual({
      count: 3,
      min: 12,
      median: 68,
      max: 74,
      avg: (12 + 68 + 74) / 3,
    });
    expect(maskUid("106485288")).toBe("106***288");
    expect(maskUid("12345")).toBe("1***5");
    expect(maskUid("1234")).toBe("****");
    expect(formatUidForDisplay("106485288", false)).toBe("106485288");
    expect(formatUidForDisplay("106485288", true)).toBe("106***288");
  });

  it("supports runtime hot-updating of future v4.5 banners, 5-locale resonator names, extra pools, and standard 5★ IDs", () => {
    try {
      // Bundled Nanoka-enriched metadata already provides JA & KO resonator names
      const jiyanUnit = matchBannerPhase("1", "2024-05-25 12:00:00")?.featured[0];
      expect(jiyanUnit).toBeDefined();
      if (jiyanUnit) {
        expect(formatFeaturedUnitName(jiyanUnit, "ja-JP")).toBe("忌炎");
        expect(formatFeaturedUnitName(jiyanUnit, "ko-KR")).toBe("기염");
      }

      applyConveneMetadata({
        resonators: {
          future_star: {
            zh: "星海共鸣者",
            zhTw: "星海共鳴者",
            en: "Starlight Resonator",
            ja: "星海の共鳴者",
            ko: "별바다 공명자",
            resourceId: 1998,
          },
        },
        phases: [
          {
            id: "4.5-p1",
            version: "4.5",
            phase: 1,
            kind: "phase",
            poolIds: ["1", "2", "14"],
            startDate: "2028-01-01",
            endDate: "2028-01-21",
            featuredKeys: ["future_star"],
          },
        ],
      });
      applyPoolMetadata(
        [1104, 1203, 1301, 1405, 1503, 1999],
        [
          {
            id: "14",
            numericId: 14,
            names: {
              "zh-CN": "周年限定唤取",
              "zh-TW": "週年限定喚取",
              "en-US": "Anniversary Convene",
              "ja-JP": "周年集音",
              "ko-KR": "주년 튜닝",
            },
            shortNames: {
              "zh-CN": "周年限定",
              "zh-TW": "週年限定",
              "en-US": "Anniversary",
              "ja-JP": "周年",
              "ko-KR": "주년",
            },
            hardPity5: 80,
            softPity5Start: 66,
            hardPity4: 10,
            hasFiftyFifty: true,
            category: "featured",
          },
        ],
      );

      const matched = matchBannerPhase("14", "2028-01-10 12:00:00");
      expect(matched?.id).toBe("4.5-p1");
      const futureUnit = matched?.featured[0];
      expect(futureUnit).toBeDefined();
      if (futureUnit) {
        expect(formatFeaturedUnitName(futureUnit, "ja-JP")).toBe("星海の共鳴者");
        expect(formatFeaturedUnitName(futureUnit, "ko-KR")).toBe("별바다 공명자");
      }
      expect(getPoolConfig("14").names["en-US"]).toBe("Anniversary Convene");

      // New hot-updated standard 5★ ID (1999) is recognized as a 50/50 loss
      const stats = computePoolStats(
        [makeRec("2028-01-10 12:00:00", 1999, 5, "NewStandard", "14")],
        getPoolConfig("14"),
      );
      expect(stats.fiftyFiftyLosses).toBe(1);
      expect(stats.isNextGuaranteed).toBe(true);
    } finally {
      resetConveneMetadata();
      resetPoolMetadata();
    }
  });
});
