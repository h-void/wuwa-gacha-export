import type { LocaleCode } from "@/types/gacha";
import { enUS } from "./locales/enUS";
import { jaJP } from "./locales/jaJP";
import { koKR } from "./locales/koKR";
import { zhCN } from "./locales/zhCN";
import { zhTW } from "./locales/zhTW";

export interface TranslationBundle {
  app: {
    title: string;
    subtitle: string;
    cnServer: string;
    globalServer: string;
    noAccount: string;
    deleteAccount: string;
    confirmDelete: string;
    openDataFolder: string;
    updatedAt: string;
    pullsUnit: string;
    themeToDark: string;
    themeToLight: string;
    languageLabel: string;
  };
  actions: {
    fetch: string;
    refreshSaved: string;
    export: string;
    import: string;
    exportExcel: string;
    exportNativeJson: string;
    exportWuwaTracker: string;
    importJson: string;
    cancel: string;
    close: string;
    startFetch: string;
    openCloudWindow: string;
  };
  overview: {
    totalPulls: string;
    fiveStars: string;
    avgFiveStar: string;
    fiftyFiftyRate: string;
    activePools: string;
    noDataYet: string;
    currencyEst: string;
    winsLosses: string;
  };
  pool: {
    pity5Label: string;
    pity4Label: string;
    remainingToPity: string;
    guaranteedBadge: string;
    weaponNoLoseBadge: string;
    avgFiveStar: string;
    avgLimitedUp: string;
    fiftyFiftyRate: string;
    rarityBreakdown: string;
    pityDistribution: string;
    fiveStarTimeline: string;
    noFiveStars: string;
    historyTitle: string;
    searchPlaceholder: string;
    allRarity: string;
    star5: string;
    star4: string;
    star3: string;
    outcomeWon: string;
    outcomeLost: string;
    outcomeGuaranteed: string;
    colTime: string;
    colName: string;
    colType: string;
    colRank: string;
    colTotal: string;
    colPity: string;
    colNote: string;
    pagePrev: string;
    pageNext: string;
  };
  fetchModal: {
    title: string;
    tabAutoLog: string;
    tabCloud: string;
    tabManual: string;
    autoLogDesc: string;
    detectedLogs: string;
    noLogFound: string;
    pickLogBtn: string;
    cloudDesc: string;
    cloudStep1: string;
    cloudStep2: string;
    cloudStep3: string;
    manualDesc: string;
    manualPlaceholder: string;
    dropHint: string;
    fetchingTitle: string;
    successAdded: string;
    successNoNew: string;
    gapWarning: string;
  };
  empty: {
    title: string;
    subtitle: string;
    cardLogTitle: string;
    cardLogDesc: string;
    cardCloudTitle: string;
    cardCloudDesc: string;
    cardManualTitle: string;
    cardManualDesc: string;
    dropZone: string;
  };
  toast: {
    exported: string;
    imported: string;
    deleted: string;
    errorPrefix: string;
  };
}

export const LOCALE_OPTIONS: ReadonlyArray<{ code: LocaleCode; label: string }> = [
  { code: "zh-CN", label: "简体中文" },
  { code: "zh-TW", label: "繁體中文" },
  { code: "en-US", label: "English" },
  { code: "ja-JP", label: "日本語" },
  { code: "ko-KR", label: "한국어" },
];

export const TRANSLATIONS: Record<LocaleCode, TranslationBundle> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  "en-US": enUS,
  "ja-JP": jaJP,
  "ko-KR": koKR,
};

export function formatMessage(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}
