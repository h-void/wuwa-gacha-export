import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { FetchProgressEvent, GameId, KuroGachaBridge } from '@shared/types'

const api: KuroGachaBridge & { getPathForFile: (file: File) => string } = {
  getInitialState: () => ipcRenderer.invoke('GET_INITIAL_STATE'),
  updateSettings: (patch) => ipcRenderer.invoke('UPDATE_SETTINGS', patch),
  selectAccount: (gameId: GameId, uid: string) =>
    ipcRenderer.invoke('SELECT_ACCOUNT', gameId, uid),
  deleteAccount: (gameId: GameId, uid: string) =>
    ipcRenderer.invoke('DELETE_ACCOUNT', gameId, uid),
  detectLogs: (gameId: GameId) => ipcRenderer.invoke('DETECT_LOGS', gameId),
  pickLogFile: (gameId: GameId) => ipcRenderer.invoke('PICK_LOG_FILE', gameId),
  fetchFromLog: (gameId: GameId, customLogPath?: string) =>
    ipcRenderer.invoke('FETCH_FROM_LOG', gameId, customLogPath),
  fetchFromUrl: (gameId: GameId, rawInput: string) =>
    ipcRenderer.invoke('FETCH_FROM_URL', gameId, rawInput),
  fetchFromCloud: (gameId: GameId) => ipcRenderer.invoke('FETCH_FROM_CLOUD', gameId),
  fetchFromSavedUrl: (gameId: GameId, uid: string) =>
    ipcRenderer.invoke('FETCH_FROM_SAVED_URL', gameId, uid),
  cancelFetch: () => ipcRenderer.invoke('CANCEL_FETCH'),
  exportExcel: (gameId: GameId, uid: string) =>
    ipcRenderer.invoke('EXPORT_EXCEL', gameId, uid),
  exportNativeJson: (gameId: GameId, uid?: string) =>
    ipcRenderer.invoke('EXPORT_NATIVE_JSON', gameId, uid),
  exportWuwaTrackerJson: (gameId: GameId, uid: string) =>
    ipcRenderer.invoke('EXPORT_WUWA_TRACKER_JSON', gameId, uid),
  importJsonFile: (gameId: GameId) => ipcRenderer.invoke('IMPORT_JSON_FILE', gameId),
  importJsonPath: (gameId: GameId, filePath: string) =>
    ipcRenderer.invoke('IMPORT_JSON_PATH', gameId, filePath),
  openDataFolder: () => ipcRenderer.invoke('OPEN_DATA_FOLDER'),
  onFetchProgress: (listener: (event: FetchProgressEvent) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: FetchProgressEvent): void => {
      listener(payload)
    }
    ipcRenderer.on('FETCH_PROGRESS', handler)
    return () => {
      ipcRenderer.removeListener('FETCH_PROGRESS', handler)
    }
  },
  getPathForFile: (file: File) => webUtils.getPathForFile(file)
}

contextBridge.exposeInMainWorld('kuroGacha', api)
