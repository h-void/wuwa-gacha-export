use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;

use crate::i18n::detect_system_locale;
use crate::types::{AccountData, AccountSummary, AppConfig, SettingsPatch, ThemeMode};

#[derive(Debug, Clone)]
pub struct LocalStorage {
    base_dir: PathBuf,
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
        let safe_uid: String = uid
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
            .collect();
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
        cfg.saved_urls
            .insert(uid.to_string(), raw_url.to_string());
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

    pub fn save_account(&self, account: &AccountData) -> Result<(), String> {
        self.ensure_initialized()?;
        let path = self.account_path(&account.uid);
        let json = serde_json::to_string_pretty(account).map_err(|e| e.to_string())?;
        fs::write(&path, json).map_err(|e| e.to_string())?;
        self.set_current_uid(Some(account.uid.clone()))?;
        Ok(())
    }

    pub fn list_accounts(&self) -> Result<Vec<AccountSummary>, String> {
        self.ensure_initialized()?;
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

            let mut total_pulls = 0usize;
            let mut five_star_count = 0usize;
            for records in acc.pools.values() {
                total_pulls += records.len();
                five_star_count += records.iter().filter(|r| r.quality_level >= 5).count();
            }

            summaries.push(AccountSummary {
                game_id: acc.game_id,
                uid: acc.uid,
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
            let ts = Utc::now().format("%Y%m%dT%H%M%SZ");
            let backup_name = format!("deleted-{uid}-{ts}.json");
            let dst = self.backups_dir().join(backup_name);
            let _ = fs::copy(&src, &dst);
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
