export type LocaleCode = "zh-CN" | "zh-TW" | "en-US" | "ja-JP" | "ko-KR";

export type ThemeMode = "light" | "dark";

export type ServerRegion = "cn" | "global";

export type LocalizedText = Record<LocaleCode, string>;

export type PoolCategory =
  | "featured"
  | "standard"
  | "beginner"
  | "new_voyage"
  | "collab"
  | "reverb";

export interface PoolConfig {
  id: string;
  numericId: number;
  names: LocalizedText;
  shortNames: LocalizedText;
  hardPity5: number;
  softPity5Start: number;
  hardPity4: number;
  hasFiftyFifty: boolean;
  isWeaponGuaranteedUp?: boolean;
  category: PoolCategory;
}

export interface GachaRecord {
  cardPoolType: string;
  resourceId: number;
  qualityLevel: number;
  resourceType: string;
  name: string;
  count: number;
  time: string;
}

export interface AccountData {
  schemaVersion: number;
  gameId: string;
  uid: string;
  serverRegion: ServerRegion;
  lang: string;
  updatedAt: string;
  pools: Record<string, GachaRecord[]>;
}

export interface AccountSummary {
  gameId: string;
  uid: string;
  alias?: string;
  serverRegion: ServerRegion;
  totalPulls: number;
  fiveStarCount: number;
  updatedAt: string;
}

export interface AppConfig {
  locale: LocaleCode;
  theme: ThemeMode;
  hideUid?: boolean;
  currentUid: string | null;
  savedLogPaths: string[];
  savedUrls: Record<string, string>;
  accountAliases?: Record<string, string>;
  syncFolderDir?: string | null;
  deviceId?: string | null;
  lastSyncAt?: string | null;
}

export interface SavedLogLocation {
  path: string;
  source: "process" | "registry" | "common" | "macos" | "setting";
  mtimeMs: number;
}

export interface FetchProgressEvent {
  phase: "locating" | "decoding" | "cloud" | "fetching" | "merging" | "done";
  message: string;
  poolId?: string;
  poolIndex?: number;
  poolTotal?: number;
}

export interface FetchResult {
  account: AccountData;
  addedCount: number;
  totalCount: number;
  hasGapPools: string[];
}

export interface ImportResult {
  format: "native" | "wuwa-tracker";
  importedUids: string[];
  addedCount: number;
  duplicateCount: number;
}

export type FiftyFiftyOutcome = "won" | "lost" | "guaranteed" | "na";

export interface FiveStarHit {
  name: string;
  resourceId: number;
  resourceType: string;
  time: string;
  pullsUsed: number;
  outcome: FiftyFiftyOutcome;
  poolId: string;
}

export interface AnnotatedRecord extends GachaRecord {
  totalIndex: number;
  pityIndex: number;
  outcome?: FiftyFiftyOutcome;
}

