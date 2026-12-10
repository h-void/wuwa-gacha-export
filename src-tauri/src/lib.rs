mod cloud_capture;

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use chrono::{Local, SecondsFormat, Utc};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::{oneshot, watch};
use wuwa_core::catalog::{IconCache, IconLookupItem};
use wuwa_core::excel_export::create_excel_buffer;
use wuwa_core::fetcher::fetch_all_wuwa_pools_with_config;
use wuwa_core::i18n::{backend_messages, excel_strings, msg_decoding_log};
use wuwa_core::json_export::{
    create_native_backup_bundle, create_wuwa_tracker_export_json, import_json_string_into_storage,
};
use wuwa_core::log_decoder::{extract_convene_url_from_log_buffer, parse_convene_url};
use wuwa_core::log_locator::{locate_client_logs, read_log_buffer_safely};
use wuwa_core::merge::merge_incremental_records;
use wuwa_core::metadata::{MetadataLoadResult, MetadataStore};
use wuwa_core::storage::LocalStorage;
use wuwa_core::types::{
    AccountData, AccountSummary, AppConfig, BackupEntry, DeleteAccountResponse, ExportFileResponse,
    FetchPhase, FetchProgressEvent, FetchResult, ImportResult, InitialStatePayload, LocaleCode,
    RestoreBackupResponse, SavedLogLocation, SettingsPatch, SyncBackupResult, SyncMergeResponse,
};

struct AppState {
    storage: LocalStorage,
    icon_cache: IconCache,
    metadata_store: MetadataStore,
    cancel_tx: Mutex<Option<watch::Sender<bool>>>,
}

impl AppState {
    fn start_new_cancel_channel(&self) -> watch::Receiver<bool> {
        let mut guard = self.cancel_tx.lock().unwrap();
        if let Some(prev) = guard.take() {
            let _ = prev.send(true);
        }
        let (tx, rx) = watch::channel(false);
        *guard = Some(tx);
        rx
    }

    fn cancel_active(&self) {
        let mut guard = self.cancel_tx.lock().unwrap();
        if let Some(tx) = guard.take() {
            let _ = tx.send(true);
        }
    }

    fn clear_cancel_channel(&self) {
        let mut guard = self.cancel_tx.lock().unwrap();
        *guard = None;
    }
}

fn emit_progress(app: &AppHandle, event: FetchProgressEvent) {
    let _ = app.emit("fetch-progress", &event);
}

fn file_timestamp() -> String {
    Local::now().format("%Y%m%d_%H%M%S").to_string()
}

fn current_locale(storage: &LocalStorage) -> LocaleCode {
    storage
        .load_config()
        .map(|c| c.locale)
        .unwrap_or(LocaleCode::EnUs)
}

async fn run_wuwa_sync_with_url(
    app: &AppHandle,
    state: &AppState,
    raw_url: &str,
    mut cancel_rx: watch::Receiver<bool>,
) -> Result<FetchResult, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let cred = parse_convene_url(raw_url, locale)?;

    let effective_pools = state.metadata_store.effective_pools();
    let app_for_progress = app.clone();
    let fetched_pools = fetch_all_wuwa_pools_with_config(
        &cred,
        &effective_pools,
        locale,
        250,
        &mut cancel_rx,
        move |ev| {
            emit_progress(&app_for_progress, ev);
        },
    )
    .await?;

    emit_progress(
        app,
        FetchProgressEvent {
            phase: FetchPhase::Merging,
            message: msgs.merging_records.to_string(),
            pool_id: None,
            pool_index: None,
            pool_total: None,
        },
    );

    let existing = state.storage.load_account(&cred.player_id)?;
    let mut merged_pools = existing
        .as_ref()
        .map(|a| a.pools.clone())
        .unwrap_or_default();

    let mut total_added = 0usize;
    let mut has_gap_pools = Vec::new();

    for (pool_id, fresh) in fetched_pools {
        let prev = merged_pools.get(&pool_id).cloned().unwrap_or_default();
        if fresh.is_empty() && prev.is_empty() {
            continue;
        }
        let merged = merge_incremental_records(&fresh, &prev);
        total_added += merged.added_count;
        if merged.has_gap {
            has_gap_pools.push(pool_id.clone());
        }
        merged_pools.insert(pool_id, merged.merged);
    }

    let total_count: usize = merged_pools.values().map(Vec::len).sum();
    let next_account = AccountData {
        schema_version: 1,
        game_id: "wuwa".to_string(),
        uid: cred.player_id.clone(),
        server_region: cred.server_region,
        lang: cred.language_code.clone(),
        updated_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        pools: merged_pools,
    };

    state.storage.save_account(&next_account)?;
    state
        .storage
        .save_account_url(&cred.player_id, &cred.raw_url)?;
    let _ = state
        .storage
        .sync_to_folder_if_configured(&app.package_info().version.to_string(), locale);

    emit_progress(
        app,
        FetchProgressEvent {
            phase: FetchPhase::Done,
            message: msgs.sync_complete.to_string(),
            pool_id: None,
            pool_index: None,
            pool_total: None,
        },
    );

    Ok(FetchResult {
        account: next_account,
        added_count: total_added,
        total_count,
        has_gap_pools,
    })
}

