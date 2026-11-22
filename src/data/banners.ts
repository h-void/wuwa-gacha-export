import type { FeaturedPhaseUnit, LocaleCode } from "@/types/gacha";

interface ResonatorRef {
  zh: string;
  zhTw?: string;
  en: string;
}

const RESONATOR_REFS: Record<string, ResonatorRef> = {
  jiyan: { zh: "忌炎", en: "Jiyan" },
  yinlin: { zh: "吟霖", en: "Yinlin" },
  jinhsi: { zh: "今汐", en: "Jinhsi" },
  changli: { zh: "长离", zhTw: "長離", en: "Changli" },
  zhezhi: { zh: "折枝", en: "Zhezhi" },
  xiangli_yao: { zh: "相里要", zhTw: "相里要", en: "Xiangli Yao" },
  shorekeeper: { zh: "守岸人", en: "Shorekeeper" },
  camellya: { zh: "椿", en: "Camellya" },
  carlotta: { zh: "珂莱塔", zhTw: "珂萊塔", en: "Carlotta" },
  roccia: { zh: "洛可可", en: "Roccia" },
  phoebe: { zh: "菲比", en: "Phoebe" },
  brant: { zh: "布兰特", zhTw: "布蘭特", en: "Brant" },
  cantarella: { zh: "坎特蕾拉", en: "Cantarella" },
  zani: { zh: "赞妮", zhTw: "贊妮", en: "Zani" },
  ciaccona: { zh: "夏空", en: "Ciaccona" },
  cartethyia: { zh: "卡提希娅", zhTw: "卡提希婭", en: "Cartethyia" },
  lupa: { zh: "露帕", en: "Lupa" },
  phrolova: { zh: "弗洛洛", en: "Phrolova" },
  augusta: { zh: "奥古斯塔", zhTw: "奧古斯塔", en: "Augusta" },
  iuno: { zh: "尤诺", zhTw: "尤諾", en: "Iuno" },
  galbrena: { zh: "嘉贝莉娜", zhTw: "嘉貝莉娜", en: "Galbrena" },
  qiuyuan: { zh: "仇远", zhTw: "仇遠", en: "Qiuyuan" },
  chisa: { zh: "千咲", en: "Chisa" },
  lynae: { zh: "琳奈", en: "Lynae" },
  mornye: { zh: "莫宁", zhTw: "莫寧", en: "Mornye" },
  aemeath: { zh: "爱弥斯", zhTw: "愛彌斯", en: "Aemeath" },
  luuk_herssen: { zh: "陆·赫斯", zhTw: "陸·赫斯", en: "Luuk Herssen" },
  sigrika: { zh: "西格莉卡", en: "Sigrika" },
  hiyuki: { zh: "绯雪", zhTw: "緋雪", en: "Hiyuki" },
  denia: { zh: "达妮娅", zhTw: "達妮婭", en: "Denia" },
  lucilla: { zh: "洛瑟菈", en: "Lucilla" },
  lucy: { zh: "露西", en: "Lucy" },
  rebecca: { zh: "丽贝卡", zhTw: "麗貝卡", en: "Rebecca" },
  yangyang_xuanling: { zh: "秧秧·玄翎", en: "Yangyang: Xuanling" },
  suisui: { zh: "穗穗", en: "Suisui" },
  qingxiao: { zh: "清宵", en: "Qingxiao" },
  jingran: { zh: "景燃", en: "Jingran" },
  hsin: { zh: "心", en: "Hsin" },
  suoming: { zh: "锁暝", zhTw: "鎖暝", en: "Suoming" },
  lily: { zh: "莉莉", en: "Lily" },
};

interface RawBannerPhase {
  id: string;
  version: string;
  phase: number;
  kind: "phase" | "collab" | "reverb";
  poolIds: readonly string[];
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  featuredKeys: readonly string[];
}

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

/**
 * Chronological Wuthering Waves convene banner schedule (v1.0 – v3.8).
 * Run numbers (debut vs 1st/2nd/3rd rerun) are computed automatically in chronological order.
 * Pulls outside this schedule (e.g. future 4.x patches or permanent banners) automatically
 * fall back to clean monthly segmentation so future game updates never break.
 */
