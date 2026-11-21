import type { LocaleCode, LocalizedText } from "@/types/gacha";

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
 * Item names themselves always stay faithful to what Kuro's official API returned.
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
