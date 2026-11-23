use std::collections::BTreeMap;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::sync::watch;

use crate::config::{CN_API_ENDPOINT, GLOBAL_API_ENDPOINT, wuwa_pools};
use crate::i18n::{backend_messages, msg_api_error, msg_fetching_pool};
use crate::types::{
    ConveneCredential, FetchPhase, FetchProgressEvent, GachaRecord, LocaleCode, ServerRegion,
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct KuroApiRequest<'a> {
    player_id: &'a str,
    server_id: &'a str,
    record_id: &'a str,
    card_pool_id: &'a str,
    language_code: &'a str,
    card_pool_type: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct KuroApiItem {
    resource_id: Option<i64>,
    quality_level: Option<u8>,
    resource_type: Option<String>,
    name: Option<String>,
    count: Option<u32>,
    time: Option<String>,
}

#[derive(Debug, Deserialize)]
struct KuroApiResponse {
    code: i64,
    message: Option<String>,
    data: Option<Vec<KuroApiItem>>,
}

pub fn get_api_endpoint(cred: &ConveneCredential) -> &'static str {
    match cred.server_region {
        ServerRegion::Cn => CN_API_ENDPOINT,
        ServerRegion::Global => GLOBAL_API_ENDPOINT,
    }
}

/// Fetches a single Wuthering Waves convene pool (official ~180-day window, newest-first).
pub async fn fetch_wuwa_pool(
    client: &reqwest::Client,
    cred: &ConveneCredential,
    card_pool_type: u32,
    locale: LocaleCode,
    cancel_rx: &mut watch::Receiver<bool>,
) -> Result<Vec<GachaRecord>, String> {
    if *cancel_rx.borrow() {
        return Err(backend_messages(locale).fetch_aborted.to_string());
    }

    let endpoint = get_api_endpoint(cred);
    let body = KuroApiRequest {
        player_id: &cred.player_id,
        server_id: &cred.server_id,
        record_id: &cred.record_id,
        card_pool_id: &cred.card_pool_id,
        language_code: &cred.language_code,
        card_pool_type,
    };

    let req_fut = client.post(endpoint).json(&body).send();
    let response = tokio::select! {
        res = req_fut => res.map_err(|e| e.to_string())?,
        _ = wait_until_cancelled(cancel_rx) => {
            return Err(backend_messages(locale).fetch_aborted.to_string());
        }
    };

    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }

    let payload: KuroApiResponse = response
        .json()
        .await
        .map_err(|_| backend_messages(locale).api_invalid_response.to_string())?;

    if payload.code != 0 {
        return Err(msg_api_error(
            locale,
            payload.code,
            payload.message.as_deref().unwrap_or(""),
        ));
    }

    let pool_key = card_pool_type.to_string();
    let list = payload.data.unwrap_or_default();
    Ok(list
        .into_iter()
        .map(|item| GachaRecord {
            card_pool_type: pool_key.clone(),
            resource_id: item.resource_id.unwrap_or(0),
            quality_level: item.quality_level.unwrap_or(3),
            resource_type: item.resource_type.unwrap_or_default(),
            name: item.name.unwrap_or_default(),
            count: item.count.unwrap_or(1).max(1),
            time: item.time.unwrap_or_default(),
        })
        .collect())
}

async fn wait_until_cancelled(cancel_rx: &mut watch::Receiver<bool>) {
    while !*cancel_rx.borrow() {
        if cancel_rx.changed().await.is_err() {
            std::future::pending::<()>().await;
        }
    }
}

/// Fetches all built-in Wuthering Waves convene pools sequentially with polite rate limiting.
pub async fn fetch_all_wuwa_pools<F>(
    cred: &ConveneCredential,
    locale: LocaleCode,
    rate_limit_ms: u64,
    cancel_rx: &mut watch::Receiver<bool>,
    on_progress: F,
) -> Result<BTreeMap<String, Vec<GachaRecord>>, String>
where
    F: FnMut(FetchProgressEvent),
{
    let pools = wuwa_pools();
    fetch_all_wuwa_pools_with_config(cred, &pools, locale, rate_limit_ms, cancel_rx, on_progress)
        .await
}

/// Fetches the provided Wuthering Waves convene pool list sequentially with polite rate limiting.
pub async fn fetch_all_wuwa_pools_with_config<F>(
    cred: &ConveneCredential,
    pools: &[crate::types::PoolConfig],
    locale: LocaleCode,
    rate_limit_ms: u64,
    cancel_rx: &mut watch::Receiver<bool>,
    mut on_progress: F,
) -> Result<BTreeMap<String, Vec<GachaRecord>>, String>
where
    F: FnMut(FetchProgressEvent),
{
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    let total = pools.len();
    let mut results = BTreeMap::new();

    for (idx, pool) in pools.iter().enumerate() {
        if *cancel_rx.borrow() {
            return Err(backend_messages(locale).fetch_aborted.to_string());
        }

        let pool_name = pool.names.get(locale);
        on_progress(FetchProgressEvent {
            phase: FetchPhase::Fetching,
            message: msg_fetching_pool(locale, idx + 1, total, pool_name),
            pool_id: Some(pool.id.clone()),
            pool_index: Some(idx + 1),
            pool_total: Some(total),
        });

        let records = fetch_wuwa_pool(&client, cred, pool.numeric_id, locale, cancel_rx).await?;
        results.insert(pool.id.clone(), records);

        if idx + 1 < total && rate_limit_ms > 0 {
            tokio::select! {
                _ = tokio::time::sleep(Duration::from_millis(rate_limit_ms)) => {}
                _ = wait_until_cancelled(cancel_rx) => {
                    return Err(backend_messages(locale).fetch_aborted.to_string());
                }
            }
        }
    }

    Ok(results)
}