const RAW_WUWA_PHASES: readonly RawBannerPhase[] = [
  // 1.x
  {
    id: "1.0-p1",
    version: "1.0",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-05-22",
    endDate: "2024-06-05",
    featuredKeys: ["jiyan"],
  },
  {
    id: "1.0-p2",
    version: "1.0",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-06-06",
    endDate: "2024-06-27",
    featuredKeys: ["yinlin"],
  },
  {
    id: "1.1-p1",
    version: "1.1",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-06-28",
    endDate: "2024-07-21",
    featuredKeys: ["jinhsi"],
  },
  {
    id: "1.1-p2",
    version: "1.1",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-07-22",
    endDate: "2024-08-14",
    featuredKeys: ["changli"],
  },
  {
    id: "1.2-p1",
    version: "1.2",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-08-15",
    endDate: "2024-09-06",
    featuredKeys: ["zhezhi"],
  },
  {
    id: "1.2-p2",
    version: "1.2",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-09-07",
    endDate: "2024-09-28",
    featuredKeys: ["xiangli_yao"],
  },
  {
    id: "1.3-p1",
    version: "1.3",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-09-29",
    endDate: "2024-10-23",
    featuredKeys: ["shorekeeper"],
  },
  {
    id: "1.3-p2",
    version: "1.3",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-10-24",
    endDate: "2024-11-13",
    featuredKeys: ["jiyan"],
  },
  {
    id: "1.4-p1",
    version: "1.4",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-11-14",
    endDate: "2024-12-11",
    featuredKeys: ["camellya"],
  },
  {
    id: "1.4-p2",
    version: "1.4",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2024-12-12",
    endDate: "2025-01-01",
    featuredKeys: ["yinlin", "xiangli_yao"],
  },

  // 2.x
  {
    id: "2.0-p1",
    version: "2.0",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-01-02",
    endDate: "2025-01-22",
    featuredKeys: ["carlotta", "zhezhi"],
  },
  {
    id: "2.0-p2",
    version: "2.0",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-01-23",
    endDate: "2025-02-12",
    featuredKeys: ["roccia", "jinhsi"],
  },
  {
    id: "2.1-p1",
    version: "2.1",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-02-13",
    endDate: "2025-03-05",
    featuredKeys: ["phoebe"],
  },
  {
    id: "2.1-p2",
    version: "2.1",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-03-06",
    endDate: "2025-03-26",
    featuredKeys: ["brant", "changli"],
  },
  {
    id: "2.2-p1",
    version: "2.2",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-03-27",
    endDate: "2025-04-16",
    featuredKeys: ["cantarella", "camellya"],
  },
  {
    id: "2.2-p2",
    version: "2.2",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-04-17",
    endDate: "2025-04-28",
    featuredKeys: ["shorekeeper"],
  },
  {
    id: "2.3-p1",
    version: "2.3",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-04-29",
    endDate: "2025-05-21",
    featuredKeys: ["zani", "jiyan", "yinlin", "zhezhi", "xiangli_yao", "phoebe"],
  },
  {
    id: "2.3-p2",
    version: "2.3",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-05-22",
    endDate: "2025-06-11",
    featuredKeys: ["ciaccona", "jinhsi", "changli", "carlotta", "roccia", "brant"],
  },
  {
    id: "2.4-p1",
    version: "2.4",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-06-12",
    endDate: "2025-07-02",
    featuredKeys: ["cartethyia"],
  },
  {
    id: "2.4-p2",
    version: "2.4",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-07-03",
    endDate: "2025-07-23",
    featuredKeys: ["lupa"],
  },
  {
    id: "2.5-p1",
    version: "2.5",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-07-24",
    endDate: "2025-08-13",
    featuredKeys: ["phrolova", "roccia"],
  },
  {
    id: "2.5-p2",
    version: "2.5",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-08-14",
    endDate: "2025-08-27",
    featuredKeys: ["cantarella", "brant"],
  },
  {
    id: "2.6-p1",
    version: "2.6",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-08-28",
    endDate: "2025-09-16",
    featuredKeys: ["augusta", "carlotta", "shorekeeper"],
  },
  {
    id: "2.6-p2",
    version: "2.6",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-09-17",
    endDate: "2025-10-08",
    featuredKeys: ["iuno", "ciaccona"],
  },
  {
    id: "2.7-p1",
    version: "2.7",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-10-09",
    endDate: "2025-10-29",
    featuredKeys: ["galbrena", "lupa"],
  },
  {
    id: "2.7-p2",
    version: "2.7",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-10-30",
    endDate: "2025-11-19",
    featuredKeys: ["qiuyuan", "zani"],
  },
  {
    id: "2.8-p1",
    version: "2.8",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-11-20",
    endDate: "2025-12-10",
    featuredKeys: ["chisa", "phoebe"],
  },
  {
    id: "2.8-p2",
    version: "2.8",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-12-11",
    endDate: "2025-12-24",
    featuredKeys: ["phrolova", "cantarella"],
  },

  // 3.x
  {
    id: "3.0-p1",
    version: "3.0",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2025-12-25",
    endDate: "2026-01-14",
    featuredKeys: ["lynae", "cartethyia", "ciaccona"],
  },
  {
    id: "3.0-p2",
    version: "3.0",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-01-15",
    endDate: "2026-02-04",
    featuredKeys: ["mornye", "augusta", "iuno"],
  },
  {
    id: "3.1-p1",
    version: "3.1",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-02-05",
    endDate: "2026-02-25",
    featuredKeys: ["aemeath", "chisa", "lupa"],
  },
  {
    id: "3.1-p2",
    version: "3.1",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-02-26",
    endDate: "2026-03-18",
    featuredKeys: ["luuk_herssen", "galbrena"],
  },
  {
    id: "3.2-p1",
    version: "3.2",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-03-19",
    endDate: "2026-04-08",
    featuredKeys: ["sigrika", "qiuyuan"],
  },
  {
    id: "3.2-p2",
    version: "3.2",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-04-09",
    endDate: "2026-04-29",
    featuredKeys: ["lynae", "phoebe", "zani"],
  },
  {
    id: "3.3-p1",
    version: "3.3",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-04-30",
    endDate: "2026-05-20",
    featuredKeys: ["hiyuki", "mornye", "iuno"],
  },
  {
    id: "3.3-p2",
    version: "3.3",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-05-21",
    endDate: "2026-06-12",
    featuredKeys: ["denia", "chisa", "phrolova"],
  },
  {
    id: "3.4-collab",
    version: "3.4",
    phase: 1,
    kind: "collab",
    poolIds: ["10", "11"],
    startDate: "2026-06-08",
    endDate: "2026-07-09",
    featuredKeys: ["lucy", "rebecca"],
  },
  {
    id: "3.4-p1",
    version: "3.4",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-06-13",
    endDate: "2026-07-09",
    featuredKeys: ["lucilla", "cartethyia"],
  },
  {
    id: "3.5-reverb",
    version: "3.5",
    phase: 1,
    kind: "reverb",
    poolIds: ["12", "13"],
    startDate: "2026-07-10",
    endDate: "2026-08-19",
    featuredKeys: ["jiyan", "yinlin", "jinhsi", "changli", "zhezhi", "xiangli_yao"],
  },
  {
    id: "3.5-p1",
    version: "3.5",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-07-10",
    endDate: "2026-07-29",
    featuredKeys: ["yangyang_xuanling", "luuk_herssen", "lynae"],
  },
  {
    id: "3.5-p2",
    version: "3.5",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-07-30",
    endDate: "2026-08-19",
    featuredKeys: ["suisui", "aemeath"],
  },
  {
    id: "3.6-p1",
    version: "3.6",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-08-20",
    endDate: "2026-09-09",
    featuredKeys: ["qingxiao", "denia"],
  },
  {
    id: "3.6-p2",
    version: "3.6",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-09-10",
    endDate: "2026-09-29",
    featuredKeys: ["jingran", "hiyuki", "mornye"],
  },
  {
    id: "3.7-p1",
    version: "3.7",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-09-30",
    endDate: "2026-10-21",
    featuredKeys: ["hsin", "chisa", "iuno"],
  },
  {
    id: "3.7-p2",
    version: "3.7",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-10-22",
    endDate: "2026-11-11",
    featuredKeys: ["suoming", "lynae", "lucilla"],
  },
  {
    id: "3.8-reverb",
    version: "3.8",
    phase: 1,
    kind: "reverb",
    poolIds: ["12", "13"],
    startDate: "2026-11-12",
    endDate: "2026-12-23",
    featuredKeys: ["camellya", "roccia", "phoebe", "brant"],
  },
  {
    id: "3.8-p1",
    version: "3.8",
    phase: 1,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-11-12",
    endDate: "2026-12-02",
    featuredKeys: ["lily", "qiuyuan", "sigrika"],
  },
  {
    id: "3.8-p2",
    version: "3.8",
    phase: 2,
    kind: "phase",
    poolIds: ["1", "2"],
    startDate: "2026-12-03",
    endDate: "2026-12-23",
    featuredKeys: ["hiyuki", "yangyang_xuanling", "suisui"],
  },
];

