use std::collections::hash_map::RandomState;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use chrono::{DateTime, NaiveDateTime, SecondsFormat, Utc};

use crate::i18n::{backend_messages, detect_system_locale};
use crate::types::{
    AccountData, AccountSummary, AppConfig, BackupEntry, BackupKind, LocaleCode, SettingsPatch,
    SyncBackupResult, SyncMergeResult, ThemeMode,
};

const MAX_BACKUPS_PER_BUCKET: usize = 20;
const ATOMIC_WRITE_MAX_RETRIES: u32 = 4;

#[derive(Debug, Clone)]
pub struct LocalStorage {
    base_dir: PathBuf,
}

fn sanitize_uid(uid: &str) -> String {
    uid.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
}

fn is_retryable_fs_error(err: &std::io::Error) -> bool {
    matches!(
        err.kind(),
        ErrorKind::PermissionDenied | ErrorKind::WouldBlock | ErrorKind::Interrupted
    ) || matches!(err.raw_os_error(), Some(5 | 16 | 32 | 33))
}

/// Atomically writes `contents` to `path` via a unique sibling `.tmp` file and retries
/// transient rename contention (such as Windows OneDrive/antivirus brief read locks).
pub fn write_file_atomic_with_retry(path: &Path, contents: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("data");
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_name = format!(".{file_name}.{}-{nanos}.tmp", std::process::id());
    let tmp_path = path.with_file_name(tmp_name);

    fs::write(&tmp_path, contents).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        e.to_string()
    })?;

    for attempt in 0..=ATOMIC_WRITE_MAX_RETRIES {
        match fs::rename(&tmp_path, path) {
            Ok(()) => return Ok(()),
            Err(err) if attempt < ATOMIC_WRITE_MAX_RETRIES && is_retryable_fs_error(&err) => {
                thread::sleep(Duration::from_millis(40 * u64::from(attempt + 1)));
            }
            Err(err) => {
                let _ = fs::remove_file(&tmp_path);
                return Err(err.to_string());
            }
        }
    }

    let _ = fs::remove_file(&tmp_path);
    Err("Failed to atomically replace file".to_string())
}

fn generate_device_id() -> String {
    let raw_host = std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| std::env::consts::OS.to_string());
    let host_slug: String = raw_host
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .take(16)
        .collect::<String>()
        .to_ascii_lowercase();
    let prefix = if host_slug.is_empty() {
        "device".to_string()
    } else {
        host_slug
    };

    let mut hasher = RandomState::new().build_hasher();
    hasher.write_u32(std::process::id());
    if let Ok(dur) = SystemTime::now().duration_since(UNIX_EPOCH) {
        hasher.write_u128(dur.as_nanos());
    }
    let suffix = hasher.finish() & 0x00ff_ffff;
    format!("{prefix}-{suffix:06x}")
}

fn default_app_config() -> AppConfig {
    AppConfig {
        locale: detect_system_locale(),
        theme: ThemeMode::Light,
        hide_uid: false,
        current_uid: None,
        saved_log_paths: Vec::new(),
        saved_urls: BTreeMap::new(),
        account_aliases: BTreeMap::new(),
        sync_folder_dir: None,
        device_id: None,
        last_sync_at: None,
    }
}

fn is_safe_backup_filename(filename: &str) -> bool {
    !filename.is_empty()
        && filename.ends_with(".json")
        && !filename.contains('/')
        && !filename.contains('\\')
        && !filename.contains("..")
}

fn count_account_records(acc: &AccountData) -> (usize, usize) {
    let mut total_pulls = 0usize;
    let mut five_star_count = 0usize;
    for records in acc.pools.values() {
        total_pulls += records.len();
        five_star_count += records.iter().filter(|r| r.quality_level >= 5).count();
    }
    (total_pulls, five_star_count)
}

