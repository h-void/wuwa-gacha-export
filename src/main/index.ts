import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { getGameConfig, listGames } from '@games/registry'
import { captureConveneUrlFromCloud } from '@games/wuwa/cloudCapture'
import { fetchAllWuwaPools } from '@games/wuwa/fetcher'
import {
  extractConveneUrlFromLogBuffer,
  parseConveneUrl
} from '@games/wuwa/logDecoder'
import { locateClientLogs, readLogBufferSafely } from '@games/wuwa/logLocator'
import { TRANSLATIONS } from '@shared/i18n'
import { mergeIncrementalRecords } from '@shared/mergeRecords'
import type {
  AccountData,
  AppConfig,
  FetchProgressEvent,
  FetchResult,
  GameId
} from '@shared/types'
import { createExcelBuffer } from './excelExporter'
import {
  createNativeBackupBundle,
  createWuwaTrackerExportJson,
  importJsonStringIntoStorage
} from './jsonExporter'
import { LocalStorage } from './storage'

let mainWindow: BrowserWindow | null = null
let activeAbortController: AbortController | null = null
let storage: LocalStorage

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function getFileTimestamp(): string {
  const d = new Date()
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}_${pad2(
    d.getHours()
  )}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`
}

function sendProgress(event: FetchProgressEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('FETCH_PROGRESS', event)
  }
}

async function runWuwaSyncWithUrl(
  rawUrl: string,
  gameId: GameId = 'wuwa'
): Promise<FetchResult> {
  const config = await storage.loadConfig()
  const cred = parseConveneUrl(rawUrl)

  if (activeAbortController) {
    activeAbortController.abort()
  }
  activeAbortController = new AbortController()

  try {
    const freshPools = await fetchAllWuwaPools(cred, {
      locale: config.locale,
      signal: activeAbortController.signal,
      onProgress: sendProgress
    })

    sendProgress({
      phase: 'merging',
      message: '正在合并本地历史记录...'
    })

    const existing = await storage.loadAccount(gameId, cred.playerId)
    const mergedPools: AccountData['pools'] = { ...(existing?.pools ?? {}) }
    const hasGapPools: string[] = []
    let addedCount = 0

    for (const [poolId, freshList] of Object.entries(freshPools)) {
      const localList = mergedPools[poolId] ?? []
      const res = mergeIncrementalRecords(freshList, localList)
      mergedPools[poolId] = res.merged
      addedCount += res.addedCount
      if (res.hasGap) hasGapPools.push(poolId)
    }

    let totalCount = 0
    for (const list of Object.values(mergedPools)) {
      totalCount += list.length
    }

    const account: AccountData = {
      schemaVersion: 1,
      gameId,
      uid: cred.playerId,
      serverRegion: cred.serverRegion,
      lang: cred.languageCode,
      updatedAt: new Date().toISOString(),
      pools: mergedPools
    }

    await storage.saveAccount(account)
    await storage.saveAccountUrl(gameId, cred.playerId, cred.rawUrl)

    sendProgress({
      phase: 'done',
      message: `同步完成，新增 ${addedCount} 条，共 ${totalCount} 条`
    })

    return {
      account,
      addedCount,
      totalCount,
      hasGapPools,
      serverRegion: cred.serverRegion
    }
  } finally {
    activeAbortController = null
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('GET_INITIAL_STATE', async () => {
    const config = await storage.loadConfig()
    const accounts = await storage.listAccounts(config.currentGame)
    const activeUid = config.currentUidByGame[config.currentGame] ?? accounts[0]?.uid
    const activeAccount = activeUid
      ? await storage.loadAccount(config.currentGame, activeUid)
      : null

    return {
      config,
      games: listGames(),
      accounts,
      activeAccount,
      platform: process.platform,
      appVersion: app.getVersion()
    }
  })

  ipcMain.handle(
    'UPDATE_SETTINGS',
    async (_e, patch: Partial<Pick<AppConfig, 'locale' | 'theme' | 'currentGame'>>) => {
      return storage.updateConfig(patch)
    }
  )

  ipcMain.handle('SELECT_ACCOUNT', async (_e, gameId: GameId, uid: string) => {
    const config = await storage.loadConfig()
    await storage.updateConfig({
      currentGame: gameId,
      currentUidByGame: {
        ...config.currentUidByGame,
        [gameId]: uid
      }
    })
    return storage.loadAccount(gameId, uid)
  })

  ipcMain.handle('DELETE_ACCOUNT', async (_e, gameId: GameId, uid: string) => {
    await storage.deleteAccount(gameId, uid)
    const accounts = await storage.listAccounts(gameId)
    const nextUid = accounts[0]?.uid
    const activeAccount = nextUid ? await storage.loadAccount(gameId, nextUid) : null
    return { accounts, activeAccount }
  })

  ipcMain.handle('DETECT_LOGS', async (_e, gameId: GameId) => {
    const config = await storage.loadConfig()
    return locateClientLogs(config.savedLogPaths[gameId] ?? [])
  })

  ipcMain.handle('PICK_LOG_FILE', async (_e, gameId: GameId) => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: '选择鸣潮 Client.log 文件',
      properties: ['openFile'],
      filters: [
        { name: 'Client.log', extensions: ['log', 'txt'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const picked = result.filePaths[0]
    await storage.rememberLogPath(gameId, picked)
    return picked
  })

  ipcMain.handle(
    'FETCH_FROM_LOG',
    async (_e, gameId: GameId, customLogPath?: string) => {
      sendProgress({ phase: 'locating', message: '正在定位游戏日志 Client.log...' })

      const config = await storage.loadConfig()
      let targetPath = customLogPath?.trim()
      if (targetPath) {
        await storage.rememberLogPath(gameId, targetPath)
      } else {
        const candidates = await locateClientLogs(config.savedLogPaths[gameId] ?? [])
        if (candidates.length === 0) {
          throw new Error('未自动找到 Client.log，请手动选择文件、拖入日志，或使用云鸣潮/粘贴链接获取。')
        }
        targetPath = candidates[0].path
      }

      sendProgress({ phase: 'decoding', message: `正在解析并解密 ${path.basename(targetPath)}...` })
      const buffer = await readLogBufferSafely(targetPath)
      const url = extractConveneUrlFromLogBuffer(buffer)
      if (!url) {
        throw new Error('日志中未找到唤取记录链接，请先在游戏内打开「唤取 → 唤取记录」页面后再试。')
      }

      return runWuwaSyncWithUrl(url, gameId)
    }
  )

  ipcMain.handle('FETCH_FROM_URL', async (_e, gameId: GameId, rawInput: string) => {
    return runWuwaSyncWithUrl(rawInput, gameId)
  })

  ipcMain.handle('FETCH_FROM_CLOUD', async (_e, gameId: GameId) => {
    const gameConfig = getGameConfig(gameId)
    if (!gameConfig.supportsCloudCapture) {
      throw new Error('当前游戏暂不支持云游戏捕获')
    }
    sendProgress({
      phase: 'cloud',
      message: '已打开云鸣潮窗口，请登录后打开「工具 → 唤取记录」...'
    })
    const url = await captureConveneUrlFromCloud(mainWindow)
    return runWuwaSyncWithUrl(url, gameId)
  })

  ipcMain.handle('FETCH_FROM_SAVED_URL', async (_e, gameId: GameId, uid: string) => {
    const saved = await storage.getAccountUrl(gameId, uid)
    if (!saved) {
      throw new Error('当前账号暂无已缓存的唤取链接，请点击「获取记录」重新提取。')
    }
    return runWuwaSyncWithUrl(saved, gameId)
  })

  ipcMain.handle('CANCEL_FETCH', async () => {
    activeAbortController?.abort()
  })

  ipcMain.handle('EXPORT_EXCEL', async (_e, gameId: GameId, uid: string) => {
    const config = await storage.loadConfig()
    const account = await storage.loadAccount(gameId, uid)
    if (!account) throw new Error('未找到当前账号数据')

    const t = TRANSLATIONS[config.locale]
    const defaultName = `${t.excel.filePrefix}_${uid}_${getFileTimestamp()}.xlsx`
    const res = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: path.join(app.getPath('downloads'), defaultName),
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    })
    if (res.canceled || !res.filePath) return null

    const buffer = await createExcelBuffer(account, config.locale)
    await fs.writeFile(res.filePath, buffer)
    return { filePath: res.filePath }
  })

  ipcMain.handle('EXPORT_NATIVE_JSON', async (_e, gameId: GameId, uid?: string) => {
    const accounts = uid
      ? (await storage.loadAccount(gameId, uid))
        ? [(await storage.loadAccount(gameId, uid))!]
        : []
      : await storage.loadAllAccounts(gameId)
    if (accounts.length === 0) throw new Error('没有可导出的账号数据')

    const suffix = uid ? uid : 'all'
    const res = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: path.join(
        app.getPath('downloads'),
        `kuro-gacha-${gameId}-${suffix}-${getFileTimestamp()}.json`
      ),
      filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    })
    if (res.canceled || !res.filePath) return null

    const bundle = createNativeBackupBundle(accounts, app.getVersion())
    await fs.writeFile(res.filePath, JSON.stringify(bundle, null, 2), 'utf8')
    return { filePath: res.filePath }
  })

  ipcMain.handle('EXPORT_WUWA_TRACKER_JSON', async (_e, gameId: GameId, uid: string) => {
    const account = await storage.loadAccount(gameId, uid)
    if (!account) throw new Error('未找到当前账号数据')

    const res = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: path.join(
        app.getPath('downloads'),
        `wuwatracker-pulls-${uid}-${getFileTimestamp()}.json`
      ),
      filters: [{ name: 'WuWa Tracker JSON', extensions: ['json'] }]
    })
    if (res.canceled || !res.filePath) return null

    const json = createWuwaTrackerExportJson(account)
    await fs.writeFile(res.filePath, json, 'utf8')
    return { filePath: res.filePath }
  })

  ipcMain.handle('IMPORT_JSON_FILE', async (_e, gameId: GameId) => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: '选择 JSON 备份文件（原生备份或 WuWa Tracker 导出）',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const content = await fs.readFile(res.filePaths[0], 'utf8')
    return importJsonStringIntoStorage(content, storage, gameId)
  })

  ipcMain.handle('IMPORT_JSON_PATH', async (_e, gameId: GameId, filePath: string) => {
    const content = await fs.readFile(filePath, 'utf8')
    return importJsonStringIntoStorage(content, storage, gameId)
  })

  ipcMain.handle('OPEN_DATA_FOLDER', async () => {
    await storage.ensureInitialized()
    await shell.openPath(storage.baseDir)
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1160,
    height: 780,
    minWidth: 880,
    minHeight: 620,
    show: false,
    title: 'Kuro Gacha Export',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  const dataDir = path.join(app.getPath('userData'), 'kuro-gacha-data')
  storage = new LocalStorage(dataDir)
  await storage.ensureInitialized()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
