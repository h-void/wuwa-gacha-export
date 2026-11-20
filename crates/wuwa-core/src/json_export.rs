use std::collections::BTreeMap;

use chrono::{SecondsFormat, Utc};
use serde_json::Value;

use crate::i18n::backend_messages;
use crate::merge::merge_backup_records;
use crate::storage::LocalStorage;
use crate::types::{
    AccountData, ImportFormat, ImportResult, LocaleCode, NativeBackupBundle,
};
use crate::wuwa_tracker::{WuwaTrackerExport, parse_wuwa_tracker_json, to_wuwa_tracker_json};

pub const NATIVE_SCHEMA_V1: &str = "wuwa-gacha-export-v1";
pub const LEGACY_SCHEMA_V1: &str = "kuro-gacha-export-v1";

pub fn create_native_backup_bundle(
    accounts: Vec<AccountData>,
    app_version: &str,
) -> NativeBackupBundle {
    NativeBackupBundle {
        schema: NATIVE_SCHEMA_V1.to_string(),
        exported_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        app_version: app_version.to_string(),
        accounts,
    }
}

pub fn create_wuwa_tracker_export_json(
    account: &AccountData,
    locale: LocaleCode,
) -> Result<String, String> {
    let payload = to_wuwa_tracker_json(account, locale)?;
    serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())
}

fn merge_incoming_account(
    incoming: AccountData,
    storage: &LocalStorage,
) -> Result<(usize, usize), String> {
    let existing = storage.load_account(&incoming.uid)?;
    let mut merged_pools = existing
        .as_ref()
        .map(|a| a.pools.clone())
        .unwrap_or_else(BTreeMap::new);

    let mut added_count = 0usize;
    let mut duplicate_count = 0usize;

    for (pool_id, incoming_records) in &incoming.pools {
        if incoming_records.is_empty() {
            continue;
        }
        let local_records = merged_pools.get(pool_id).cloned().unwrap_or_default();
        let res = merge_backup_records(&local_records, incoming_records);
        merged_pools.insert(pool_id.clone(), res.merged);
        added_count += res.added_count;
        duplicate_count += res.duplicate_count;
    }

    let next = AccountData {
        schema_version: 1,
        game_id: "wuwa".to_string(),
        uid: incoming.uid.clone(),
        server_region: existing
            .as_ref()
            .map(|a| a.server_region)
            .unwrap_or(incoming.server_region),
        lang: existing
            .as_ref()
            .map(|a| a.lang.clone())
            .unwrap_or(incoming.lang),
        updated_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        pools: merged_pools,
    };

    storage.save_account(&next)?;
    Ok((added_count, duplicate_count))
}

/// Imports either a native backup JSON (`wuwa-gacha-export-v1` / legacy `kuro-gacha-export-v1`)
/// or a WuWa Tracker JSON export into `storage` non-destructively.
pub fn import_json_string_into_storage(
    raw_json: &str,
    storage: &LocalStorage,
    locale: LocaleCode,
) -> Result<ImportResult, String> {
    let value: Value = serde_json::from_str(raw_json)
        .map_err(|_| backend_messages(locale).unsupported_json_format.to_string())?;

    if let Some(schema) = value.get("schema").and_then(Value::as_str)
        && (schema == NATIVE_SCHEMA_V1 || schema == LEGACY_SCHEMA_V1)
    {
        let bundle: NativeBackupBundle = serde_json::from_value(value)
            .map_err(|_| backend_messages(locale).unsupported_json_format.to_string())?;

        let mut imported_uids = Vec::new();
        let mut total_added = 0usize;
        let mut total_dup = 0usize;

        for account in bundle.accounts {
            if account.game_id != "wuwa" && !account.game_id.is_empty() {
                continue;
            }
            let uid = account.uid.clone();
            let (added, dup) = merge_incoming_account(account, storage)?;
            imported_uids.push(uid);
            total_added += added;
            total_dup += dup;
        }

        return Ok(ImportResult {
            format: ImportFormat::Native,
            imported_uids,
            added_count: total_added,
            duplicate_count: total_dup,
        });
    }

    if value.get("playerId").and_then(Value::as_str).is_some()
        && value.get("pulls").and_then(Value::as_array).is_some()
    {
        let wt: WuwaTrackerExport = serde_json::from_value(value)
            .map_err(|_| backend_messages(locale).unsupported_json_format.to_string())?;
        let account = parse_wuwa_tracker_json(&wt, locale)?;
        let uid = account.uid.clone();
        let (added, dup) = merge_incoming_account(account, storage)?;
        return Ok(ImportResult {
            format: ImportFormat::WuwaTracker,
            imported_uids: vec![uid],
            added_count: added,
            duplicate_count: dup,
        });
    }

    Err(backend_messages(locale).unsupported_json_format.to_string())
}