fn parse_backup_kind_and_stamp(filename: &str) -> (BackupKind, Option<String>) {
    let stem = filename.trim_end_matches(".json");
    let (kind, rest) = if let Some(r) = stem.strip_prefix("manual-") {
        (BackupKind::Manual, r)
    } else if let Some(r) = stem.strip_prefix("deleted-") {
        (BackupKind::Deleted, r)
    } else if let Some(r) = stem.strip_prefix("auto-") {
        (BackupKind::Auto, r)
    } else {
        (BackupKind::Auto, stem)
    };

    let stamp = rest.rsplit_once('-').map(|(_, ts)| ts);
    let iso = stamp.and_then(|ts| {
        NaiveDateTime::parse_from_str(ts, "%Y%m%dT%H%M%S%.fZ")
            .or_else(|_| NaiveDateTime::parse_from_str(ts, "%Y%m%dT%H%M%SZ"))
            .ok()
            .map(|dt| {
                DateTime::<Utc>::from_naive_utc_and_offset(dt, Utc)
                    .to_rfc3339_opts(SecondsFormat::Secs, true)
            })
    });

    (kind, iso)
}

impl LocalStorage {
    pub fn new(base_dir: impl Into<PathBuf>) -> Self {
        Self {
            base_dir: base_dir.into(),
        }
    }

    pub fn base_dir(&self) -> &Path {
        &self.base_dir
    }

    pub fn ensure_initialized(&self) -> Result<(), String> {
        fs::create_dir_all(self.accounts_dir()).map_err(|e| e.to_string())?;
        fs::create_dir_all(self.backups_dir()).map_err(|e| e.to_string())?;
        Ok(())
    }

    fn config_path(&self) -> PathBuf {
        self.base_dir.join("config.json")
    }

    fn accounts_dir(&self) -> PathBuf {
        self.base_dir.join("accounts").join("wuwa")
    }

    fn backups_dir(&self) -> PathBuf {
        self.base_dir.join("backups").join("wuwa")
    }

    fn account_path(&self, uid: &str) -> PathBuf {
        let safe_uid = sanitize_uid(uid);
        self.accounts_dir().join(format!("{safe_uid}.json"))
    }

    pub fn load_config(&self) -> Result<AppConfig, String> {
        self.ensure_initialized()?;
        let path = self.config_path();
        if !path.exists() {
            let cfg = default_app_config();
            self.save_config(&cfg)?;
            return Ok(cfg);
        }

        let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        match serde_json::from_str::<AppConfig>(&raw) {
            Ok(cfg) => Ok(cfg),
            Err(_) => {
                // Graceful recovery if an older v1 config format exists on disk
                let cfg = default_app_config();
                self.save_config(&cfg)?;
                Ok(cfg)
            }
        }
    }

    pub fn save_config(&self, config: &AppConfig) -> Result<(), String> {
        self.ensure_initialized()?;
        let json = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
        write_file_atomic_with_retry(&self.config_path(), json.as_bytes())
    }

    pub fn update_settings(&self, patch: SettingsPatch) -> Result<AppConfig, String> {
        let mut cfg = self.load_config()?;
        if let Some(locale) = patch.locale {
            cfg.locale = locale;
        }
        if let Some(theme) = patch.theme {
            cfg.theme = theme;
        }
        if let Some(hide_uid) = patch.hide_uid {
            cfg.hide_uid = hide_uid;
        }
        self.save_config(&cfg)?;
        Ok(cfg)
    }

    pub fn set_current_uid(&self, uid: Option<String>) -> Result<AppConfig, String> {
        let mut cfg = self.load_config()?;
        cfg.current_uid = uid;
        self.save_config(&cfg)?;
        Ok(cfg)
    }

