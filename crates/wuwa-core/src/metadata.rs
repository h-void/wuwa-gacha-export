use std::cmp::Ordering;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::Utc;
use reqwest::Client;
use serde::{Deserialize, Serialize};

use crate::config::{WUWA_STANDARD_FIVE_STAR_CHAR_IDS, wuwa_pools};
use crate::types::PoolConfig;

const BUNDLED_METADATA_JSON: &str = include_str!("../../../metadata/convene-metadata.json");

pub const DEFAULT_METADATA_URL: &str = "https://raw.githubusercontent.com/h-void/wuwa-gacha-export/main/metadata/convene-metadata.json";
pub const DEFAULT_METADATA_MIRROR_URL: &str =
    "https://cdn.jsdelivr.net/gh/h-void/wuwa-gacha-export@main/metadata/convene-metadata.json";

/// Refresh cached remote metadata at most once every 24 hours unless forced.
const METADATA_TTL_SECS: i64 = 24 * 3600;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MetadataOrigin {
    Bundled,
    LocalHotUpdate,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResonatorRef {
    pub zh: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zh_tw: Option<String>,
    pub en: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ja: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ko: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource_id: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawBannerPhase {
    pub id: String,
    pub version: String,
    pub phase: u32,
    pub kind: String,
    pub pool_ids: Vec<String>,
    pub start_date: String,
    pub end_date: String,
    pub featured_keys: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConveneMetadata {
    pub schema_version: u32,
    pub data_version: String,
    pub latest_game_version: String,
    #[serde(default)]
    pub standard_five_star_char_ids: Vec<i64>,
    #[serde(default)]
    pub extra_pools: Vec<PoolConfig>,
    pub resonators: BTreeMap<String, ResonatorRef>,
    pub phases: Vec<RawBannerPhase>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataLoadResult {
    pub metadata: ConveneMetadata,
    pub origin: MetadataOrigin,
    pub updated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct MetadataSyncState {
    fetched_at_unix: i64,
}

/// Compares dotted numeric data versions (e.g. `2026.11.23.1 > 2026.11.23`,
/// `2026.11.23.10 > 2026.11.23.2`).
pub fn compare_data_versions(a: &str, b: &str) -> Ordering {
    let parse = |s: &str| -> Vec<u32> {
        s.split('.')
            .map(|p| p.trim().parse::<u32>().unwrap_or(0))
            .collect()
    };
    let pa = parse(a);
    let pb = parse(b);
    let len = pa.len().max(pb.len());
    for i in 0..len {
        let va = pa.get(i).copied().unwrap_or(0);
        let vb = pb.get(i).copied().unwrap_or(0);
        if va != vb {
            return va.cmp(&vb);
        }
    }
    a.cmp(b)
}

/// Validates a parsed `ConveneMetadata` payload before accepting it from disk or network.
pub fn validate_convene_metadata(meta: &ConveneMetadata) -> Result<(), String> {
    if meta.schema_version != 1 {
        return Err(format!(
            "unsupported convene metadata schemaVersion: {}",
            meta.schema_version
        ));
    }
    if meta.data_version.trim().is_empty() {
        return Err("missing dataVersion in convene metadata".to_string());
    }
    if meta.standard_five_star_char_ids.len() < 5 {
        return Err("standardFiveStarCharIds must contain at least 5 IDs".to_string());
    }
    if meta.resonators.len() < 30 {
        return Err(format!(
            "resonators count unexpectedly small: {}",
            meta.resonators.len()
        ));
    }
    if meta.phases.len() < 40 {
        return Err(format!(
            "phases count unexpectedly small: {}",
            meta.phases.len()
        ));
    }
    Ok(())
}

fn is_candidate_newer(candidate: &ConveneMetadata, baseline: &ConveneMetadata) -> bool {
    match compare_data_versions(&candidate.data_version, &baseline.data_version) {
        Ordering::Greater => true,
        Ordering::Less => false,
        Ordering::Equal => {
            candidate.phases.len() > baseline.phases.len()
                || candidate.resonators.len() > baseline.resonators.len()
                || candidate.extra_pools.len() > baseline.extra_pools.len()
                || candidate.standard_five_star_char_ids.len()
                    > baseline.standard_five_star_char_ids.len()
        }
    }
}

/// Loads the compile-time bundled `metadata/convene-metadata.json` baseline.
pub fn load_bundled_metadata() -> Result<ConveneMetadata, String> {
    let parsed: ConveneMetadata =
        serde_json::from_str(BUNDLED_METADATA_JSON).map_err(|e| e.to_string())?;
    validate_convene_metadata(&parsed)?;
    Ok(parsed)
}

/// Disk-backed runtime hot-update cache for WuWa banner schedules, extra pools, and standard 5★ IDs.
#[derive(Debug, Clone)]
pub struct MetadataStore {
    cache_dir: PathBuf,
}

impl MetadataStore {
    pub fn new(base_data_dir: impl AsRef<Path>) -> Self {
        Self {
            cache_dir: base_data_dir.as_ref().join("metadata-cache"),
        }
    }

    fn metadata_path(&self) -> PathBuf {
        self.cache_dir.join("convene-metadata.json")
    }

    fn state_path(&self) -> PathBuf {
        self.cache_dir.join("sync-state.json")
    }

    fn load_sync_state(&self) -> MetadataSyncState {
        fs::read_to_string(self.state_path())
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default()
    }

    fn save_sync_state(&self, state: &MetadataSyncState) -> Result<(), String> {
        fs::create_dir_all(&self.cache_dir).map_err(|e| e.to_string())?;
        let text = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
        fs::write(self.state_path(), text).map_err(|e| e.to_string())
    }

    /// Loads the best valid metadata: prefers local hot-update whenever it is at least as new as
    /// the bundled baseline, falling back cleanly to bundled if missing, corrupt, or older.
    pub fn load_best(&self) -> Result<(ConveneMetadata, MetadataOrigin), String> {
        let bundled = load_bundled_metadata()?;
        let cached_path = self.metadata_path();
        if let Ok(raw) = fs::read_to_string(&cached_path)
            && let Ok(cached) = serde_json::from_str::<ConveneMetadata>(&raw)
            && validate_convene_metadata(&cached).is_ok()
            && is_candidate_newer(&cached, &bundled)
        {
            return Ok((cached, MetadataOrigin::LocalHotUpdate));
        }
        Ok((bundled, MetadataOrigin::Bundled))
    }

    /// Validates and atomically installs a hot-updated `ConveneMetadata` JSON blob on disk.
    pub fn install_metadata_bytes(&self, bytes: &[u8]) -> Result<MetadataLoadResult, String> {
        let candidate: ConveneMetadata =
            serde_json::from_slice(bytes).map_err(|e| format!("invalid metadata JSON: {e}"))?;
        validate_convene_metadata(&candidate)?;

        let (current, current_origin) = self.load_best()?;
        if !is_candidate_newer(&candidate, &current) {
            return Ok(MetadataLoadResult {
                metadata: current,
                origin: current_origin,
                updated: false,
            });
        }

        fs::create_dir_all(&self.cache_dir).map_err(|e| e.to_string())?;
        let tmp = self.cache_dir.join("convene-metadata.json.tmp");
        fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
        fs::rename(&tmp, self.metadata_path()).map_err(|e| e.to_string())?;

        Ok(MetadataLoadResult {
            metadata: candidate,
            origin: MetadataOrigin::LocalHotUpdate,
            updated: true,
        })
    }

    /// Returns effective WuWa convene pools: built-in 13 pools merged with any hot-updated `extraPools`.
    pub fn effective_pools(&self) -> Vec<PoolConfig> {
        let mut pools = wuwa_pools();
        if let Ok((meta, _)) = self.load_best() {
            for extra in meta.extra_pools {
                if let Some(existing) = pools.iter_mut().find(|p| p.id == extra.id) {
                    *existing = extra;
                } else {
                    pools.push(extra);
                }
            }
        }
        pools
    }

    /// Returns effective standard 5-star Resonator IDs for 50/50 tracking.
    pub fn effective_standard_five_star_ids(&self) -> Vec<i64> {
        if let Ok((meta, _)) = self.load_best()
            && !meta.standard_five_star_char_ids.is_empty()
        {
            return meta.standard_five_star_char_ids;
        }
        WUWA_STANDARD_FIVE_STAR_CHAR_IDS.to_vec()
    }

    /// Checks remote GitHub/jsDelivr mirrors (respecting 24h TTL unless `force` is true)
    /// and atomically installs any newer valid `convene-metadata.json`.
    pub async fn refresh_online(&self, force: bool) -> Result<MetadataLoadResult, String> {
        let (current, origin) = self.load_best()?;
        let now = Utc::now().timestamp();
        let state = self.load_sync_state();
        if !force
            && state.fetched_at_unix > 0
            && now.saturating_sub(state.fetched_at_unix) < METADATA_TTL_SECS
        {
            return Ok(MetadataLoadResult {
                metadata: current,
                origin,
                updated: false,
            });
        }

        let client = Client::builder()
            .timeout(Duration::from_secs(15))
            .user_agent("wuwa-gacha-export")
            .build()
            .map_err(|e| e.to_string())?;

        let mirrors = [DEFAULT_METADATA_URL, DEFAULT_METADATA_MIRROR_URL];
        let mut last_err = String::from("no metadata mirror reachable");

        for url in mirrors {
            match client.get(url).send().await {
                Ok(resp) if resp.status().is_success() => match resp.bytes().await {
                    Ok(bytes) => match self.install_metadata_bytes(&bytes) {
                        Ok(result) => {
                            let _ = self.save_sync_state(&MetadataSyncState {
                                fetched_at_unix: now,
                            });
                            return Ok(result);
                        }
                        Err(e) => last_err = e,
                    },
                    Err(e) => last_err = e.to_string(),
                },
                Ok(resp) => last_err = format!("HTTP {}", resp.status()),
                Err(e) => last_err = e.to_string(),
            }
        }

        Err(last_err)
    }
}