export interface PityBucket {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface PitySummary {
  count: number;
  min: number | null;
  median: number | null;
  max: number | null;
  avg: number | null;
}

export interface FeaturedPhaseUnit {
  key: string;
  zhName: string;
  zhTwName?: string;
  enName: string;
  jaName?: string;
  koName?: string;
  resourceId?: number;
  runNumber: number; // 1 = debut, 2 = 1st rerun, 3 = 2nd rerun...
}

export interface ResonatorRef {
  zh: string;
  zhTw?: string;
  en: string;
  ja?: string;
  ko?: string;
  resourceId?: number;
}

export interface RawBannerPhase {
  id: string;
  version: string;
  phase: number;
  kind: "phase" | "collab" | "reverb";
  poolIds: readonly string[];
  startDate: string;
  endDate: string;
  featuredKeys: readonly string[];
}

export type MetadataOrigin = "bundled" | "local_hot_update";

export interface ConveneMetadata {
  schemaVersion: number;
  dataVersion: string;
  latestGameVersion: string;
  standardFiveStarCharIds: number[];
  extraPools: PoolConfig[];
  resonators: Record<string, ResonatorRef>;
  phases: RawBannerPhase[];
}

export interface MetadataLoadResult {
  metadata: ConveneMetadata;
  origin: MetadataOrigin;
  updated: boolean;
}

export interface BannerSegmentStats {
  segmentId: string;
  version?: string;
  phase?: number;
  kind: "phase" | "collab" | "reverb" | "monthly";
  startDate: string;
  endDate: string;
  featured: FeaturedPhaseUnit[];
  totalPulls: number;
  currencySpent: number;
  fiveStarCount: number;
  fourStarCount: number;
  threeStarCount: number;
  avgPullsPerFiveStar: number | null;
  fiftyFiftyWins: number;
  fiftyFiftyLosses: number;
  fiveStarHits: FiveStarHit[];
  firstTime: string;
  lastTime: string;
}

export interface PoolStats {
  poolId: string;
  totalPulls: number;
  currencySpent: number;
  fiveStarCount: number;
  fourStarCount: number;
  threeStarCount: number;
  fiveStarRate: number;
  fourStarRate: number;
  pity5: number;
  hardPity5: number;
  softPity5Start: number;
  remainingPity5: number;
  pity4: number;
  hardPity4: number;
  avgPullsPerFiveStar: number | null;
  avgPullsPerLimitedUp: number | null;
  hasFiftyFifty: boolean;
  fiftyFiftyWins: number;
  fiftyFiftyLosses: number;
  fiftyFiftyWinRate: number | null;
  isNextGuaranteed: boolean;
  firstTime: string | null;
  lastTime: string | null;
  fiveStarHistory: FiveStarHit[];
  annotatedRecords: AnnotatedRecord[];
  pityDistribution: PityBucket[];
}

export interface MonthlyPull {
  month: string;
  count: number;
  fiveStars: number;
}

export interface AccountOverviewStats {
  totalPulls: number;
  currencySpent: number;
  fiveStarCount: number;
  fourStarCount: number;
  threeStarCount: number;
  avgPullsPerFiveStar: number | null;
  limitedFiveStarWins: number;
  limitedFiveStarLosses: number;
  limitedFiftyFiftyWinRate: number | null;
  activePoolCount: number;
  monthlyPulls: MonthlyPull[];
  pools: Record<string, PoolStats>;
  orderedPoolIds: string[];
}

export type BackupKind = "auto" | "manual" | "deleted";

export interface BackupEntry {
  filename: string;
  uid: string;
  serverRegion: ServerRegion;
  kind: BackupKind;
  createdAt: string;
  sizeBytes: number;
  totalPulls: number;
  fiveStarCount: number;
}

export interface InitialStatePayload {
  config: AppConfig;
  accounts: AccountSummary[];
  activeAccount: AccountData | null;
  backups: BackupEntry[];
  platform: string;
  appVersion: string;
}

export interface DeleteAccountResponse {
  accounts: AccountSummary[];
  activeAccount: AccountData | null;
  backups: BackupEntry[];
}

export interface RestoreBackupResponse {
  restoredUid: string;
  accounts: AccountSummary[];
  activeAccount: AccountData | null;
  backups: BackupEntry[];
}

export interface ExportFileResponse {
  filePath: string;
}

export interface SettingsPatch {
  locale?: LocaleCode;
  theme?: ThemeMode;
  hideUid?: boolean;
}

export interface SyncBackupResult {
  filePath: string;
  syncedAt: string;
  accountCount: number;
  sizeBytes: number;
}

export interface SyncMergeResult {
  filesScanned: number;
  filesMerged: number;
  importedUids: string[];
  addedCount: number;
  duplicateCount: number;
}

export interface SyncMergeResponse {
  merge: SyncMergeResult;
  accounts: AccountSummary[];
  activeAccount: AccountData | null;
  backups: BackupEntry[];
  config: AppConfig;
}

export interface IconLookupItem {
  resourceId: number;
  name: string;
}