    pub fn set_account_alias(&self, uid: &str, alias: Option<String>) -> Result<AppConfig, String> {
        let mut cfg = self.load_config()?;
        match alias.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(clean) => {
                cfg.account_aliases
                    .insert(uid.to_string(), clean.chars().take(32).collect());
            }
            None => {
                cfg.account_aliases.remove(uid);
            }
        }
        self.save_config(&cfg)?;
        Ok(cfg)
    }

    pub fn remember_log_path(&self, log_path: &str) -> Result<(), String> {
        let trimmed = log_path.trim();
        if trimmed.is_empty() {
            return Ok(());
        }
        let mut cfg = self.load_config()?;
        cfg.saved_log_paths.retain(|p| p != trimmed);
        cfg.saved_log_paths.insert(0, trimmed.to_string());
        cfg.saved_log_paths.truncate(8);
        self.save_config(&cfg)
    }

    pub fn save_account_url(&self, uid: &str, raw_url: &str) -> Result<(), String> {
        let mut cfg = self.load_config()?;
        cfg.saved_urls.insert(uid.to_string(), raw_url.to_string());
        self.save_config(&cfg)
    }

    pub fn get_account_url(&self, uid: &str) -> Result<Option<String>, String> {
        let cfg = self.load_config()?;
        Ok(cfg.saved_urls.get(uid).cloned())
    }

    pub fn load_account(&self, uid: &str) -> Result<Option<AccountData>, String> {
        let path = self.account_path(uid);
        if !path.exists() {
            return Ok(None);
        }
        let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let acc = serde_json::from_str::<AccountData>(&raw).map_err(|e| e.to_string())?;
        Ok(Some(acc))
    }

    fn write_backup_snapshot(
        &self,
        uid: &str,
        kind: BackupKind,
        src: &Path,
    ) -> Result<PathBuf, String> {
        self.ensure_initialized()?;
        let safe_uid = sanitize_uid(uid);
        let prefix = match kind {
            BackupKind::Auto => "auto",
            BackupKind::Manual => "manual",
            BackupKind::Deleted => "deleted",
        };
        let ts = Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
        let backup_name = format!("{prefix}-{safe_uid}-{ts}.json");
        let dst = self.backups_dir().join(&backup_name);
        fs::copy(src, &dst).map_err(|e| e.to_string())?;
        self.prune_backups(&format!("{prefix}-{safe_uid}-"))?;
        Ok(dst)
    }

    fn prune_backups(&self, prefix: &str) -> Result<(), String> {
        let mut files: Vec<PathBuf> = fs::read_dir(self.backups_dir())
            .map_err(|e| e.to_string())?
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.starts_with(prefix) && n.ends_with(".json"))
            })
            .collect();
        files.sort();
        while files.len() > MAX_BACKUPS_PER_BUCKET {
            let oldest = files.remove(0);
            let _ = fs::remove_file(oldest);
        }
        Ok(())
    }

    pub fn save_account(&self, account: &AccountData) -> Result<(), String> {
        self.ensure_initialized()?;
        let path = self.account_path(&account.uid);
        if path.exists() {
            let _ = self.write_backup_snapshot(&account.uid, BackupKind::Auto, &path);
        }
        let json = serde_json::to_string_pretty(account).map_err(|e| e.to_string())?;
        write_file_atomic_with_retry(&path, json.as_bytes())?;
        self.set_current_uid(Some(account.uid.clone()))?;
        Ok(())
    }

    pub fn load_all_accounts(&self) -> Result<Vec<AccountData>, String> {
        self.ensure_initialized()?;
        let mut accounts = Vec::new();
        let entries = fs::read_dir(self.accounts_dir()).map_err(|e| e.to_string())?;
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            let Ok(raw) = fs::read_to_string(&path) else {
                continue;
            };
            if let Ok(acc) = serde_json::from_str::<AccountData>(&raw) {
                accounts.push(acc);
            }
        }
        accounts.sort_by(|a, b| a.uid.cmp(&b.uid));
        Ok(accounts)
    }

    pub fn sync_file_name(device_id: &str) -> String {
        let safe_id = sanitize_uid(device_id);
        if safe_id.is_empty() {
            "wuwa-sync-device.json".to_string()
        } else {
            format!("wuwa-sync-{safe_id}.json")
        }
    }

    fn ensure_device_id(cfg: &mut AppConfig) -> String {
        if let Some(existing) = cfg
            .device_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return existing.to_string();
        }
        let generated = generate_device_id();
        cfg.device_id = Some(generated.clone());
        generated
    }

    pub fn set_sync_folder(
        &self,
        dir: Option<String>,
        locale: LocaleCode,
    ) -> Result<AppConfig, String> {
        let mut cfg = self.load_config()?;
        match dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(clean) => {
                if !Path::new(clean).is_dir() {
                    return Err(backend_messages(locale).sync_folder_missing.to_string());
                }
                cfg.sync_folder_dir = Some(clean.to_string());
                Self::ensure_device_id(&mut cfg);
            }
            None => {
                cfg.sync_folder_dir = None;
                cfg.last_sync_at = None;
            }
        }
        self.save_config(&cfg)?;
        Ok(cfg)
    }

    /// Writes a compact per-device native backup JSON (`wuwa-sync-<deviceId>.json`) into the
    /// configured synced folder so multiple devices never overwrite each other.
    pub fn sync_to_folder(
        &self,
        app_version: &str,
        locale: LocaleCode,
    ) -> Result<SyncBackupResult, String> {
        let msgs = backend_messages(locale);
        let mut cfg = self.load_config()?;
        let dir = cfg
            .sync_folder_dir
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| msgs.sync_folder_not_configured.to_string())?
            .to_string();
        let dir_path = Path::new(&dir);
        if !dir_path.is_dir() {
            return Err(msgs.sync_folder_missing.to_string());
        }

        let device_id = Self::ensure_device_id(&mut cfg);
        let accounts = self.load_all_accounts()?;
        let account_count = accounts.len();
        let bundle = crate::json_export::create_native_backup_bundle(accounts, app_version);
        let synced_at = bundle.exported_at.clone();
        let payload = serde_json::to_vec(&bundle).map_err(|e| e.to_string())?;
        let target_path = dir_path.join(Self::sync_file_name(&device_id));
        write_file_atomic_with_retry(&target_path, &payload)?;

        cfg.last_sync_at = Some(synced_at.clone());
        self.save_config(&cfg)?;

        Ok(SyncBackupResult {
            file_path: target_path.to_string_lossy().into_owned(),
            synced_at,
            account_count,
            size_bytes: payload.len() as u64,
        })
    }

    /// Best-effort sync used after fetch, import, or restore when a synced folder is configured.
    pub fn sync_to_folder_if_configured(
        &self,
        app_version: &str,
        locale: LocaleCode,
    ) -> Option<SyncBackupResult> {
        let cfg = self.load_config().ok()?;
        cfg.sync_folder_dir
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())?;
        self.sync_to_folder(app_version, locale).ok()
    }

    /// Scans other devices' backup JSON files in the configured synced folder and merges them
    /// non-destructively into local storage, ignoring unrelated JSON files.
    pub fn merge_from_sync_folder(&self, locale: LocaleCode) -> Result<SyncMergeResult, String> {
        let msgs = backend_messages(locale);
        let cfg = self.load_config()?;
        let dir = cfg
            .sync_folder_dir
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| msgs.sync_folder_not_configured.to_string())?
            .to_string();
        let dir_path = Path::new(&dir);
        if !dir_path.is_dir() {
            return Err(msgs.sync_folder_missing.to_string());
        }

        let previous_uid = cfg.current_uid.clone();
        let own_filename = cfg.device_id.as_deref().map(Self::sync_file_name);

        let mut candidate_files: Vec<PathBuf> = fs::read_dir(dir_path)
            .map_err(|e| e.to_string())?
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                if !p.is_file() {
                    return false;
                }
                let Some(name) = p.file_name().and_then(|n| n.to_str()) else {
                    return false;
                };
                if !name.ends_with(".json") {
                    return false;
                }
                own_filename.as_deref() != Some(name)
            })
            .collect();
        candidate_files.sort();

        let mut files_scanned = 0usize;
        let mut files_merged = 0usize;
        let mut imported_uids_set = BTreeSet::new();
        let mut added_count = 0usize;
        let mut duplicate_count = 0usize;

        for file_path in candidate_files {
            files_scanned += 1;
            let Ok(raw) = fs::read_to_string(&file_path) else {
                continue;
            };
            if let Ok(res) = crate::json_export::import_json_string_into_storage(&raw, self, locale)
            {
                files_merged += 1;
                added_count += res.added_count;
                duplicate_count += res.duplicate_count;
                for uid in res.imported_uids {
                    imported_uids_set.insert(uid);
                }
            }
        }

        if let Some(prev) = previous_uid
            && self.account_path(&prev).exists()
        {
            let _ = self.set_current_uid(Some(prev));
        }

        Ok(SyncMergeResult {
            files_scanned,
            files_merged,
            imported_uids: imported_uids_set.into_iter().collect(),
            added_count,
            duplicate_count,
        })
    }

    pub fn create_manual_backup(&self, uid: &str) -> Result<BackupEntry, String> {
        let src = self.account_path(uid);
        if !src.exists() {
            return Err(format!("Account {uid} not found"));
        }
        let dst = self.write_backup_snapshot(uid, BackupKind::Manual, &src)?;
        self.parse_backup_entry(&dst)
            .ok_or_else(|| "Failed to read newly created backup".to_string())
    }

    fn parse_backup_entry(&self, path: &Path) -> Option<BackupEntry> {
        let filename = path.file_name()?.to_str()?.to_string();
        if !filename.ends_with(".json") {
            return None;
        }
        let meta = fs::metadata(path).ok()?;
        let raw = fs::read_to_string(path).ok()?;
        let acc = serde_json::from_str::<AccountData>(&raw).ok()?;
        let (total_pulls, five_star_count) = count_account_records(&acc);
        let (kind, parsed_iso) = parse_backup_kind_and_stamp(&filename);
        let created_at = parsed_iso.unwrap_or_else(|| {
            meta.modified()
                .ok()
                .map(|m| DateTime::<Utc>::from(m).to_rfc3339_opts(SecondsFormat::Secs, true))
                .unwrap_or_else(|| acc.updated_at.clone())
        });
        Some(BackupEntry {
            filename,
            uid: acc.uid,
            server_region: acc.server_region,
            kind,
            created_at,
            size_bytes: meta.len(),
            total_pulls,
            five_star_count,
        })
    }

    pub fn list_backups(&self) -> Result<Vec<BackupEntry>, String> {
        self.ensure_initialized()?;
        let mut entries = Vec::new();
        for entry in fs::read_dir(self.backups_dir())
            .map_err(|e| e.to_string())?
            .flatten()
        {
            let path = entry.path();
            if let Some(parsed) = self.parse_backup_entry(&path) {
                entries.push(parsed);
            }
        }
        entries.sort_by(|a, b| {
            b.created_at
                .cmp(&a.created_at)
                .then_with(|| b.filename.cmp(&a.filename))
        });
        Ok(entries)
    }

    pub fn restore_backup(&self, filename: &str) -> Result<AccountData, String> {
        self.ensure_initialized()?;
        if !is_safe_backup_filename(filename) {
            return Err("Invalid backup filename".to_string());
        }
        let path = self.backups_dir().join(filename);
        if !path.exists() {
            return Err("Backup file not found".to_string());
        }
        let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let acc = serde_json::from_str::<AccountData>(&raw).map_err(|e| e.to_string())?;
        if acc.uid.trim().is_empty() {
            return Err("Backup file is missing UID".to_string());
        }
        // `save_account` automatically creates a pre-restore auto-backup if this UID exists.
        self.save_account(&acc)?;
        Ok(acc)
    }

    pub fn delete_backup(&self, filename: &str) -> Result<(), String> {
        self.ensure_initialized()?;
        if !is_safe_backup_filename(filename) {
            return Err("Invalid backup filename".to_string());
        }
        let path = self.backups_dir().join(filename);
        if path.exists() {
            fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn list_accounts(&self) -> Result<Vec<AccountSummary>, String> {
        self.ensure_initialized()?;
        let cfg = self.load_config()?;
        let mut summaries = Vec::new();
        let entries = fs::read_dir(self.accounts_dir()).map_err(|e| e.to_string())?;
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            let Ok(raw) = fs::read_to_string(&path) else {
                continue;
            };
            let Ok(acc) = serde_json::from_str::<AccountData>(&raw) else {
                continue;
            };

            let (total_pulls, five_star_count) = count_account_records(&acc);
            let alias = cfg
                .account_aliases
                .get(&acc.uid)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            summaries.push(AccountSummary {
                game_id: acc.game_id,
                uid: acc.uid,
                alias,
                server_region: acc.server_region,
                total_pulls,
                five_star_count,
                updated_at: acc.updated_at,
            });
        }

        summaries.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(summaries)
    }

    pub fn delete_account(&self, uid: &str) -> Result<(), String> {
        self.ensure_initialized()?;
        let src = self.account_path(uid);
        if src.exists() {
            let _ = self.write_backup_snapshot(uid, BackupKind::Deleted, &src);
            fs::remove_file(&src).map_err(|e| e.to_string())?;
        }

        let mut cfg = self.load_config()?;
        cfg.saved_urls.remove(uid);
        if cfg.current_uid.as_deref() == Some(uid) {
            let remaining = self.list_accounts()?;
            cfg.current_uid = remaining.first().map(|a| a.uid.clone());
        }
        self.save_config(&cfg)?;
        Ok(())
    }
}
