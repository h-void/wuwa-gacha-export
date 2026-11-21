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

// Tier 1: Official Kuro Games KuroBBS Wiki API (库街区《鸣潮》官方图鉴 & 官方头像 CDN)
const KUROBBS_WIKI_PAGE_URL: &str = "https://api.kurobbs.com/wiki/core/catalogue/item/getPage";
const KUROBBS_WIKI_REFERER: &str = "https://wiki.kurobbs.com/";
const KUROBBS_AVATAR_CATALOGUE_ID: &str = "1363";
const KUROBBS_CHARACTER_CATALOGUE_ID: &str = "1105";
const KUROBBS_WEAPON_CATALOGUE_ID: &str = "1106";

// Tier 2: Official game-client extracted Unreal textures keyed by numeric resourceId (Nanoka)
const NANOKA_BASE: &str = "https://static.nanoka.cc";
const NANOKA_MANIFEST_URL: &str = "https://static.nanoka.cc/manifest.json";

// Tier 3: Official game-client extracted textures keyed by numeric resourceId (Encore fallback)
const ENCORE_ORIGIN: &str = "https://api-v2.encore.moe";
const ENCORE_CHARACTER_LIST_URL: &str = "https://api-v2.encore.moe/api/en/character";
const ENCORE_WEAPON_LIST_URL: &str = "https://api-v2.encore.moe/api/en/weapon";
const ENCORE_BROKEN_RESOURCE_PREFIX: &str = "https://api-v2.encore.moe/api/resource/";
const ENCORE_FIXED_RESOURCE_PREFIX: &str = "https://api-v2.encore.moe/resource/";

/// Refresh the cached official icon catalog every 24 hours.
const CATALOG_TTL_SECS: i64 = 24 * 3600;
/// Minimum cooldown between on-demand catalog refreshes when a brand-new item is missing.
const CATALOG_MISS_COOLDOWN_SECS: i64 = 300;
/// Maximum concurrent icon image downloads.
const MAX_CONCURRENT_DOWNLOADS: usize = 8;
/// Guard against corrupted or oversized non-icon payloads.
const MAX_ICON_BYTES: usize = 4 * 1024 * 1024;
/// Supported cached image extensions checked on disk.
const CACHED_EXTENSIONS: [&str; 4] = ["webp", "png", "jpg", "gif"];

/// Item identifier sent from the frontend when requesting official Resonator/Weapon portraits.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct IconLookupItem {
    pub resource_id: i64,
    #[serde(default)]
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct IconCatalogCache {
    pub fetched_at_unix: i64,
    /// Official KuroBBS Wiki (库街区官方图鉴) name -> official CDN image URL.
    #[serde(default)]
    pub kuro_by_name: BTreeMap<String, String>,
    /// Official game-client texture URLs keyed by numeric `resourceId` (Nanoka + Encore).
    #[serde(default)]
    pub icons_by_id: BTreeMap<i64, String>,
}

/// Validates Nanoka game version segments (e.g. `3.6.1+8296177`) to prevent path traversal.
pub fn is_safe_nanoka_version(version: &str) -> bool {
    !version.is_empty()
        && version
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_' | b'+'))
}

