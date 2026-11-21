use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use chrono::Utc;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::Semaphore;

const ENCORE_ORIGIN: &str = "https://api-v2.encore.moe";
const ENCORE_CHARACTER_LIST_URL: &str = "https://api-v2.encore.moe/api/en/character";
const ENCORE_WEAPON_LIST_URL: &str = "https://api-v2.encore.moe/api/en/weapon";
const ENCORE_BROKEN_RESOURCE_PREFIX: &str = "https://api-v2.encore.moe/api/resource/";
const ENCORE_FIXED_RESOURCE_PREFIX: &str = "https://api-v2.encore.moe/resource/";

/// Refresh the cached encore.moe catalog index every 24 hours.
const CATALOG_TTL_SECS: i64 = 24 * 3600;
/// Minimum cooldown between on-demand catalog refreshes when a brand-new `resourceId` is missing.
const CATALOG_MISS_COOLDOWN_SECS: i64 = 300;
/// Maximum concurrent icon image downloads.
const MAX_CONCURRENT_DOWNLOADS: usize = 8;
/// Supported cached image extensions checked on disk.
const CACHED_EXTENSIONS: [&str; 4] = ["webp", "png", "jpg", "gif"];

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct IconCatalogCache {
    pub fetched_at_unix: i64,
    pub icons: BTreeMap<i64, String>,
}

/// Resolves relative paths returned by `api-v2.encore.moe` into absolute HTTPS URLs.
pub fn resolve_encore_icon_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
        return Some(trimmed.to_string());
    }
    if trimmed.starts_with('/') {
        return Some(format!("{ENCORE_ORIGIN}{trimmed}"));
    }
    Some(format!("{ENCORE_ORIGIN}/{trimmed}"))
}

/// Fallback URL rewrite for the November 2026 `encore.moe` CDN overhaul where API entries
/// may still point to `/api/resource/...` (serving HTML) instead of `/resource/...`.
pub fn normalize_encore_resource_url(url: &str) -> Option<String> {
    url.strip_prefix(ENCORE_BROKEN_RESOURCE_PREFIX)
        .map(|rest| format!("{ENCORE_FIXED_RESOURCE_PREFIX}{rest}"))
}

/// Validates image magic bytes so HTML 404/error responses are never cached as icons.
pub fn detect_image_format(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        return Some(("image/png", "png"));
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("image/webp", "webp"));
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(("image/jpeg", "jpg"));
    }
    if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
        return Some(("image/gif", "gif"));
    }
    None
}

/// Encodes validated image bytes into an inline `data:` URI for cross-platform WebView rendering.
pub fn bytes_to_data_uri(bytes: &[u8]) -> Option<String> {
    let (mime, _) = detect_image_format(bytes)?;
    Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
}

/// Parses `GET /api/{lang}/character` (`roleList[].{Id, RoleHeadIcon}`).
pub fn parse_encore_character_list(raw_json: &str) -> BTreeMap<i64, String> {
    parse_encore_list_field(raw_json, "roleList", "RoleHeadIcon")
}

/// Parses `GET /api/{lang}/weapon` (`weapons[].{Id, Icon}`).
pub fn parse_encore_weapon_list(raw_json: &str) -> BTreeMap<i64, String> {
    parse_encore_list_field(raw_json, "weapons", "Icon")
}

fn parse_encore_list_field(raw_json: &str, list_key: &str, icon_key: &str) -> BTreeMap<i64, String> {
    let mut out = BTreeMap::new();
    let Ok(root) = serde_json::from_str::<Value>(raw_json) else {
        return out;
    };
    let Some(items) = root.get(list_key).and_then(Value::as_array) else {
        return out;
    };

    for entry in items {
        let Some(id) = entry.get("Id").and_then(Value::as_i64) else {
            continue;
        };
        if id <= 0 {
            continue;
        }
        let Some(icon_raw) = entry.get(icon_key).and_then(Value::as_str) else {
            continue;
        };
        if let Some(url) = resolve_encore_icon_url(icon_raw) {
            out.insert(id, url);
        }
    }
    out
}

/// Disk-backed runtime icon cache backed by public `api-v2.encore.moe` metadata.
/// Stores zero hardcoded character lists and zero bundled game art in the repository.
#[derive(Debug, Clone)]
pub struct IconCache {
    cache_dir: PathBuf,
}

impl IconCache {
    pub fn new(base_data_dir: impl AsRef<Path>) -> Self {
        Self {
            cache_dir: base_data_dir.as_ref().join("icon-cache"),
        }
    }

    pub fn cache_dir(&self) -> &Path {
        &self.cache_dir
    }

    fn catalog_path(&self) -> PathBuf {
        self.cache_dir.join("catalog.json")
    }

    fn ensure_dir(&self) -> Result<(), String> {
        fs::create_dir_all(&self.cache_dir).map_err(|e| e.to_string())
    }

    pub fn load_catalog_from_disk(&self) -> IconCatalogCache {
        let path = self.catalog_path();
        let Ok(raw) = fs::read_to_string(path) else {
            return IconCatalogCache::default();
        };
        serde_json::from_str(&raw).unwrap_or_default()
    }

    pub fn save_catalog_to_disk(&self, catalog: &IconCatalogCache) -> Result<(), String> {
        self.ensure_dir()?;
        let json = serde_json::to_string_pretty(catalog).map_err(|e| e.to_string())?;
        fs::write(self.catalog_path(), json).map_err(|e| e.to_string())
    }

