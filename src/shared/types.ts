export type GameId = 'wuwa'
export type LocaleCode = 'zh-CN' | 'zh-TW' | 'en-US'
export type ThemeMode = 'light' | 'dark'
export type ServerRegion = 'cn' | 'global'

export interface PoolConfig {
  id: string
  numericId: number
  names: Record<LocaleCode, string>
  shortNames: Record<LocaleCode, string>
  hardPity5: number
  softPity5Start: number
  hardPity4: number
  hasFiftyFifty: boolean
  isWeaponGuaranteedUp?: boolean
  category: 'featured' | 'reverb' | 'collab' | 'new_voyage' | 'standard' | 'beginner'
}

export interface GameConfig {
  id: GameId
  names: Record<LocaleCode, string>
  currencyNames: Record<LocaleCode, string>
  currencyPerPull: number
  pools: PoolConfig[]
  poolOrder: string[]
  standardFiveStarCharIds: number[]
  supportsCloudCapture: boolean
  cloudUrl?: string
}

/**
 * Normalized gacha record stored per pool (newest-first inside pools map).
 * `time` is stored as server local wall-clock string `YYYY-MM-DD HH:mm:ss` (CST UTC+8 for WuWa).
 */
export interface GachaRecord {
  cardPoolType: string
  resourceId: number
  qualityLevel: number
  resourceType: string
  name: string
  count: number
  time: string
}

export interface AccountData {
  schemaVersion: 1
  gameId: GameId
  uid: string
  serverRegion: ServerRegion
  lang: string
  updatedAt: string
  /** Records per cardPoolType, ordered newest-first (matching API order). */
  pools: Record<string, GachaRecord[]>
}

export interface AccountSummary {
  gameId: GameId
  uid: string
  serverRegion: ServerRegion
  updatedAt: string
  totalPulls: number
}

export interface ConveneCredential {
  playerId: string
  serverId: string
  recordId: string
  cardPoolId: string
  languageCode: string
  serverRegion: ServerRegion
  rawUrl: string
}

export interface SavedLogLocation {
  path: string
  source: 'setting' | 'registry' | 'process' | 'common' | 'macos'
  mtimeMs: number
}

export type FiftyFiftyOutcome = 'won' | 'lost' | 'guaranteed' | 'na'

export interface FiveStarHit {
  name: string
  resourceId: number
  resourceType: string
  time: string
  pullsUsed: number
  outcome: FiftyFiftyOutcome
  poolId: string
}

export interface PityBucket {
  label: string
  min: number
  max: number
  count: number
}

export interface PoolStats {
  poolId: string
  totalPulls: number
  currencySpent: number
  fiveStarCount: number
  fourStarCount: number
  threeStarCount: number
  fiveStarRate: number
  fourStarRate: number
  pity5: number
  hardPity5: number
  softPity5Start: number
  remainingPity5: number
  pity4: number
  hardPity4: number
  avgPullsPerFiveStar: number | null
  avgPullsPerLimitedUp: number | null
  hasFiftyFifty: boolean
  fiftyFiftyWins: number
  fiftyFiftyLosses: number
  fiftyFiftyWinRate: number | null
  isNextGuaranteed: boolean
  firstTime: string | null
  lastTime: string | null
  /** Chronological (oldest -> newest) list of 5-star hits. */
  fiveStarHistory: FiveStarHit[]
  /** Chronological (oldest -> newest) records annotated with total index & pity. */
  annotatedRecords: AnnotatedRecord[]
  pityDistribution: PityBucket[]
}

export interface AnnotatedRecord extends GachaRecord {
  totalIndex: number
  pityIndex: number
  outcome?: FiftyFiftyOutcome
}

export interface AccountOverviewStats {
  totalPulls: number
  currencySpent: number
  fiveStarCount: number
  fourStarCount: number
  threeStarCount: number
  avgPullsPerFiveStar: number | null
  limitedFiveStarWins: number
  limitedFiveStarLosses: number
  limitedFiftyFiftyWinRate: number | null
  activePoolCount: number
  monthlyPulls: Array<{ month: string; count: number; fiveStars: number }>
  pools: Record<string, PoolStats>
  orderedPoolIds: string[]
}

export interface FetchProgressEvent {
  phase: 'locating' | 'decoding' | 'cloud' | 'fetching' | 'merging' | 'done' | 'error'
  poolId?: string
  poolName?: string
  poolIndex?: number
  poolTotal?: number
  fetchedCount?: number
  message: string
}

export interface FetchResult {
  account: AccountData
  addedCount: number
  totalCount: number
  hasGapPools: string[]
  serverRegion: ServerRegion
}

export interface ImportResult {
  format: 'native' | 'wuwa-tracker'
  accounts: AccountData[]
  addedCount: number
  duplicateCount: number
}

export interface AppConfig {
  currentGame: GameId
  currentUidByGame: Partial<Record<GameId, string>>
  locale: LocaleCode
  theme: ThemeMode
  savedLogPaths: Partial<Record<GameId, string[]>>
  savedUrlsByUid: Record<string, string>
}

export interface NativeBackupBundle {
  schema: 'wuwa-gacha-export-v1' | 'kuro-gacha-export-v1'
  exportedAt: string
  appVersion: string
  accounts: AccountData[]
}

export interface WuwaGachaBridge {
  getInitialState(): Promise<{
    config: AppConfig
    games: GameConfig[]
    accounts: AccountSummary[]
    activeAccount: AccountData | null
    platform: string
    appVersion: string
  }>
  updateSettings(patch: Partial<Pick<AppConfig, 'locale' | 'theme' | 'currentGame'>>): Promise<AppConfig>
  selectAccount(gameId: GameId, uid: string): Promise<AccountData | null>
  deleteAccount(gameId: GameId, uid: string): Promise<{ accounts: AccountSummary[]; activeAccount: AccountData | null }>
  detectLogs(gameId: GameId): Promise<SavedLogLocation[]>
  pickLogFile(gameId: GameId): Promise<string | null>
  fetchFromLog(gameId: GameId, customLogPath?: string): Promise<FetchResult>
  fetchFromUrl(gameId: GameId, rawInput: string): Promise<FetchResult>
  fetchFromCloud(gameId: GameId): Promise<FetchResult>
  fetchFromSavedUrl(gameId: GameId, uid: string): Promise<FetchResult>
  cancelFetch(): Promise<void>
  exportExcel(gameId: GameId, uid: string): Promise<{ filePath: string } | null>
  exportNativeJson(gameId: GameId, uid?: string): Promise<{ filePath: string } | null>
  exportWuwaTrackerJson(gameId: GameId, uid: string): Promise<{ filePath: string } | null>
  importJsonFile(gameId: GameId): Promise<ImportResult | null>
  importJsonPath(gameId: GameId, filePath: string): Promise<ImportResult>
  openDataFolder(): Promise<void>
  onFetchProgress(listener: (event: FetchProgressEvent) => void): () => void
  getPathForFile?: (file: File) => string
}
