import { describe, expect, it } from "vitest";
import { localizeItemName, localizeResourceType } from "@/data/items";
import { getPoolConfig, WUWA_POOLS } from "@/data/pools";
import { formatMessage, LOCALE_OPTIONS, TRANSLATIONS } from "@/i18n";
import { computeAccountStats, computePoolStats } from "@/lib/stats";
import type { AccountData, GachaRecord, LocaleCode } from "@/types/gacha";

const ALL_LOCALES: LocaleCode[] = ["zh-CN", "zh-TW", "en-US", "ja-JP", "ko-KR"];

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
  it("provides complete translations for all 5 supported locales", () => {
    expect(LOCALE_OPTIONS.map((o) => o.code)).toEqual(ALL_LOCALES);
    for (const locale of ALL_LOCALES) {
      const bundle = TRANSLATIONS[locale];
      expect(bundle.app.title.length).toBeGreaterThan(0);
      expect(bundle.fetchModal.title.length).toBeGreaterThan(0);
      expect(bundle.empty.title.length).toBeGreaterThan(0);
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

  it("localizes resource types and known standard 5-star Resonator names", () => {
    expect(localizeResourceType(1503, "角色", "ja-JP")).toBe("共鳴者");
    expect(localizeResourceType(1503, "Resonators", "ko-KR")).toBe("공명자");
    expect(localizeResourceType(21010013, "武器", "en-US")).toBe("Weapon");
    expect(localizeItemName(1503, "维里奈", "ja-JP")).toBe("ヴェリーナ");
    expect(localizeItemName(1503, "维里奈", "ko-KR")).toBe("벨리나");
    expect(localizeItemName(1503, "维里奈", "en-US")).toBe("Verina");
    expect(localizeItemName(99999, "FutureChar", "ko-KR")).toBe("FutureChar");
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
