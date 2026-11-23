import type { PoolConfig } from "@/types/gacha";

export const CURRENCY_PER_PULL = 160;

/**
 * Standard 5-star Resonator resourceIds (language-agnostic 50/50 check):
 * 1104 Lingyang, 1203 Encore, 1301 Calcharo, 1405 Jianxin, 1503 Verina.
 */
export const WUWA_STANDARD_FIVE_STAR_CHAR_IDS = [1104, 1203, 1301, 1405, 1503] as const;

export const WUWA_POOL_ORDER = [
  "1",
  "2",
  "12",
  "13",
  "10",
  "11",
  "8",
  "9",
  "3",
  "4",
  "6",
  "5",
  "7",
] as const;

export const WUWA_POOLS: readonly PoolConfig[] = [
  {
    id: "1",
    numericId: 1,
    names: {
      "zh-CN": "角色活动唤取",
      "zh-TW": "角色活動喚取",
      "en-US": "Featured Resonator Convene",
      "ja-JP": "キャラクターイベント集音",
      "ko-KR": "캐릭터 이벤트 튜닝",
    },
    shortNames: {
      "zh-CN": "角色活动",
      "zh-TW": "角色活動",
      "en-US": "Featured Resonator",
      "ja-JP": "限定キャラ",
      "ko-KR": "한정 캐릭터",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: "featured",
  },
  {
    id: "2",
    numericId: 2,
    names: {
      "zh-CN": "武器活动唤取",
      "zh-TW": "武器活動喚取",
      "en-US": "Featured Weapon Convene",
      "ja-JP": "武器イベント集音",
      "ko-KR": "무기 이벤트 튜닝",
    },
    shortNames: {
      "zh-CN": "武器活动",
      "zh-TW": "武器活動",
      "en-US": "Featured Weapon",
      "ja-JP": "限定武器",
      "ko-KR": "한정 무기",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: "featured",
  },
  {
    id: "3",
    numericId: 3,
    names: {
      "zh-CN": "角色常驻唤取",
      "zh-TW": "角色常駐喚取",
      "en-US": "Standard Resonator Convene",
      "ja-JP": "キャラクター通常集音",
      "ko-KR": "캐릭터 레귤러 튜닝",
    },
    shortNames: {
      "zh-CN": "角色常驻",
      "zh-TW": "角色常駐",
      "en-US": "Standard Resonator",
      "ja-JP": "恒常キャラ",
      "ko-KR": "상시 캐릭터",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: "standard",
  },
  {
    id: "4",
    numericId: 4,
    names: {
      "zh-CN": "武器常驻唤取",
      "zh-TW": "武器常駐喚取",
      "en-US": "Standard Weapon Convene",
      "ja-JP": "武器通常集音",
      "ko-KR": "무기 레귤러 튜닝",
    },
    shortNames: {
      "zh-CN": "武器常驻",
      "zh-TW": "武器常駐",
      "en-US": "Standard Weapon",
      "ja-JP": "恒常武器",
      "ko-KR": "상시 무기",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: "standard",
  },
  {
    id: "5",
    numericId: 5,
    names: {
      "zh-CN": "新手唤取",
      "zh-TW": "新手喚取",
      "en-US": "Beginner Convene",
      "ja-JP": "初心者集音",
      "ko-KR": "초보자 튜닝",
    },
    shortNames: {
      "zh-CN": "新手唤取",
      "zh-TW": "新手喚取",
      "en-US": "Beginner",
      "ja-JP": "初心者",
      "ko-KR": "초보자",
    },
    hardPity5: 50,
    softPity5Start: 40,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: "beginner",
  },
  {
    id: "6",
    numericId: 6,
    names: {
      "zh-CN": "新手自选唤取",
      "zh-TW": "新手自選喚取",
      "en-US": "Beginner's Choice Convene",
      "ja-JP": "初心者応援セレクト集音",
      "ko-KR": "초보자 선택 튜닝",
    },
    shortNames: {
      "zh-CN": "新手自选",
      "zh-TW": "新手自選",
      "en-US": "Beginner's Choice",
      "ja-JP": "初心者セレクト",
      "ko-KR": "초보자 선택",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: "beginner",
  },
  {
    id: "7",
    numericId: 7,
    names: {
      "zh-CN": "感恩定向唤取",
      "zh-TW": "感恩定向喚取",
      "en-US": "Giveback Custom Convene",
      "ja-JP": "感謝記念セレクト集音",
      "ko-KR": "감사 지정 튜닝",
    },
    shortNames: {
      "zh-CN": "感恩定向",
      "zh-TW": "感恩定向",
      "en-US": "Giveback Custom",
      "ja-JP": "感謝セレクト",
      "ko-KR": "감사 지정",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: "beginner",
  },
  {
    id: "8",
    numericId: 8,
    names: {
      "zh-CN": "角色新旅唤取",
      "zh-TW": "角色新旅喚取",
      "en-US": "New Voyage Resonator Convene",
      "ja-JP": "旅立ちキャラクター集音",
      "ko-KR": "새로운 여정 캐릭터 튜닝",
    },
    shortNames: {
      "zh-CN": "角色新旅",
      "zh-TW": "角色新旅",
      "en-US": "New Voyage Resonator",
      "ja-JP": "旅立ちキャラ",
      "ko-KR": "새 여정 캐릭터",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: "new_voyage",
  },
  {
    id: "9",
    numericId: 9,
    names: {
      "zh-CN": "武器新旅唤取",
      "zh-TW": "武器新旅喚取",
      "en-US": "New Voyage Weapon Convene",
      "ja-JP": "旅立ち武器集音",
      "ko-KR": "새로운 여정 무기 튜닝",
    },
    shortNames: {
      "zh-CN": "武器新旅",
      "zh-TW": "武器新旅",
      "en-US": "New Voyage Weapon",
      "ja-JP": "旅立ち武器",
      "ko-KR": "새 여정 무기",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: "new_voyage",
  },
  {
    id: "10",
    numericId: 10,
    names: {
      "zh-CN": "角色联动唤取",
      "zh-TW": "角色聯動喚取",
      "en-US": "Collab Resonator Convene",
      "ja-JP": "コラボキャラクター集音",
      "ko-KR": "콜라보 캐릭터 튜닝",
    },
    shortNames: {
      "zh-CN": "角色联动",
      "zh-TW": "角色聯動",
      "en-US": "Collab Resonator",
      "ja-JP": "コラボキャラ",
      "ko-KR": "콜라보 캐릭터",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: "collab",
  },
  {
    id: "11",
    numericId: 11,
    names: {
      "zh-CN": "武器联动唤取",
      "zh-TW": "武器聯動喚取",
      "en-US": "Collab Weapon Convene",
      "ja-JP": "コラボ武器集音",
      "ko-KR": "콜라보 무기 튜닝",
    },
    shortNames: {
      "zh-CN": "武器联动",
      "zh-TW": "武器聯動",
      "en-US": "Collab Weapon",
      "ja-JP": "コラボ武器",
      "ko-KR": "콜라보 무기",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: "collab",
  },
  {
    id: "12",
    numericId: 12,
    names: {
      "zh-CN": "角色忆旅唤取",
      "zh-TW": "角色憶旅喚取",
      "en-US": "Reverb Resonator Convene",
      "ja-JP": "追憶キャラクター集音",
      "ko-KR": "여정이 남긴 캐릭터 튜닝",
    },
    shortNames: {
      "zh-CN": "角色忆旅",
      "zh-TW": "角色憶旅",
      "en-US": "Reverb Resonator",
      "ja-JP": "追憶キャラ",
      "ko-KR": "추억 캐릭터",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: "reverb",
  },
  {
    id: "13",
    numericId: 13,
    names: {
      "zh-CN": "武器忆旅唤取",
      "zh-TW": "武器憶旅喚取",
      "en-US": "Reverb Weapon Convene",
      "ja-JP": "追憶武器集音",
      "ko-KR": "여정이 남긴 무기 튜닝",
    },
    shortNames: {
      "zh-CN": "武器忆旅",
      "zh-TW": "武器憶旅",
      "en-US": "Reverb Weapon",
      "ja-JP": "追憶武器",
      "ko-KR": "추억 무기",
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: "reverb",
  },
];

const BASE_POOL_MAP = new Map<string, PoolConfig>(WUWA_POOLS.map((p) => [p.id, p]));
let activePoolMap = new Map<string, PoolConfig>(BASE_POOL_MAP);
let activePoolOrder: string[] = [...WUWA_POOL_ORDER];
let activeStandardFiveStarIds: readonly number[] = WUWA_STANDARD_FIVE_STAR_CHAR_IDS;

export function applyPoolMetadata(
  standardIds?: readonly number[],
  extraPools?: readonly PoolConfig[],
): void {
  if (Array.isArray(standardIds) && standardIds.length >= 5) {
    activeStandardFiveStarIds = [...standardIds];
  }
  const nextMap = new Map<string, PoolConfig>(BASE_POOL_MAP);
  const nextOrder: string[] = [...WUWA_POOL_ORDER];
  if (Array.isArray(extraPools)) {
    for (const pool of extraPools) {
      if (!pool?.id) continue;
      nextMap.set(pool.id, pool);
      if (!nextOrder.includes(pool.id)) {
        nextOrder.push(pool.id);
      }
    }
  }
  activePoolMap = nextMap;
  activePoolOrder = nextOrder;
}

export function resetPoolMetadata(): void {
  activePoolMap = new Map<string, PoolConfig>(BASE_POOL_MAP);
  activePoolOrder = [...WUWA_POOL_ORDER];
  activeStandardFiveStarIds = WUWA_STANDARD_FIVE_STAR_CHAR_IDS;
}

export function getStandardFiveStarCharIds(): readonly number[] {
  return activeStandardFiveStarIds;
}

export function getPoolOrder(): readonly string[] {
  return activePoolOrder;
}

export function getPoolConfig(poolId: string): PoolConfig {
  const known = activePoolMap.get(poolId);
  if (known) return known;
  return {
    id: poolId,
    numericId: Number.parseInt(poolId, 10) || 0,
    names: {
      "zh-CN": `未知卡池 #${poolId}`,
      "zh-TW": `未知卡池 #${poolId}`,
      "en-US": `Unknown Pool #${poolId}`,
      "ja-JP": `不明な集音 #${poolId}`,
      "ko-KR": `알 수 없는 튜닝 #${poolId}`,
    },
    shortNames: {
      "zh-CN": `卡池 ${poolId}`,
      "zh-TW": `卡池 ${poolId}`,
      "en-US": `Pool ${poolId}`,
      "ja-JP": `集音 ${poolId}`,
      "ko-KR": `튜닝 ${poolId}`,
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: "standard",
  };
}