function buildBannerPhases(): BannerPhaseDefinition[] {
  const runCounts = new Map<string, number>();
  return RAW_WUWA_PHASES.map((raw) => {
    const featured: FeaturedPhaseUnit[] = raw.featuredKeys.map((key) => {
      const nextRun = (runCounts.get(key) ?? 0) + 1;
      runCounts.set(key, nextRun);
      const ref = RESONATOR_REFS[key] ?? { zh: key, en: key };
      return {
        key,
        zhName: ref.zh,
        zhTwName: ref.zhTw,
        enName: ref.en,
        runNumber: nextRun,
      };
    });
    return {
      id: raw.id,
      version: raw.version,
      phase: raw.phase,
      kind: raw.kind,
      poolIds: raw.poolIds,
      startDate: raw.startDate,
      endDate: raw.endDate,
      featured,
    };
  });
}

export const WUWA_BANNER_PHASES: readonly BannerPhaseDefinition[] = buildBannerPhases();

export function hasScheduledPhasesForPool(poolId: string): boolean {
  return WUWA_BANNER_PHASES.some((phase) => phase.poolIds.includes(poolId));
}

export function matchBannerPhase(poolId: string, timeStr: string): BannerPhaseDefinition | null {
  const datePart = timeStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return null;
  }

  for (let i = WUWA_BANNER_PHASES.length - 1; i >= 0; i--) {
    const candidate = WUWA_BANNER_PHASES[i];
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
  return unit.enName;
}
