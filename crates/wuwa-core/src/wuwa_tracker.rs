use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Duration, NaiveDateTime, SecondsFormat, Utc};
use serde::{Deserialize, Serialize};

use crate::config::wuwa_pools;
use crate::i18n::msg_invalid_timestamp;
use crate::merge::synthetic_resource_id_for_name;
use crate::types::{AccountData, GachaRecord, LocaleCode, ServerRegion};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WuwaTrackerPull {
    pub card_pool_type: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource_id: Option<i64>,
    pub quality_level: u8,
    pub name: String,
    pub time: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub count: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WuwaTrackerExport {
    pub player_id: String,
    pub pulls: Vec<WuwaTrackerPull>,
}

/// Converts a UTC ISO-8601 timestamp (from WuWa Tracker) into Kuro server wall-clock CST (UTC+8)
/// formatted as `YYYY-MM-DD HH:MM:SS`.
pub fn utc_iso_to_server_cst(iso_time: &str, locale: LocaleCode) -> Result<String, String> {
    let trimmed = iso_time.trim();
    if NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%d %H:%M:%S").is_ok() {
        return Ok(trimmed.to_string());
    }

    let dt = DateTime::parse_from_rfc3339(trimmed)
        .map_err(|_| msg_invalid_timestamp(locale, iso_time))?;
    let shifted = dt.with_timezone(&Utc) + Duration::hours(8);
    Ok(shifted.format("%Y-%m-%d %H:%M:%S").to_string())
}

/// Converts Kuro server wall-clock CST (UTC+8) string `YYYY-MM-DD HH:MM:SS`
/// into UTC ISO-8601 string `YYYY-MM-DDTHH:MM:SS.000Z` for WuWa Tracker.
pub fn server_cst_to_utc_iso(cst_time: &str, locale: LocaleCode) -> Result<String, String> {
    let trimmed = cst_time.trim();
    if let Ok(naive) = NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%d %H:%M:%S")
        .or_else(|_| NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%dT%H:%M:%S"))
    {
        let utc_naive = naive - Duration::hours(8);
        let dt = DateTime::<Utc>::from_naive_utc_and_offset(utc_naive, Utc);
        return Ok(dt.to_rfc3339_opts(SecondsFormat::Millis, true));
    }

    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Ok(dt
            .with_timezone(&Utc)
            .to_rfc3339_opts(SecondsFormat::Millis, true));
    }

    Err(msg_invalid_timestamp(locale, cst_time))
}

fn infer_resource_type(resource_id: i64, fallback_type: Option<&str>) -> String {
    if let Some(t) = fallback_type {
        let trimmed = t.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if resource_id > 0 {
        if resource_id < 100_000 {
            return "Resonator".to_string();
        }
        return "Weapon".to_string();
    }
    String::new()
}

/// Parses a WuWa Tracker (`wuwatracker.com`) JSON payload into normalized `AccountData`.
pub fn parse_wuwa_tracker_json(
    raw: &WuwaTrackerExport,
    locale: LocaleCode,
) -> Result<AccountData, String> {
    let uid = raw.player_id.trim().to_string();
    let server_region = if uid.starts_with('1') {
        ServerRegion::Cn
    } else {
        ServerRegion::Global
    };

    let known_pool_ids: HashSet<String> = wuwa_pools().into_iter().map(|p| p.id).collect();

    let mut name_to_id: HashMap<&str, i64> = HashMap::new();
    for item in &raw.pulls {
        if let Some(id) = item.resource_id
            && id > 0
            && !item.name.is_empty()
        {
            name_to_id.entry(item.name.as_str()).or_insert(id);
        }
    }

    let mut pools: BTreeMap<String, Vec<GachaRecord>> = BTreeMap::new();

    for item in &raw.pulls {
        let pool_key = item.card_pool_type.to_string();
        if !known_pool_ids.contains(&pool_key) {
            continue;
        }

        let resource_id = match item.resource_id {
            Some(id) if id > 0 => id,
            _ => name_to_id
                .get(item.name.as_str())
                .copied()
                .unwrap_or_else(|| synthetic_resource_id_for_name(&item.name)),
        };

        let record = GachaRecord {
            card_pool_type: pool_key.clone(),
            resource_id,
            quality_level: if item.quality_level == 0 {
                3
            } else {
                item.quality_level
            },
            resource_type: infer_resource_type(resource_id, item.resource_type.as_deref()),
            name: item.name.clone(),
            count: item.count.unwrap_or(1).max(1),
            time: utc_iso_to_server_cst(&item.time, locale)?,
        };

        pools.entry(pool_key).or_default().push(record);
    }

    // Ensure each pool is stored newest-first
    for list in pools.values_mut() {
        if list.len() >= 2
            && let (Some(first), Some(last)) = (list.first(), list.last())
            && first.time < last.time
        {
            list.reverse();
        }
    }

    Ok(AccountData {
        schema_version: 1,
        game_id: "wuwa".to_string(),
        uid,
        server_region,
        lang: "en".to_string(),
        updated_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        pools,
    })
}

/// Exports normalized `AccountData` to WuWa Tracker compatible JSON (`wuwatracker.com`).
pub fn to_wuwa_tracker_json(
    account: &AccountData,
    locale: LocaleCode,
) -> Result<WuwaTrackerExport, String> {
    let mut pool_entries: Vec<(u32, &Vec<GachaRecord>)> = account
        .pools
        .iter()
        .filter_map(|(k, v)| k.parse::<u32>().ok().map(|n| (n, v)))
        .collect();
    pool_entries.sort_by_key(|(n, _)| *n);

    let mut pulls = Vec::new();
    for (pool_num, records) in pool_entries {
        for rec in records {
            pulls.push(WuwaTrackerPull {
                card_pool_type: pool_num,
                resource_id: (rec.resource_id > 0).then_some(rec.resource_id),
                quality_level: rec.quality_level,
                resource_type: (!rec.resource_type.is_empty()).then(|| rec.resource_type.clone()),
                name: rec.name.clone(),
                count: Some(rec.count.max(1)),
                time: server_cst_to_utc_iso(&rec.time, locale)?,
            });
        }
    }

    Ok(WuwaTrackerExport {
        player_id: account.uid.clone(),
        pulls,
    })
}