#[tauri::command]
fn get_initial_state(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<InitialStatePayload, String> {
    let config = state.storage.load_config()?;
    let accounts = state.storage.list_accounts()?;
    let backups = state.storage.list_backups()?;
    let active_uid = config
        .current_uid
        .clone()
        .or_else(|| accounts.first().map(|a| a.uid.clone()));
    let active_account = match active_uid {
        Some(uid) => state.storage.load_account(&uid)?,
        None => None,
    };

    Ok(InitialStatePayload {
        config,
        accounts,
        active_account,
        backups,
        platform: std::env::consts::OS.to_string(),
        app_version: app.package_info().version.to_string(),
    })
}

#[tauri::command]
fn update_settings(patch: SettingsPatch, state: State<'_, AppState>) -> Result<AppConfig, String> {
    state.storage.update_settings(patch)
}

#[tauri::command]
fn select_account(uid: String, state: State<'_, AppState>) -> Result<Option<AccountData>, String> {
    state.storage.set_current_uid(Some(uid.clone()))?;
    state.storage.load_account(&uid)
}

#[tauri::command]
fn set_account_alias(
    uid: String,
    alias: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<AccountSummary>, String> {
    state.storage.set_account_alias(&uid, alias)?;
    state.storage.list_accounts()
}

#[tauri::command]
fn delete_account(
    uid: String,
    state: State<'_, AppState>,
) -> Result<DeleteAccountResponse, String> {
    state.storage.delete_account(&uid)?;
    let accounts = state.storage.list_accounts()?;
    let backups = state.storage.list_backups()?;
    let active_account = match accounts.first() {
        Some(first) => state.storage.load_account(&first.uid)?,
        None => None,
    };
    Ok(DeleteAccountResponse {
        accounts,
        active_account,
        backups,
    })
}

#[tauri::command]
fn list_backups(state: State<'_, AppState>) -> Result<Vec<BackupEntry>, String> {
    state.storage.list_backups()
}

#[tauri::command]
fn create_manual_backup(
    uid: String,
    state: State<'_, AppState>,
) -> Result<Vec<BackupEntry>, String> {
    state.storage.create_manual_backup(&uid)?;
    state.storage.list_backups()
}

#[tauri::command]
fn restore_backup(
    filename: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<RestoreBackupResponse, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let restored = state
        .storage
        .restore_backup(&filename)
        .map_err(|_| msgs.invalid_backup_file.to_string())?;
    let _ = state
        .storage
        .sync_to_folder_if_configured(&app.package_info().version.to_string(), locale);
    let restored_uid = restored.uid.clone();
    let accounts = state.storage.list_accounts()?;
    let backups = state.storage.list_backups()?;
    Ok(RestoreBackupResponse {
        restored_uid,
        accounts,
        active_account: Some(restored),
        backups,
    })
}

#[tauri::command]
fn delete_backup(filename: String, state: State<'_, AppState>) -> Result<Vec<BackupEntry>, String> {
    state.storage.delete_backup(&filename)?;
    state.storage.list_backups()
}

#[tauri::command]
async fn detect_logs(state: State<'_, AppState>) -> Result<Vec<SavedLogLocation>, String> {
    let saved_paths = state.storage.load_config()?.saved_log_paths;
    tokio::task::spawn_blocking(move || locate_client_logs(&saved_paths))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_log_file(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<String>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .set_title(msgs.pick_log_title)
        .add_filter("Client.log", &["log", "txt"])
        .pick_file(move |picked| {
            let _ = tx.send(picked);
        });

    let picked = rx.await.map_err(|e| e.to_string())?;
    let Some(file_path) = picked else {
        return Ok(None);
    };
    let path_buf = file_path.into_path().map_err(|e| e.to_string())?;
    let path_str = path_buf.to_string_lossy().into_owned();
    state.storage.remember_log_path(&path_str)?;
    Ok(Some(path_str))
}

#[tauri::command]
async fn fetch_from_log(
    custom_log_path: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<FetchResult, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let cancel_rx = state.start_new_cancel_channel();

    let result = async {
        emit_progress(
            &app,
            FetchProgressEvent {
                phase: FetchPhase::Locating,
                message: msgs.locating_log.to_string(),
                pool_id: None,
                pool_index: None,
                pool_total: None,
            },
        );

        let candidate_paths: Vec<PathBuf> = match custom_log_path
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(p) => {
                state.storage.remember_log_path(p)?;
                vec![PathBuf::from(p)]
            }
            None => {
                let saved = state.storage.load_config()?.saved_log_paths;
                let candidates = tokio::task::spawn_blocking(move || locate_client_logs(&saved))
                    .await
                    .map_err(|e| e.to_string())?;
                if candidates.is_empty() {
                    return Err(msgs.no_log_found.to_string());
                }
                candidates.into_iter().map(|c| PathBuf::from(c.path)).collect()
            }
        };

        let mut extracted_url: Option<String> = None;
        let mut first_read_error: Option<String> = None;
        let mut read_any_log = false;

        for target_path in candidate_paths {
            let filename = target_path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Client.log")
                .to_string();

            emit_progress(
                &app,
                FetchProgressEvent {
                    phase: FetchPhase::Decoding,
                    message: msg_decoding_log(locale, &filename),
                    pool_id: None,
                    pool_index: None,
                    pool_total: None,
                },
            );

            match tokio::task::spawn_blocking(move || read_log_buffer_safely(&target_path))
                .await
                .map_err(|e| e.to_string())?
            {
                Ok(buffer) => {
                    read_any_log = true;
                    if let Some(url) = extract_convene_url_from_log_buffer(&buffer) {
                        extracted_url = Some(url);
                        break;
                    }
                }
                Err(err) => {
                    if first_read_error.is_none() {
                        first_read_error = Some(err.to_string());
                    }
                }
            }
        }

        let url = match extracted_url {
            Some(url) => url,
            None if read_any_log => return Err(msgs.no_url_in_log.to_string()),
            None => return Err(first_read_error.unwrap_or_else(|| msgs.no_log_found.to_string())),
        };

        run_wuwa_sync_with_url(&app, &state, &url, cancel_rx).await
    }
    .await;

    state.clear_cancel_channel();
    result
}

#[tauri::command]
async fn fetch_from_url(
    raw_input: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<FetchResult, String> {
    let cancel_rx = state.start_new_cancel_channel();
    let result = run_wuwa_sync_with_url(&app, &state, &raw_input, cancel_rx).await;
    state.clear_cancel_channel();
    result
}

#[tauri::command]
async fn fetch_from_cloud(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<FetchResult, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let mut cancel_rx = state.start_new_cancel_channel();

    let result = async {
        emit_progress(
            &app,
            FetchProgressEvent {
                phase: FetchPhase::Cloud,
                message: msgs.cloud_window_opened.to_string(),
                pool_id: None,
                pool_index: None,
                pool_total: None,
            },
        );

        let profile_dir = state.storage.base_dir().join("cloud-wuwa-profile");
        let url = cloud_capture::capture_convene_url_from_cloud(
            &app,
            profile_dir,
            locale,
            &mut cancel_rx,
        )
        .await?;

        run_wuwa_sync_with_url(&app, &state, &url, cancel_rx).await
    }
    .await;

    state.clear_cancel_channel();
    result
}

#[tauri::command]
async fn fetch_from_saved_url(
    uid: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<FetchResult, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let saved = state
        .storage
        .get_account_url(&uid)?
        .ok_or_else(|| msgs.no_saved_url.to_string())?;

    let cancel_rx = state.start_new_cancel_channel();
    let result = run_wuwa_sync_with_url(&app, &state, &saved, cancel_rx).await;
    state.clear_cancel_channel();
    result
}

#[tauri::command]
fn cancel_fetch(state: State<'_, AppState>) {
    state.cancel_active();
}

#[tauri::command]
async fn export_excel(
    uid: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ExportFileResponse>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let account = state
        .storage
        .load_account(&uid)?
        .ok_or_else(|| msgs.account_not_found.to_string())?;

    let default_name = format!(
        "{}_{}_{}.xlsx",
        excel_strings(locale).file_prefix,
        uid,
        file_timestamp()
    );

    let (tx, rx) = oneshot::channel();
    let mut builder = app
        .dialog()
        .file()
        .set_title(msgs.save_excel_title)
        .set_file_name(&default_name)
        .add_filter("Excel Workbook", &["xlsx"]);
    if let Ok(dl) = app.path().download_dir() {
        builder = builder.set_directory(dl);
    }
    builder.save_file(move |picked| {
        let _ = tx.send(picked);
    });

    let Some(target) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let target_path = target.into_path().map_err(|e| e.to_string())?;

    let bytes = tokio::task::spawn_blocking(move || create_excel_buffer(&account, locale))
        .await
        .map_err(|e| e.to_string())??;

    tokio::fs::write(&target_path, bytes)
        .await
        .map_err(|e| e.to_string())?;

    Ok(Some(ExportFileResponse {
        file_path: target_path.to_string_lossy().into_owned(),
    }))
}

#[tauri::command]
async fn export_native_json(
    uid: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ExportFileResponse>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let account = state
        .storage
        .load_account(&uid)?
        .ok_or_else(|| msgs.account_not_found.to_string())?;

    let default_name = format!("wuwa-gacha-{uid}-{}.json", file_timestamp());
    let (tx, rx) = oneshot::channel();
    let mut builder = app
        .dialog()
        .file()
        .set_title(msgs.save_json_title)
        .set_file_name(&default_name)
        .add_filter("JSON", &["json"]);
    if let Ok(dl) = app.path().download_dir() {
        builder = builder.set_directory(dl);
    }
    builder.save_file(move |picked| {
        let _ = tx.send(picked);
    });

    let Some(target) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let target_path = target.into_path().map_err(|e| e.to_string())?;

    let bundle =
        create_native_backup_bundle(vec![account], &app.package_info().version.to_string());
    let json = serde_json::to_string_pretty(&bundle).map_err(|e| e.to_string())?;
    tokio::fs::write(&target_path, json)
        .await
        .map_err(|e| e.to_string())?;

    Ok(Some(ExportFileResponse {
        file_path: target_path.to_string_lossy().into_owned(),
    }))
}

#[tauri::command]
async fn export_wuwa_tracker_json(
    uid: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ExportFileResponse>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let account = state
        .storage
        .load_account(&uid)?
        .ok_or_else(|| msgs.account_not_found.to_string())?;

    let default_name = format!("wuwatracker-pulls-{uid}-{}.json", file_timestamp());
    let (tx, rx) = oneshot::channel();
    let mut builder = app
        .dialog()
        .file()
        .set_title(msgs.save_json_title)
        .set_file_name(&default_name)
        .add_filter("JSON", &["json"]);
    if let Ok(dl) = app.path().download_dir() {
        builder = builder.set_directory(dl);
    }
    builder.save_file(move |picked| {
        let _ = tx.send(picked);
    });

    let Some(target) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let target_path = target.into_path().map_err(|e| e.to_string())?;

    let json = create_wuwa_tracker_export_json(&account, locale)?;
    tokio::fs::write(&target_path, json)
        .await
        .map_err(|e| e.to_string())?;

    Ok(Some(ExportFileResponse {
        file_path: target_path.to_string_lossy().into_owned(),
    }))
}

#[tauri::command]
async fn import_json_file(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ImportResult>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .set_title(msgs.import_json_title)
        .add_filter("JSON", &["json"])
        .pick_file(move |picked| {
            let _ = tx.send(picked);
        });

    let Some(target) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let target_path = target.into_path().map_err(|e| e.to_string())?;
    let raw = tokio::fs::read_to_string(&target_path)
        .await
        .map_err(|e| e.to_string())?;
    let res = import_json_string_into_storage(&raw, &state.storage, locale)?;
    let _ = state
        .storage
        .sync_to_folder_if_configured(&app.package_info().version.to_string(), locale);
    Ok(Some(res))
}

#[tauri::command]
async fn import_json_path(
    file_path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ImportResult, String> {
    let locale = current_locale(&state.storage);
    let raw = tokio::fs::read_to_string(&file_path)
        .await
        .map_err(|e| e.to_string())?;
    let res = import_json_string_into_storage(&raw, &state.storage, locale)?;
    let _ = state
        .storage
        .sync_to_folder_if_configured(&app.package_info().version.to_string(), locale);
    Ok(res)
}

#[tauri::command]
fn open_data_folder(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.storage.ensure_initialized()?;
    let path_str = state.storage.base_dir().to_string_lossy().into_owned();
    app.opener()
        .open_path(path_str, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_sync_folder(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<AppConfig>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .set_title(msgs.pick_sync_folder_title)
        .pick_folder(move |picked| {
            let _ = tx.send(picked);
        });

    let Some(target) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let target_path = target.into_path().map_err(|e| e.to_string())?;
    let path_str = target_path.to_string_lossy().into_owned();
    let cfg = state.storage.set_sync_folder(Some(path_str), locale)?;
    if !state.storage.list_accounts()?.is_empty() {
        let _ = state
            .storage
            .sync_to_folder_if_configured(&app.package_info().version.to_string(), locale);
        return Ok(Some(state.storage.load_config()?));
    }
    Ok(Some(cfg))
}

#[tauri::command]
fn clear_sync_folder(state: State<'_, AppState>) -> Result<AppConfig, String> {
    let locale = current_locale(&state.storage);
    state.storage.set_sync_folder(None, locale)
}

#[tauri::command]
fn sync_folder_backup_now(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SyncBackupResult, String> {
    let locale = current_locale(&state.storage);
    state
        .storage
        .sync_to_folder(&app.package_info().version.to_string(), locale)
}

#[tauri::command]
fn merge_from_sync_folder(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<SyncMergeResponse, String> {
    let locale = current_locale(&state.storage);
    let merge = state.storage.merge_from_sync_folder(locale)?;
    if merge.added_count > 0 {
        let _ = state
            .storage
            .sync_to_folder_if_configured(&app.package_info().version.to_string(), locale);
    }
    let config = state.storage.load_config()?;
    let accounts = state.storage.list_accounts()?;
    let backups = state.storage.list_backups()?;
    let active_uid = config
        .current_uid
        .clone()
        .or_else(|| accounts.first().map(|a| a.uid.clone()));
    let active_account = match active_uid {
        Some(uid) => state.storage.load_account(&uid)?,
        None => None,
    };
    Ok(SyncMergeResponse {
        merge,
        accounts,
        active_account,
        backups,
        config,
    })
}

#[tauri::command]
fn open_sync_folder(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let cfg = state.storage.load_config()?;
    let dir = cfg
        .sync_folder_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| msgs.sync_folder_not_configured.to_string())?
        .to_string();
    if !std::path::Path::new(&dir).is_dir() {
        return Err(msgs.sync_folder_missing.to_string());
    }
    app.opener()
        .open_path(dir, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_item_icons(
    items: Vec<IconLookupItem>,
    state: State<'_, AppState>,
) -> Result<BTreeMap<i64, String>, String> {
    Ok(state.icon_cache.get_item_icons(&items).await)
}

#[tauri::command]
fn get_convene_metadata(state: State<'_, AppState>) -> Result<MetadataLoadResult, String> {
    let (metadata, origin) = state.metadata_store.load_best()?;
    Ok(MetadataLoadResult {
        metadata,
        origin,
        updated: false,
    })
}

#[tauri::command]
async fn refresh_convene_metadata(
    force: Option<bool>,
    state: State<'_, AppState>,
) -> Result<MetadataLoadResult, String> {
    state
        .metadata_store
        .refresh_online(force.unwrap_or(false))
        .await
}

#[tauri::command]
async fn save_share_image(
    png_base64: String,
    default_name: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ExportFileResponse>, String> {
    let locale = current_locale(&state.storage);
    let msgs = backend_messages(locale);
    let encoded = png_base64
        .trim()
        .strip_prefix("data:image/png;base64,")
        .unwrap_or(png_base64.trim());
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|_| msgs.invalid_image_data.to_string())?;
    if bytes.len() < 8 || &bytes[0..8] != b"\x89PNG\r\n\x1a\n" {
        return Err(msgs.invalid_image_data.to_string());
    }

    let safe_name = if default_name.trim().is_empty() {
        format!("wuwa-share-{}.png", file_timestamp())
    } else if default_name.ends_with(".png") {
        default_name
    } else {
        format!("{default_name}.png")
    };

    let (tx, rx) = oneshot::channel();
    let mut builder = app
        .dialog()
        .file()
        .set_title(msgs.save_image_title)
        .set_file_name(&safe_name)
        .add_filter("PNG Image", &["png"]);
    if let Ok(dl) = app.path().download_dir() {
        builder = builder.set_directory(dl);
    }
    builder.save_file(move |picked| {
        let _ = tx.send(picked);
    });

    let Some(target) = rx.await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let target_path = target.into_path().map_err(|e| e.to_string())?;

    tokio::fs::write(&target_path, bytes)
        .await
        .map_err(|e| e.to_string())?;

    Ok(Some(ExportFileResponse {
        file_path: target_path.to_string_lossy().into_owned(),
    }))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("wuwa-gacha-export"))
                .join("wuwa-gacha-data");
            let icon_cache = IconCache::new(&data_dir);
            let metadata_store = MetadataStore::new(&data_dir);
            let storage = LocalStorage::new(data_dir);
            let _ = storage.ensure_initialized();
            app.manage(AppState {
                storage,
                icon_cache,
                metadata_store,
                cancel_tx: Mutex::new(None),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_initial_state,
            update_settings,
            select_account,
            set_account_alias,
            delete_account,
            list_backups,
            create_manual_backup,
            restore_backup,
            delete_backup,
            detect_logs,
            pick_log_file,
            fetch_from_log,
            fetch_from_url,
            fetch_from_cloud,
            fetch_from_saved_url,
            cancel_fetch,
            export_excel,
            export_native_json,
            export_wuwa_tracker_json,
            save_share_image,
            import_json_file,
            import_json_path,
            open_data_folder,
            pick_sync_folder,
            clear_sync_folder,
            sync_folder_backup_now,
            merge_from_sync_folder,
            open_sync_folder,
            get_item_icons,
            get_convene_metadata,
            refresh_convene_metadata,
        ])
        .run(tauri::generate_context!())
        .expect("error while running WuWa Gacha Export");
}
