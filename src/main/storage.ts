import { promises as fs } from 'node:fs'
import path from 'node:path'
import type {
  AccountData,
  AccountSummary,
  AppConfig,
  GameId
} from '@shared/types'

const DEFAULT_CONFIG: AppConfig = {
  currentGame: 'wuwa',
  currentUidByGame: {},
  locale: 'zh-CN',
  theme: 'light',
  savedLogPaths: {},
  savedUrlsByUid: {}
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8')
  await fs.rename(tmpPath, filePath)
}

function sanitizeUid(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '')
}

function countAccountPulls(account: AccountData): number {
  let total = 0
  for (const list of Object.values(account.pools)) {
    if (Array.isArray(list)) total += list.length
  }
  return total
}

export class LocalStorage {
  public readonly baseDir: string

  constructor(baseDir: string) {
    this.baseDir = baseDir
  }

  private get configPath(): string {
    return path.join(this.baseDir, 'config.json')
  }

  private gameDir(gameId: GameId): string {
    return path.join(this.baseDir, gameId)
  }

  private accountPath(gameId: GameId, uid: string): string {
    return path.join(this.gameDir(gameId), `gacha-list-${sanitizeUid(uid)}.json`)
  }

  private backupDir(gameId: GameId): string {
    return path.join(this.baseDir, 'backups', gameId)
  }

  async ensureInitialized(): Promise<void> {
    await fs.mkdir(this.baseDir, { recursive: true })
  }

  async loadConfig(): Promise<AppConfig> {
    try {
      const raw = await fs.readFile(this.configPath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<AppConfig>
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        currentUidByGame: { ...DEFAULT_CONFIG.currentUidByGame, ...parsed.currentUidByGame },
        savedLogPaths: { ...DEFAULT_CONFIG.savedLogPaths, ...parsed.savedLogPaths },
        savedUrlsByUid: { ...DEFAULT_CONFIG.savedUrlsByUid, ...parsed.savedUrlsByUid }
      }
    } catch {
      return {
        ...DEFAULT_CONFIG,
        currentUidByGame: {},
        savedLogPaths: {},
        savedUrlsByUid: {}
      }
    }
  }

  async saveConfig(config: AppConfig): Promise<void> {
    await atomicWriteJson(this.configPath, config)
  }

  async updateConfig(patch: Partial<AppConfig>): Promise<AppConfig> {
    const current = await this.loadConfig()
    const next: AppConfig = {
      ...current,
      ...patch,
      currentUidByGame: patch.currentUidByGame
        ? { ...current.currentUidByGame, ...patch.currentUidByGame }
        : current.currentUidByGame,
      savedLogPaths: patch.savedLogPaths
        ? { ...current.savedLogPaths, ...patch.savedLogPaths }
        : current.savedLogPaths,
      savedUrlsByUid: patch.savedUrlsByUid
        ? { ...current.savedUrlsByUid, ...patch.savedUrlsByUid }
        : current.savedUrlsByUid
    }
    await this.saveConfig(next)
    return next
  }

  async rememberLogPath(gameId: GameId, logPath: string): Promise<AppConfig> {
    const config = await this.loadConfig()
    const existing = config.savedLogPaths[gameId] ?? []
    const key = process.platform === 'win32' ? logPath.toLowerCase() : logPath
    const deduped = [
      logPath,
      ...existing.filter((p) => (process.platform === 'win32' ? p.toLowerCase() : p) !== key)
    ].slice(0, 10)
    return this.updateConfig({
      savedLogPaths: {
        ...config.savedLogPaths,
        [gameId]: deduped
      }
    })
  }

  async saveAccountUrl(gameId: GameId, uid: string, rawUrl: string): Promise<void> {
    const config = await this.loadConfig()
    await this.updateConfig({
      currentUidByGame: {
        ...config.currentUidByGame,
        [gameId]: uid
      },
      savedUrlsByUid: {
        ...config.savedUrlsByUid,
        [`${gameId}:${uid}`]: rawUrl
      }
    })
  }

  async getAccountUrl(gameId: GameId, uid: string): Promise<string | null> {
    const config = await this.loadConfig()
    return config.savedUrlsByUid[`${gameId}:${uid}`] ?? null
  }

  async loadAccount(gameId: GameId, uid: string): Promise<AccountData | null> {
    const filePath = this.accountPath(gameId, uid)
    try {
      const raw = await fs.readFile(filePath, 'utf8')
      const parsed = JSON.parse(raw) as AccountData
      if (!parsed || typeof parsed !== 'object' || !parsed.uid || !parsed.pools) {
        return null
      }
      return parsed
    } catch {
      return null
    }
  }

  async saveAccount(account: AccountData): Promise<void> {
    const filePath = this.accountPath(account.gameId, account.uid)
    await atomicWriteJson(filePath, account)
  }

  async listAccounts(gameId: GameId): Promise<AccountSummary[]> {
    const dir = this.gameDir(gameId)
    let files: string[]
    try {
      files = await fs.readdir(dir)
    } catch {
      return []
    }

    const summaries: AccountSummary[] = []
    for (const file of files) {
      if (!/^gacha-list-.+\.json$/i.test(file)) continue
      try {
        const raw = await fs.readFile(path.join(dir, file), 'utf8')
        const account = JSON.parse(raw) as AccountData
        if (!account?.uid || !account?.pools) continue
        summaries.push({
          gameId: account.gameId ?? gameId,
          uid: String(account.uid),
          serverRegion: account.serverRegion ?? (String(account.uid).startsWith('1') ? 'cn' : 'global'),
          updatedAt: account.updatedAt ?? '',
          totalPulls: countAccountPulls(account)
        })
      } catch {
        // Ignore corrupt/unrelated json file
      }
    }

    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async loadAllAccounts(gameId: GameId): Promise<AccountData[]> {
    const summaries = await this.listAccounts(gameId)
    const accounts: AccountData[] = []
    for (const s of summaries) {
      const acc = await this.loadAccount(gameId, s.uid)
      if (acc) accounts.push(acc)
    }
    return accounts
  }

  async deleteAccount(gameId: GameId, uid: string): Promise<void> {
    const filePath = this.accountPath(gameId, uid)
    const existing = await this.loadAccount(gameId, uid)
    if (existing) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const backupPath = path.join(
        this.backupDir(gameId),
        `deleted-${sanitizeUid(uid)}-${stamp}.json`
      )
      await atomicWriteJson(backupPath, existing)
    }
    await fs.unlink(filePath).catch(() => {})

    const config = await this.loadConfig()
    const nextUrls = { ...config.savedUrlsByUid }
    delete nextUrls[`${gameId}:${uid}`]

    const remaining = await this.listAccounts(gameId)
    const nextCurrentUid =
      config.currentUidByGame[gameId] === uid
        ? remaining[0]?.uid
        : config.currentUidByGame[gameId]

    await this.saveConfig({
      ...config,
      currentUidByGame: {
        ...config.currentUidByGame,
        [gameId]: nextCurrentUid
      },
      savedUrlsByUid: nextUrls
    })
  }
}