    /// Reads a cached icon image from disk and validates its magic bytes before encoding.
    pub fn read_cached_icon_data_uri(&self, resource_id: i64) -> Option<String> {
        if resource_id <= 0 {
            return None;
        }
        for ext in CACHED_EXTENSIONS {
            let path = self.cache_dir.join(format!("{resource_id}.{ext}"));
            if let Ok(bytes) = fs::read(&path) {
                if let Some(uri) = bytes_to_data_uri(&bytes) {
                    return Some(uri);
                }
                // Remove corrupted or HTML-cached leftover file if encountered
                let _ = fs::remove_file(&path);
            }
        }
        None
    }

    /// Writes validated icon bytes into the local disk cache and returns its `data:` URI.
    pub fn write_cached_icon_bytes(&self, resource_id: i64, bytes: &[u8]) -> Option<String> {
        if resource_id <= 0 {
            return None;
        }
        let (mime, ext) = detect_image_format(bytes)?;
        let _ = self.ensure_dir();
        let path = self.cache_dir.join(format!("{resource_id}.{ext}"));
        let _ = fs::write(path, bytes);
        Some(format!("data:{mime};base64,{}", STANDARD.encode(bytes)))
    }

    /// Returns a map of `resource_id -> data:image/...;base64,...` for all requested positive IDs
    /// that are either already cached locally or fetched on demand from `api-v2.encore.moe`.
    /// Network or per-item failures are absorbed gracefully so offline usage stays seamless.
    pub async fn get_item_icons(&self, resource_ids: &[i64]) -> BTreeMap<i64, String> {
        let unique_ids: Vec<i64> = resource_ids
            .iter()
            .copied()
            .filter(|id| *id > 0)
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();

        if unique_ids.is_empty() {
            return BTreeMap::new();
        }

        let mut resolved = BTreeMap::new();
        let mut missing = Vec::new();

        for id in unique_ids {
            if let Some(uri) = self.read_cached_icon_data_uri(id) {
                resolved.insert(id, uri);
            } else {
                missing.push(id);
            }
        }

        if missing.is_empty() {
            return resolved;
        }

        let Ok(client) = Client::builder()
            .timeout(Duration::from_secs(10))
            .user_agent("wuwa-gacha-export/2.0")
            .build()
        else {
            return resolved;
        };

        let catalog = self.ensure_catalog(&client, &missing).await;
        if catalog.icons.is_empty() {
            return resolved;
        }

        let semaphore = Arc::new(Semaphore::new(MAX_CONCURRENT_DOWNLOADS));
        let mut handles = Vec::new();

        for id in missing {
            let Some(url) = catalog.icons.get(&id).cloned() else {
                continue;
            };
            let client_clone = client.clone();
            let cache_clone = self.clone();
            let sem_clone = Arc::clone(&semaphore);

            handles.push(tokio::spawn(async move {
                let Ok(_permit) = sem_clone.acquire_owned().await else {
                    return None;
                };
                let bytes = download_validated_image(&client_clone, &url).await?;
                let uri = cache_clone.write_cached_icon_bytes(id, &bytes)?;
                Some((id, uri))
            }));
        }

        for handle in handles {
            if let Ok(Some((id, uri))) = handle.await {
                resolved.insert(id, uri);
            }
        }

        resolved
    }

    async fn ensure_catalog(&self, client: &Client, missing_ids: &[i64]) -> IconCatalogCache {
        let mut catalog = self.load_catalog_from_disk();
        let now = Utc::now().timestamp();
        let age = now.saturating_sub(catalog.fetched_at_unix);
        let has_unindexed_id = missing_ids
            .iter()
            .any(|id| !catalog.icons.contains_key(id));

        let should_refresh = catalog.icons.is_empty()
            || age >= CATALOG_TTL_SECS
            || (has_unindexed_id && age >= CATALOG_MISS_COOLDOWN_SECS);

        if !should_refresh {
            return catalog;
        }

        let (chars_res, weapons_res) = tokio::join!(
            fetch_text(client, ENCORE_CHARACTER_LIST_URL),
            fetch_text(client, ENCORE_WEAPON_LIST_URL),
        );

        let mut updated = false;
        if let Some(raw) = chars_res {
            let parsed = parse_encore_character_list(&raw);
            if !parsed.is_empty() {
                catalog.icons.extend(parsed);
                updated = true;
            }
        }
        if let Some(raw) = weapons_res {
            let parsed = parse_encore_weapon_list(&raw);
            if !parsed.is_empty() {
                catalog.icons.extend(parsed);
                updated = true;
            }
        }

        if updated {
            catalog.fetched_at_unix = now;
            let _ = self.save_catalog_to_disk(&catalog);
        }

        catalog
    }
}

async fn fetch_text(client: &Client, url: &str) -> Option<String> {
    let resp = client.get(url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    resp.text().await.ok()
}

async fn download_image_once(client: &Client, url: &str) -> Result<Vec<u8>, bool> {
    let Ok(resp) = client.get(url).send().await else {
        return Err(false);
    };
    if !resp.status().is_success() {
        return Err(false);
    }
    let Ok(bytes) = resp.bytes().await else {
        return Err(false);
    };
    if detect_image_format(&bytes).is_some() {
        Ok(bytes.to_vec())
    } else {
        // HTTP 2xx returned HTML or non-image payload — eligible for encore URL fallback rewrite
        Err(true)
    }
}

async fn download_validated_image(client: &Client, url: &str) -> Option<Vec<u8>> {
    match download_image_once(client, url).await {
        Ok(bytes) => Some(bytes),
        Err(not_image) => {
            if !not_image {
                return None;
            }
            let fixed = normalize_encore_resource_url(url)?;
            download_image_once(client, &fixed).await.ok()
        }
    }
}
