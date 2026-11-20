import type { LocaleCode, LocalizedText } from "@/types/gacha";

const KNOWN_ITEM_NAMES: Record<number, LocalizedText> = {
  1104: {
    "zh-CN": "凌阳",
    "zh-TW": "凌陽",
    "en-US": "Lingyang",
    "ja-JP": "凌陽",
    "ko-KR": "능양",
  },
  1203: {
    "zh-CN": "安可",
    "zh-TW": "安可",
    "en-US": "Encore",
    "ja-JP": "アンコ",
    "ko-KR": "앙코",
  },
  1301: {
    "zh-CN": "卡卡罗",
    "zh-TW": "卡卡羅",
    "en-US": "Calcharo",
    "ja-JP": "カカロ",
    "ko-KR": "카카루",
  },
  1405: {
    "zh-CN": "鉴心",
    "zh-TW": "鑑心",
    "en-US": "Jianxin",
    "ja-JP": "鑑心",
    "ko-KR": "감심",
  },
  1503: {
    "zh-CN": "维里奈",
    "zh-TW": "維里奈",
    "en-US": "Verina",
    "ja-JP": "ヴェリーナ",
    "ko-KR": "벨리나",
  },
};

const RESONATOR_TYPE_LABELS: LocalizedText = {
  "zh-CN": "角色",
  "zh-TW": "角色",
  "en-US": "Resonator",
  "ja-JP": "共鳴者",
  "ko-KR": "공명자",
};

const WEAPON_TYPE_LABELS: LocalizedText = {
  "zh-CN": "武器",
  "zh-TW": "武器",
  "en-US": "Weapon",
  "ja-JP": "武器",
  "ko-KR": "무기",
};

/**
 * Localizes Resonator / Weapon `resourceType` values into the active UI locale.
 */
export function localizeResourceType(
  resourceId: number,
  rawType: string,
  locale: LocaleCode,
): string {
  const lower = rawType.trim().toLowerCase();
  const isResonator =
    lower.includes("角色") ||
    lower.includes("共鸣者") ||
    lower.includes("共鳴者") ||
    lower.includes("resonator") ||
    lower.includes("character") ||
    lower.includes("공명자") ||
    lower.includes("캐릭터") ||
    (lower.length === 0 && resourceId > 0 && resourceId < 100_000);

  if (isResonator) return RESONATOR_TYPE_LABELS[locale];

  const isWeapon =
    lower.includes("武器") ||
    lower.includes("weapon") ||
    lower.includes("무기") ||
    (lower.length === 0 && resourceId >= 100_000);

  if (isWeapon) return WEAPON_TYPE_LABELS[locale];

  return rawType;
}

/**
 * Localizes verified standard 5-star Resonator names by `resourceId`,
 * falling back to the raw API-provided name for all other items.
 */
export function localizeItemName(resourceId: number, rawName: string, locale: LocaleCode): string {
  const entry = KNOWN_ITEM_NAMES[resourceId];
  return entry ? entry[locale] : rawName;
}
