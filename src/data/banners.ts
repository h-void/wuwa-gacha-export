import bundledMetadataJson from "../../metadata/convene-metadata.json";
import type {
  ConveneMetadata,
  FeaturedPhaseUnit,
  LocaleCode,
  RawBannerPhase,
  ResonatorRef,
} from "@/types/gacha";

export interface BannerPhaseDefinition {
  id: string;
  version: string;
  phase: number;
  kind: "phase" | "collab" | "reverb";
  poolIds: readonly string[];
  startDate: string;
  endDate: string;
  featured: FeaturedPhaseUnit[];
}

function normalizeKind(raw: string): "phase" | "collab" | "reverb" {
  if (raw === "collab" || raw === "reverb") return raw;
  return "phase";
}

const BUNDLED_RESONATORS: Record<string, ResonatorRef> = bundledMetadataJson.resonators;
const BUNDLED_PHASES: readonly RawBannerPhase[] = bundledMetadataJson.phases.map((p) => ({
  id: p.id,
  version: p.version,
  phase: p.phase,
  kind: normalizeKind(p.kind),
  poolIds: p.poolIds,
  startDate: p.startDate,
  endDate: p.endDate,
  featuredKeys: p.featuredKeys,
}));

function buildBannerPhases(
  rawPhases: readonly RawBannerPhase[],
  resonators: Record<string, ResonatorRef>,
): BannerPhaseDefinition[] {
  const runCounts = new Map<string, number>();
  return rawPhases.map((raw) => {
    const featured: FeaturedPhaseUnit[] = raw.featuredKeys.map((key) => {
      const nextRun = (runCounts.get(key) ?? 0) + 1;
      runCounts.set(key, nextRun);
      const ref = resonators[key] ?? { zh: key, en: key };
      return {
        key,
        zhName: ref.zh,
        zhTwName: ref.zhTw,
        enName: ref.en,
        jaName: ref.ja,
        koName: ref.ko,
        resourceId: ref.resourceId,
        runNumber: nextRun,
      };
    });
    return {
      id: raw.id,
      version: raw.version,
      phase: raw.phase,
      kind: normalizeKind(raw.kind),
      poolIds: raw.poolIds,
      startDate: raw.startDate,
      endDate: raw.endDate,
      featured,
    };
  });
}

/**
 * Bundled baseline Wuthering Waves convene banner schedule (loaded from `metadata/convene-metadata.json`).
 * At runtime in Tauri, `applyConveneMetadata()` can hot-swap in newer schedules fetched from GitHub
 * without requiring a new client release. Pulls outside any known phase automatically fall back to
 * clean monthly segmentation so future game patches never break.
 */
export const WUWA_BANNER_PHASES: readonly BannerPhaseDefinition[] = buildBannerPhases(
  BUNDLED_PHASES,
  BUNDLED_RESONATORS,
);

let activeBannerPhases: readonly BannerPhaseDefinition[] = WUWA_BANNER_PHASES;

export function getActiveBannerPhases(): readonly BannerPhaseDefinition[] {
  return activeBannerPhases;
}

export function applyConveneMetadata(
  meta: Pick<ConveneMetadata, "phases" | "resonators">,
): readonly BannerPhaseDefinition[] {
  if (!Array.isArray(meta.phases) || meta.phases.length === 0) {
    return activeBannerPhases;
  }
  activeBannerPhases = buildBannerPhases(meta.phases, meta.resonators ?? {});
  return activeBannerPhases;
}

export function resetConveneMetadata(): void {
  activeBannerPhases = WUWA_BANNER_PHASES;
}

export function hasScheduledPhasesForPool(poolId: string): boolean {
  return activeBannerPhases.some((phase) => phase.poolIds.includes(poolId));
}

export function matchBannerPhase(poolId: string, timeStr: string): BannerPhaseDefinition | null {
  const datePart = timeStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return null;
  }

  for (let i = activeBannerPhases.length - 1; i >= 0; i--) {
    const candidate = activeBannerPhases[i];
    if (!candidate || !candidate.poolIds.includes(poolId)) continue;
    if (datePart >= candidate.startDate && datePart <= candidate.endDate) {
      return candidate;
    }
  }
  return null;
}

export function formatFeaturedUnitName(unit: FeaturedPhaseUnit, locale: LocaleCode): string {
  if (locale === "zh-CN") return unit.zhName;
  if (locale === "zh-TW") return unit.zhTwName ?? unit.zhName;
  if (locale === "ja-JP") return unit.jaName ?? unit.enName;
  if (locale === "ko-KR") return unit.koName ?? unit.enName;
  return unit.enName;
}
