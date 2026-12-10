import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type {
  AccountData,
  AccountSummary,
  AppConfig,
  BackupEntry,
  DeleteAccountResponse,
  ExportFileResponse,
  FetchProgressEvent,
  FetchResult,
  IconLookupItem,
  ImportResult,
  InitialStatePayload,
  MetadataLoadResult,
  RestoreBackupResponse,
  SavedLogLocation,
  SettingsPatch,
  SyncBackupResult,
  SyncMergeResponse,
} from "@/types/gacha";

export const wuwaApi = {
  getInitialState(): Promise<InitialStatePayload> {
    return invoke<InitialStatePayload>("get_initial_state");
  },

  updateSettings(patch: SettingsPatch): Promise<AppConfig> {
    return invoke<AppConfig>("update_settings", { patch });
  },

  selectAccount(uid: string): Promise<AccountData | null> {
    return invoke<AccountData | null>("select_account", { uid });
  },

  setAccountAlias(uid: string, alias: string | null): Promise<AccountSummary[]> {
    return invoke<AccountSummary[]>("set_account_alias", { uid, alias });
  },

  deleteAccount(uid: string): Promise<DeleteAccountResponse> {
    return invoke<DeleteAccountResponse>("delete_account", { uid });
  },

  listBackups(): Promise<BackupEntry[]> {
    return invoke<BackupEntry[]>("list_backups");
  },

  createManualBackup(uid: string): Promise<BackupEntry[]> {
    return invoke<BackupEntry[]>("create_manual_backup", { uid });
  },

  restoreBackup(filename: string): Promise<RestoreBackupResponse> {
    return invoke<RestoreBackupResponse>("restore_backup", { filename });
  },

  deleteBackup(filename: string): Promise<BackupEntry[]> {
    return invoke<BackupEntry[]>("delete_backup", { filename });
  },

  detectLogs(): Promise<SavedLogLocation[]> {
    return invoke<SavedLogLocation[]>("detect_logs");
  },

  pickLogFile(): Promise<string | null> {
    return invoke<string | null>("pick_log_file");
  },

  fetchFromLog(customLogPath?: string): Promise<FetchResult> {
    return invoke<FetchResult>("fetch_from_log", { customLogPath: customLogPath ?? null });
  },

  fetchFromUrl(rawInput: string): Promise<FetchResult> {
    return invoke<FetchResult>("fetch_from_url", { rawInput });
  },

  fetchFromCloud(): Promise<FetchResult> {
    return invoke<FetchResult>("fetch_from_cloud");
  },

  fetchFromSavedUrl(uid: string): Promise<FetchResult> {
    return invoke<FetchResult>("fetch_from_saved_url", { uid });
  },

  cancelFetch(): Promise<void> {
    return invoke<void>("cancel_fetch");
  },

  exportExcel(uid: string): Promise<ExportFileResponse | null> {
    return invoke<ExportFileResponse | null>("export_excel", { uid });
  },

  exportNativeJson(uid: string): Promise<ExportFileResponse | null> {
    return invoke<ExportFileResponse | null>("export_native_json", { uid });
  },

  exportWuwaTrackerJson(uid: string): Promise<ExportFileResponse | null> {
    return invoke<ExportFileResponse | null>("export_wuwa_tracker_json", { uid });
  },

  saveShareImage(pngBase64: string, defaultName: string): Promise<ExportFileResponse | null> {
    return invoke<ExportFileResponse | null>("save_share_image", { pngBase64, defaultName });
  },

  importJsonFile(): Promise<ImportResult | null> {
    return invoke<ImportResult | null>("import_json_file");
  },

  importJsonPath(filePath: string): Promise<ImportResult> {
    return invoke<ImportResult>("import_json_path", { filePath });
  },

  openDataFolder(): Promise<void> {
    return invoke<void>("open_data_folder");
  },

  pickSyncFolder(): Promise<AppConfig | null> {
    return invoke<AppConfig | null>("pick_sync_folder");
  },

  clearSyncFolder(): Promise<AppConfig> {
    return invoke<AppConfig>("clear_sync_folder");
  },

  syncFolderBackupNow(): Promise<SyncBackupResult> {
    return invoke<SyncBackupResult>("sync_folder_backup_now");
  },

  mergeFromSyncFolder(): Promise<SyncMergeResponse> {
    return invoke<SyncMergeResponse>("merge_from_sync_folder");
  },

  openSyncFolder(): Promise<void> {
    return invoke<void>("open_sync_folder");
  },

  getItemIcons(items: IconLookupItem[]): Promise<Record<string, string>> {
    return invoke<Record<string, string>>("get_item_icons", { items });
  },

  getConveneMetadata(): Promise<MetadataLoadResult> {
    return invoke<MetadataLoadResult>("get_convene_metadata");
  },

  refreshConveneMetadata(force = false): Promise<MetadataLoadResult> {
    return invoke<MetadataLoadResult>("refresh_convene_metadata", { force });
  },

  onFetchProgress(cb: (event: FetchProgressEvent) => void): Promise<UnlistenFn> {
    return listen<FetchProgressEvent>("fetch-progress", (e) => {
      cb(e.payload);
    });
  },

  onNativeDragDrop(callbacks: {
    onEnter: () => void;
    onLeave: () => void;
    onDrop: (paths: string[]) => void;
  }): Promise<UnlistenFn> {
    return getCurrentWebview().onDragDropEvent((event) => {
      const payload = event.payload;
      if (payload.type === "enter" || payload.type === "over") {
        callbacks.onEnter();
      } else if (payload.type === "leave") {
        callbacks.onLeave();
      } else if (payload.type === "drop") {
        callbacks.onLeave();
        callbacks.onDrop(payload.paths);
      }
    });
  },
};
