use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use chrono::{DateTime, NaiveDateTime, SecondsFormat, Utc};

use crate::i18n::detect_system_locale;
use crate::types::{
    AccountData, AccountSummary, AppConfig, BackupEntry, BackupKind, SettingsPatch, ThemeMode,
};

const MAX_BACKUPS_PER_BUCKET: usize = 20;

#[derive(Debug, Clone)]
pub struct LocalStorage {
    base_dir: PathBuf,
}

fn sanitize_uid(uid: &str) -> String {
    uid.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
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
            let cfg = AppConfig {
                locale: detect_system_locale(),
                theme: ThemeMode::Light,
                current_uid: None,
                saved_log_paths: Vec::new(),
                saved_urls: BTreeMap::new(),
                account_aliases: BTreeMap::new(),
            };
            self.save_config(&cfg)?;
            return Ok(cfg);
        }

        let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        match serde_json::from_str::<AppConfig>(&raw) {
            Ok(cfg) => Ok(cfg),
            Err(_) => {
                // Graceful recovery if an older v1 config format exists on disk
                let cfg = AppConfig {
                    locale: detect_system_locale(),
                    theme: ThemeMode::Light,
                    current_uid: None,
                    saved_log_paths: Vec::new(),
                    saved_urls: BTreeMap::new(),
                    account_aliases: BTreeMap::new(),
                };
                self.save_config(&cfg)?;
                Ok(cfg)
            }
        }
    }

    pub fn save_config(&self, config: &AppConfig) -> Result<(), String> {
        self.ensure_initialized()?;
        let json = serde_json::to_string_pretty(config).map_err(|e| e.to_string())?;
        fs::write(self.config_path(), json).map_err(|e| e.to_string())
    }

    pub fn update_settings(&self, patch: SettingsPatch) -> Result<AppConfig, String> {
        let mut cfg = self.load_config()?;
        if let Some(locale) = patch.locale {
            cfg.locale = locale;
        }
        if let Some(theme) = patch.theme {
            cfg.theme = theme;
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
        let tmp = path.with_extension("json.tmp");
        fs::write(&tmp, json).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
        self.set_current_uid(Some(account.uid.clone()))?;
        Ok(())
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