/// Converts an official Unreal Engine `/Game/Aki/UI/...` icon path from Nanoka into a HTTPS WebP URL.
pub fn nanoka_icon_url(icon_path: &str) -> Option<String> {
    let trimmed = icon_path.trim();
    if trimmed.contains("..") {
        return None;
    }
    let rel = trimmed.strip_prefix("/Game/Aki/UI")?;
    let stem = rel.split('.').next().unwrap_or_default();
    if stem.is_empty() || !stem.starts_with('/') {
        return None;
    }
    Some(format!("{NANOKA_BASE}/assets/ww{stem}.webp"))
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
    if bytes.is_empty() || bytes.len() > MAX_ICON_BYTES {
        return None;
    }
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

/// Parses an official KuroBBS Wiki catalogue page response (`POST /wiki/core/catalogue/item/getPage`)
/// into `(item_name -> official_cdn_url, total_pages)`.
pub fn parse_kurobbs_wiki_page(raw_json: &str) -> (BTreeMap<String, String>, usize) {
    let mut out = BTreeMap::new();
    let Ok(root) = serde_json::from_str::<Value>(raw_json) else {
        return (out, 1);
    };
    if root.get("code").and_then(Value::as_i64) != Some(200) {
        return (out, 1);
    }
    let Some(results) = root.get("data").and_then(|d| d.get("results")) else {
        return (out, 1);
    };
    let total_pages = results
        .get("pages")
        .and_then(|v| {
            v.as_u64()
                .or_else(|| v.as_str().and_then(|s| s.parse::<u64>().ok()))
        })
        .unwrap_or(1)
        .max(1) as usize;

    let Some(records) = results.get("records").and_then(Value::as_array) else {
        return (out, total_pages);
    };

    for rec in records {
        let content = rec.get("content");
        let name = rec
            .get("name")
            .and_then(Value::as_str)
            .or_else(|| content.and_then(|c| c.get("title")).and_then(Value::as_str))
            .or_else(|| content.and_then(|c| c.get("name")).and_then(Value::as_str))
            .map(str::trim)
            .unwrap_or_default();

        let url = content
            .and_then(|c| c.get("contentUrl"))
            .and_then(Value::as_str)
            .map(str::trim)
            .unwrap_or_default();

        if !name.is_empty() && (url.starts_with("https://") || url.starts_with("http://")) {
            out.entry(name.to_string()).or_insert_with(|| url.to_string());
        }
    }

    (out, total_pages)
}

/// Parses Nanoka's `/ww/{version}/character.json` or `weapon.json` map (`resourceId -> icon URL`).
pub fn parse_nanoka_resource_map(raw_json: &str) -> BTreeMap<i64, String> {
    let mut out = BTreeMap::new();
    let Ok(Value::Object(entries)) = serde_json::from_str::<Value>(raw_json) else {
        return out;
    };

    for (id_str, val) in entries {
        let Ok(id) = id_str.parse::<i64>() else {
            continue;
        };
        if id <= 0 {
            continue;
        }
        let Some(icon_path) = val.get("icon").and_then(Value::as_str) else {
            continue;
        };
        if let Some(url) = nanoka_icon_url(icon_path) {
            out.insert(id, url);
        }
    }
    out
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

/// Disk-backed runtime cache for official Wuthering Waves Resonator & Weapon portraits.
///
/// Resolution cascade (zero hardcoded character lists, zero bundled game art):
/// 1. Local disk cache (`wuwa-gacha-data/icon-cache/<resourceId>.<ext>`)
/// 2. Official Kuro Games KuroBBS Wiki CDN (`api.kurobbs.com` -> `prod-alicdn-community.kurobbs.com`)
/// 3. Official game-client Unreal textures by numeric `resourceId` (`static.nanoka.cc` -> `api-v2.encore.moe`)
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

    /// Resolves `resource_id -> data:image/...;base64,...` for all requested items using the
    /// official KuroBBS Wiki CDN first and official game-texture mirrors as multi-language fallback.
    pub async fn get_item_icons(&self, items: &[IconLookupItem]) -> BTreeMap<i64, String> {
        let mut deduped: BTreeMap<i64, String> = BTreeMap::new();
        for item in items {
            if item.resource_id <= 0 {
                continue;
            }
            let entry = deduped.entry(item.resource_id).or_default();
            if entry.is_empty() && !item.name.trim().is_empty() {
                *entry = item.name.trim().to_string();
            }
        }

        if deduped.is_empty() {
            return BTreeMap::new();
        }

        let mut resolved = BTreeMap::new();
        let mut missing: Vec<(i64, String)> = Vec::new();

        for (id, name) in deduped {
            if let Some(uri) = self.read_cached_icon_data_uri(id) {
                resolved.insert(id, uri);
            } else {
                missing.push((id, name));
            }
        }

        if missing.is_empty() {
            return resolved;
        }

        let Ok(client) = Client::builder()
            .timeout(Duration::from_secs(12))
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
            .build()
        else {
            return resolved;
        };

        let catalog = self.ensure_catalog(&client, &missing).await;
        if catalog.kuro_by_name.is_empty() && catalog.icons_by_id.is_empty() {
            return resolved;
        }

        let semaphore = Arc::new(Semaphore::new(MAX_CONCURRENT_DOWNLOADS));
        let mut handles = Vec::new();

        for (id, name) in missing {
            let mut candidates: Vec<String> = Vec::with_capacity(2);
            if !name.is_empty()
                && let Some(kuro_url) = catalog.kuro_by_name.get(&name)
            {
                candidates.push(kuro_url.clone());
            }
            if let Some(id_url) = catalog.icons_by_id.get(&id)
                && !candidates.contains(id_url)
            {
                candidates.push(id_url.clone());
            }

            if candidates.is_empty() {
                continue;
            }

            let client_clone = client.clone();
            let cache_clone = self.clone();
            let sem_clone = Arc::clone(&semaphore);

            handles.push(tokio::spawn(async move {
                let Ok(_permit) = sem_clone.acquire_owned().await else {
                    return None;
                };
                for url in candidates {
                    if let Some(bytes) = download_validated_image(&client_clone, &url).await
                        && let Some(uri) = cache_clone.write_cached_icon_bytes(id, &bytes)
                    {
                        return Some((id, uri));
                    }
                }
                None
            }));
        }

        for handle in handles {
            if let Ok(Some((id, uri))) = handle.await {
                resolved.insert(id, uri);
            }
        }

        resolved
    }

    async fn ensure_catalog(
        &self,
        client: &Client,
        missing: &[(i64, String)],
    ) -> IconCatalogCache {
        let mut catalog = self.load_catalog_from_disk();
        let now = Utc::now().timestamp();
        let age = now.saturating_sub(catalog.fetched_at_unix);

        let missing_ids: BTreeSet<i64> = missing.iter().map(|(id, _)| *id).collect();
        let has_unindexed = missing.iter().any(|(id, name)| {
            let hit_kuro = !name.is_empty() && catalog.kuro_by_name.contains_key(name);
            let hit_id = catalog.icons_by_id.contains_key(id);
            !hit_kuro && !hit_id
        });

        let catalog_empty = catalog.kuro_by_name.is_empty() && catalog.icons_by_id.is_empty();
        let should_refresh = catalog_empty
            || age >= CATALOG_TTL_SECS
            || (has_unindexed && age >= CATALOG_MISS_COOLDOWN_SECS);

        if !should_refresh {
            return catalog;
        }

        // Fetch Tier 1 (KuroBBS Official Wiki) and Tier 2 (Nanoka official client textures) in parallel
        let (kuro_map, nanoka_map) = tokio::join!(
            fetch_kurobbs_official_catalog(client),
            fetch_nanoka_catalog(client),
        );

        let mut updated = false;
        if !kuro_map.is_empty() {
            catalog.kuro_by_name.extend(kuro_map);
            updated = true;
        }
        if !nanoka_map.is_empty() {
            catalog.icons_by_id.extend(nanoka_map);
            updated = true;
        }

        // Only query Tier 3 (Encore) if any requested ID is still uncovered by Tier 2
        let still_missing_by_id = missing_ids
            .iter()
            .any(|id| !catalog.icons_by_id.contains_key(id));
        if still_missing_by_id {
            let encore_map = fetch_encore_catalog(client).await;
            if !encore_map.is_empty() {
                for (id, url) in encore_map {
                    catalog.icons_by_id.entry(id).or_insert(url);
                }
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

async fn fetch_kurobbs_official_catalog(client: &Client) -> BTreeMap<String, String> {
    let (avatars, characters, weapons) = tokio::join!(
        fetch_kurobbs_catalogue_all_pages(client, KUROBBS_AVATAR_CATALOGUE_ID),
        fetch_kurobbs_catalogue_all_pages(client, KUROBBS_CHARACTER_CATALOGUE_ID),
        fetch_kurobbs_catalogue_all_pages(client, KUROBBS_WEAPON_CATALOGUE_ID),
    );

    // Prioritize dedicated square avatars (1363), then character entries (1105), then weapons (1106)
    let mut merged = avatars;
    for (name, url) in characters {
        merged.entry(name).or_insert(url);
    }
    for (name, url) in weapons {
        merged.entry(name).or_insert(url);
    }
    merged
}

async fn fetch_kurobbs_catalogue_all_pages(
    client: &Client,
    catalogue_id: &str,
) -> BTreeMap<String, String> {
    let mut all = BTreeMap::new();
    let mut page = 1usize;

    while page <= 10 {
        let body = format!("catalogueId={catalogue_id}&page={page}&limit=200&pageSize=200");
        let resp = client
            .post(KUROBBS_WIKI_PAGE_URL)
            .header("Accept", "application/json, text/plain, */*")
            .header(
                "Content-Type",
                "application/x-www-form-urlencoded;charset=UTF-8",
            )
            .header("Origin", "https://wiki.kurobbs.com")
            .header("Referer", KUROBBS_WIKI_REFERER)
            .header("wiki_type", "9")
            .body(body)
            .send()
            .await;

        let Ok(resp) = resp else {
            break;
        };
        if !resp.status().is_success() {
            break;
        }
        let Ok(text) = resp.text().await else {
            break;
        };
        let (page_items, total_pages) = parse_kurobbs_wiki_page(&text);
        let got_any = !page_items.is_empty();
        for (name, url) in page_items {
            all.entry(name).or_insert(url);
        }
        if !got_any || page >= total_pages {
            break;
        }
        page += 1;
    }

    all
}

async fn fetch_nanoka_catalog(client: &Client) -> BTreeMap<i64, String> {
    let Some(manifest_text) = fetch_text(client, NANOKA_MANIFEST_URL).await else {
        return BTreeMap::new();
    };
    let Ok(manifest) = serde_json::from_str::<Value>(&manifest_text) else {
        return BTreeMap::new();
    };
    let Some(version) = manifest
        .get("ww")
        .and_then(|ww| ww.get("latest"))
        .and_then(Value::as_str)
        .filter(|v| is_safe_nanoka_version(v))
    else {
        return BTreeMap::new();
    };

    let char_url = format!("{NANOKA_BASE}/ww/{version}/character.json");
    let weapon_url = format!("{NANOKA_BASE}/ww/{version}/weapon.json");
    let (chars_raw, weapons_raw) =
        tokio::join!(fetch_text(client, &char_url), fetch_text(client, &weapon_url));

    let mut out = BTreeMap::new();
    if let Some(raw) = chars_raw {
        out.extend(parse_nanoka_resource_map(&raw));
    }
    if let Some(raw) = weapons_raw {
        out.extend(parse_nanoka_resource_map(&raw));
    }
    out
}

async fn fetch_encore_catalog(client: &Client) -> BTreeMap<i64, String> {
    let (chars_raw, weapons_raw) = tokio::join!(
        fetch_text(client, ENCORE_CHARACTER_LIST_URL),
        fetch_text(client, ENCORE_WEAPON_LIST_URL),
    );

    let mut out = BTreeMap::new();
    if let Some(raw) = chars_raw {
        out.extend(parse_encore_character_list(&raw));
    }
    if let Some(raw) = weapons_raw {
        out.extend(parse_encore_weapon_list(&raw));
    }
    out
}

async fn fetch_text(client: &Client, url: &str) -> Option<String> {
    let resp = client.get(url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    resp.text().await.ok()
}

async fn download_image_once(client: &Client, url: &str) -> Result<Vec<u8>, bool> {
    let mut req = client.get(url);
    if url.contains("kurobbs.com") {
        req = req.header("Referer", KUROBBS_WIKI_REFERER);
    }
    let Ok(resp) = req.send().await else {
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
