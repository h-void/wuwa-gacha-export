use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
pub enum LocaleCode {
    #[default]
    #[serde(rename = "zh-CN")]
    ZhCn,
    #[serde(rename = "zh-TW")]
    ZhTw,
    #[serde(rename = "en-US")]
    EnUs,
    #[serde(rename = "ja-JP")]
    JaJp,
    #[serde(rename = "ko-KR")]
    KoKr,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    #[default]
    Light,
    Dark,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ServerRegion {
    Cn,
    Global,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalizedText {
    #[serde(rename = "zh-CN")]
    pub zh_cn: String,
    #[serde(rename = "zh-TW")]
    pub zh_tw: String,
    #[serde(rename = "en-US")]
    pub en_us: String,
    #[serde(rename = "ja-JP")]
    pub ja_jp: String,
    #[serde(rename = "ko-KR")]
    pub ko_kr: String,
}

impl LocalizedText {
    pub fn new(
        zh_cn: impl Into<String>,
        zh_tw: impl Into<String>,
        en_us: impl Into<String>,
        ja_jp: impl Into<String>,
        ko_kr: impl Into<String>,
    ) -> Self {
        Self {
            zh_cn: zh_cn.into(),
            zh_tw: zh_tw.into(),
            en_us: en_us.into(),
            ja_jp: ja_jp.into(),
            ko_kr: ko_kr.into(),
        }
    }

    pub fn get(&self, locale: LocaleCode) -> &str {
        match locale {
            LocaleCode::ZhCn => &self.zh_cn,
            LocaleCode::ZhTw => &self.zh_tw,
            LocaleCode::EnUs => &self.en_us,
            LocaleCode::JaJp => &self.ja_jp,
            LocaleCode::KoKr => &self.ko_kr,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PoolCategory {
    Featured,
    Standard,
    Beginner,
    NewVoyage,
    Collab,
    Reverb,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PoolConfig {
    pub id: String,
    pub numeric_id: u32,
    pub names: LocalizedText,
    pub short_names: LocalizedText,
    pub hard_pity5: u32,
    pub soft_pity5_start: u32,
    pub hard_pity4: u32,
    pub has_fifty_fifty: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_weapon_guaranteed_up: Option<bool>,
    pub category: PoolCategory,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GachaRecord {
    pub card_pool_type: String,
    pub resource_id: i64,
    pub quality_level: u8,
    pub resource_type: String,
    pub name: String,
    #[serde(default = "default_count")]
    pub count: u32,
    pub time: String,
}

fn default_count() -> u32 {
    1
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConveneCredential {
    pub player_id: String,
    pub server_id: String,
    pub record_id: String,
    pub card_pool_id: String,
    pub language_code: String,
    pub server_region: ServerRegion,
    pub raw_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountData {
    pub schema_version: u32,
    pub game_id: String,
    pub uid: String,
    pub server_region: ServerRegion,
    pub lang: String,
    pub updated_at: String,
    pub pools: BTreeMap<String, Vec<GachaRecord>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountSummary {
    pub game_id: String,
    pub uid: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
    pub server_region: ServerRegion,
    pub total_pulls: usize,
    pub five_star_count: usize,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub locale: LocaleCode,
    pub theme: ThemeMode,
    #[serde(default)]
    pub hide_uid: bool,
    #[serde(default)]
    pub current_uid: Option<String>,
    #[serde(default)]
    pub saved_log_paths: Vec<String>,
    #[serde(default)]
    pub saved_urls: BTreeMap<String, String>,
    #[serde(default)]
    pub account_aliases: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sync_folder_dir: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub device_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_sync_at: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LogSource {
    Process,
    Registry,
    Common,
    Macos,
    Setting,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedLogLocation {
    pub path: String,
    pub source: LogSource,
    pub mtime_ms: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FetchPhase {
    Locating,
    Decoding,
    Cloud,
    Fetching,
    Merging,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchProgressEvent {
    pub phase: FetchPhase,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pool_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pool_index: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pool_total: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchResult {
    pub account: AccountData,
    pub added_count: usize,
    pub total_count: usize,
    pub has_gap_pools: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ImportFormat {
    #[serde(rename = "native")]
    Native,
    #[serde(rename = "wuwa-tracker")]
    WuwaTracker,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub format: ImportFormat,
    pub imported_uids: Vec<String>,
    pub added_count: usize,
    pub duplicate_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeBackupBundle {
    pub schema: String,
    pub exported_at: String,
    pub app_version: String,
    pub accounts: Vec<AccountData>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FiftyFiftyOutcome {
    Won,
    Lost,
    Guaranteed,
    Na,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiveStarHit {
    pub name: String,
    pub resource_id: i64,
    pub resource_type: String,
    pub time: String,
    pub pulls_used: u32,
    pub outcome: FiftyFiftyOutcome,
    pub pool_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnotatedRecord {
    pub card_pool_type: String,
    pub resource_id: i64,
    pub quality_level: u8,
    pub resource_type: String,
    pub name: String,
    pub count: u32,
    pub time: String,
    pub total_index: usize,
    pub pity_index: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub outcome: Option<FiftyFiftyOutcome>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PityBucket {
    pub label: String,
    pub min: u32,
    pub max: u32,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PoolStats {
    pub pool_id: String,
    pub total_pulls: usize,
    pub currency_spent: usize,
    pub five_star_count: usize,
    pub four_star_count: usize,
    pub three_star_count: usize,
    pub five_star_rate: f64,
    pub four_star_rate: f64,
    pub pity5: u32,
    pub hard_pity5: u32,
    pub soft_pity5_start: u32,
    pub remaining_pity5: u32,
    pub pity4: u32,
    pub hard_pity4: u32,
    pub avg_pulls_per_five_star: Option<f64>,
    pub avg_pulls_per_limited_up: Option<f64>,
    pub has_fifty_fifty: bool,
    pub fifty_fifty_wins: usize,
    pub fifty_fifty_losses: usize,
    pub fifty_fifty_win_rate: Option<f64>,
    pub is_next_guaranteed: bool,
    pub first_time: Option<String>,
    pub last_time: Option<String>,
    pub five_star_history: Vec<FiveStarHit>,
    pub annotated_records: Vec<AnnotatedRecord>,
    pub pity_distribution: Vec<PityBucket>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyPull {
    pub month: String,
    pub count: usize,
    pub five_stars: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountOverviewStats {
    pub total_pulls: usize,
    pub currency_spent: usize,
    pub five_star_count: usize,
    pub four_star_count: usize,
    pub three_star_count: usize,
    pub avg_pulls_per_five_star: Option<f64>,
    pub limited_five_star_wins: usize,
    pub limited_five_star_losses: usize,
    pub limited_fifty_fifty_win_rate: Option<f64>,
    pub active_pool_count: usize,
    pub monthly_pulls: Vec<MonthlyPull>,
    pub pools: BTreeMap<String, PoolStats>,
    pub ordered_pool_ids: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BackupKind {
    Auto,
    Manual,
    Deleted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupEntry {
    pub filename: String,
    pub uid: String,
    pub server_region: ServerRegion,
    pub kind: BackupKind,
    pub created_at: String,
    pub size_bytes: u64,
    pub total_pulls: usize,
    pub five_star_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitialStatePayload {
    pub config: AppConfig,
    pub accounts: Vec<AccountSummary>,
    pub active_account: Option<AccountData>,
    #[serde(default)]
    pub backups: Vec<BackupEntry>,
    pub platform: String,
    pub app_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteAccountResponse {
    pub accounts: Vec<AccountSummary>,
    pub active_account: Option<AccountData>,
    #[serde(default)]
    pub backups: Vec<BackupEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreBackupResponse {
    pub restored_uid: String,
    pub accounts: Vec<AccountSummary>,
    pub active_account: Option<AccountData>,
    pub backups: Vec<BackupEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportFileResponse {
    pub file_path: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsPatch {
    pub locale: Option<LocaleCode>,
    pub theme: Option<ThemeMode>,
    pub hide_uid: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncBackupResult {
    pub file_path: String,
    pub synced_at: String,
    pub account_count: usize,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncMergeResult {
    pub files_scanned: usize,
    pub files_merged: usize,
    pub imported_uids: Vec<String>,
    pub added_count: usize,
    pub duplicate_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncMergeResponse {
    pub merge: SyncMergeResult,
    pub accounts: Vec<AccountSummary>,
    pub active_account: Option<AccountData>,
    pub backups: Vec<BackupEntry>,
    pub config: AppConfig,
}
