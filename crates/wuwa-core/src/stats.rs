use std::collections::{BTreeMap, HashMap, HashSet};

use crate::config::{
    CURRENCY_PER_PULL, WUWA_POOL_ORDER, WUWA_STANDARD_FIVE_STAR_CHAR_IDS, fallback_pool_config,
    wuwa_pools,
};
use crate::types::{
    AccountData, AccountOverviewStats, AnnotatedRecord, FiftyFiftyOutcome, FiveStarHit,
    GachaRecord, MonthlyPull, PityBucket, PoolConfig, PoolStats,
};

fn build_pity_buckets(hard_pity5: u32, hits: &[FiveStarHit]) -> Vec<PityBucket> {
    let bucket_count = hard_pity5.div_ceil(10).max(1);
    let mut buckets: Vec<PityBucket> = (0..bucket_count)
        .map(|i| {
            let min = i * 10 + 1;
            let max = ((i + 1) * 10).min(hard_pity5);
            PityBucket {
                label: format!("{min}-{max}"),
                min,
                max,
                count: 0,
            }
        })
        .collect();

    for hit in hits {
        let idx = ((hit.pulls_used.saturating_sub(1)) / 10) as usize;
        let clamped = idx.min(buckets.len().saturating_sub(1));
        if let Some(bucket) = buckets.get_mut(clamped) {
            bucket.count += 1;
        }
    }
    buckets
}

/// Computes full statistics for a single pool.
/// Input `newest_first_records` is stored newest-first; internally traversed oldest -> newest.
pub fn compute_pool_stats(
    newest_first_records: &[GachaRecord],
    pool_config: &PoolConfig,
) -> PoolStats {
    let standard_set: HashSet<i64> = WUWA_STANDARD_FIVE_STAR_CHAR_IDS.iter().copied().collect();

    let mut five_star_count: usize = 0;
    let mut four_star_count: usize = 0;
    let mut three_star_count: usize = 0;
    let mut pity5: u32 = 0;
    let mut pity4: u32 = 0;
    let mut is_next_guaranteed = false;
    let mut fifty_fifty_wins: usize = 0;
    let mut fifty_fifty_losses: usize = 0;

    let mut completed_five_star_pulls: u64 = 0;
    let mut current_up_cycle_pulls: u64 = 0;
    let mut completed_up_cycle_pulls: u64 = 0;
    let mut completed_up_cycle_count: usize = 0;

    let mut five_star_history: Vec<FiveStarHit> = Vec::new();
    let mut annotated_records: Vec<AnnotatedRecord> = Vec::with_capacity(newest_first_records.len());

    let mut first_time: Option<String> = None;
    let mut last_time: Option<String> = None;

    for (idx, rec) in newest_first_records.iter().rev().enumerate() {
        if first_time.is_none() {
            first_time = Some(rec.time.clone());
        }
        last_time = Some(rec.time.clone());

        pity5 += 1;
        pity4 += 1;
        current_up_cycle_pulls += 1;

        if rec.quality_level >= 5 {
            five_star_count += 1;
            let pulls_used = pity5;
            completed_five_star_pulls += u64::from(pulls_used);

            let outcome = if pool_config.has_fifty_fifty {
                let is_standard_char = standard_set.contains(&rec.resource_id);
                if is_next_guaranteed {
                    is_next_guaranteed = false;
                    completed_up_cycle_pulls += current_up_cycle_pulls;
                    completed_up_cycle_count += 1;
                    current_up_cycle_pulls = 0;
                    FiftyFiftyOutcome::Guaranteed
                } else if is_standard_char {
                    fifty_fifty_losses += 1;
                    is_next_guaranteed = true;
                    FiftyFiftyOutcome::Lost
                } else {
                    fifty_fifty_wins += 1;
                    completed_up_cycle_pulls += current_up_cycle_pulls;
                    completed_up_cycle_count += 1;
                    current_up_cycle_pulls = 0;
                    FiftyFiftyOutcome::Won
                }
            } else {
                FiftyFiftyOutcome::Na
            };

            five_star_history.push(FiveStarHit {
                name: rec.name.clone(),
                resource_id: rec.resource_id,
                resource_type: rec.resource_type.clone(),
                time: rec.time.clone(),
                pulls_used,
                outcome,
                pool_id: pool_config.id.clone(),
            });

            annotated_records.push(AnnotatedRecord {
                card_pool_type: rec.card_pool_type.clone(),
                resource_id: rec.resource_id,
                quality_level: rec.quality_level,
                resource_type: rec.resource_type.clone(),
                name: rec.name.clone(),
                count: rec.count,
                time: rec.time.clone(),
                total_index: idx + 1,
                pity_index: pulls_used,
                outcome: Some(outcome),
            });

            pity5 = 0;
            // In Wuthering Waves, a 5-star pull also resets the 4-star pity counter
            pity4 = 0;
        } else if rec.quality_level == 4 {
            four_star_count += 1;
            annotated_records.push(AnnotatedRecord {
                card_pool_type: rec.card_pool_type.clone(),
                resource_id: rec.resource_id,
                quality_level: rec.quality_level,
                resource_type: rec.resource_type.clone(),
                name: rec.name.clone(),
                count: rec.count,
                time: rec.time.clone(),
                total_index: idx + 1,
                pity_index: pity5,
                outcome: None,
            });
            pity4 = 0;
        } else {
            three_star_count += 1;
            annotated_records.push(AnnotatedRecord {
                card_pool_type: rec.card_pool_type.clone(),
                resource_id: rec.resource_id,
                quality_level: rec.quality_level,
                resource_type: rec.resource_type.clone(),
                name: rec.name.clone(),
                count: rec.count,
                time: rec.time.clone(),
                total_index: idx + 1,
                pity_index: pity5,
                outcome: None,
            });
        }
    }

    let total_pulls = newest_first_records.len();
    let fifty_fifty_attempts = fifty_fifty_wins + fifty_fifty_losses;
    let pity_distribution = build_pity_buckets(pool_config.hard_pity5, &five_star_history);

    PoolStats {
        pool_id: pool_config.id.clone(),
        total_pulls,
        currency_spent: total_pulls * CURRENCY_PER_PULL,
        five_star_count,
        four_star_count,
        three_star_count,
        five_star_rate: if total_pulls > 0 {
            five_star_count as f64 / total_pulls as f64
        } else {
            0.0
        },
        four_star_rate: if total_pulls > 0 {
            four_star_count as f64 / total_pulls as f64
        } else {
            0.0
        },
        pity5,
        hard_pity5: pool_config.hard_pity5,
        soft_pity5_start: pool_config.soft_pity5_start,
        remaining_pity5: pool_config.hard_pity5.saturating_sub(pity5),
        pity4,
        hard_pity4: pool_config.hard_pity4,
        avg_pulls_per_five_star: if five_star_count > 0 {
            Some(completed_five_star_pulls as f64 / five_star_count as f64)
        } else {
            None
        },
        avg_pulls_per_limited_up: if pool_config.has_fifty_fifty && completed_up_cycle_count > 0 {
            Some(completed_up_cycle_pulls as f64 / completed_up_cycle_count as f64)
        } else {
            None
        },
        has_fifty_fifty: pool_config.has_fifty_fifty,
        fifty_fifty_wins,
        fifty_fifty_losses,
        fifty_fifty_win_rate: if pool_config.has_fifty_fifty && fifty_fifty_attempts > 0 {
            Some(fifty_fifty_wins as f64 / fifty_fifty_attempts as f64)
        } else {
            None
        },
        is_next_guaranteed: if pool_config.has_fifty_fifty {
            is_next_guaranteed
        } else {
            false
        },
        first_time,
        last_time,
        five_star_history,
        annotated_records,
        pity_distribution,
    }
}

pub fn compute_account_stats(account: &AccountData) -> AccountOverviewStats {
    let pool_config_map: HashMap<String, PoolConfig> = wuwa_pools()
        .into_iter()
        .map(|p| (p.id.clone(), p))
        .collect();

    let present_ids: Vec<String> = account
        .pools
        .iter()
        .filter(|(_, records)| !records.is_empty())
        .map(|(id, _)| id.clone())
        .collect();

    let mut ordered_pool_ids = Vec::with_capacity(present_ids.len());
    for &id in WUWA_POOL_ORDER {
        if present_ids.iter().any(|p| p == id) {
            ordered_pool_ids.push(id.to_string());
        }
    }
    for id in &present_ids {
        if !ordered_pool_ids.contains(id) {
            ordered_pool_ids.push(id.clone());
        }
    }

    let mut pools = BTreeMap::new();
    let mut total_pulls: usize = 0;
    let mut five_star_count: usize = 0;
    let mut four_star_count: usize = 0;
    let mut three_star_count: usize = 0;
    let mut total_five_star_pull_cost: u64 = 0;
    let mut limited_five_star_wins: usize = 0;
    let mut limited_five_star_losses: usize = 0;
    let mut month_map: BTreeMap<String, (usize, usize)> = BTreeMap::new();

    for pool_id in &ordered_pool_ids {
        let records = account
            .pools
            .get(pool_id)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        let cfg = pool_config_map
            .get(pool_id)
            .cloned()
            .unwrap_or_else(|| fallback_pool_config(pool_id));
        let stats = compute_pool_stats(records, &cfg);

        total_pulls += stats.total_pulls;
        five_star_count += stats.five_star_count;
        four_star_count += stats.four_star_count;
        three_star_count += stats.three_star_count;

        for hit in &stats.five_star_history {
            total_five_star_pull_cost += u64::from(hit.pulls_used);
        }
        if stats.has_fifty_fifty {
            limited_five_star_wins += stats.fifty_fifty_wins;
            limited_five_star_losses += stats.fifty_fifty_losses;
        }

        for rec in records {
            if rec.time.len() >= 7 {
                let month = &rec.time[..7];
                if month.as_bytes()[4] == b'-' {
                    let entry = month_map.entry(month.to_string()).or_insert((0, 0));
                    entry.0 += 1;
                    if rec.quality_level >= 5 {
                        entry.1 += 1;
                    }
                }
            }
        }

        pools.insert(pool_id.clone(), stats);
    }

    let monthly_pulls: Vec<MonthlyPull> = month_map
        .into_iter()
        .map(|(month, (count, five_stars))| MonthlyPull {
            month,
            count,
            five_stars,
        })
        .collect();

    let attempts = limited_five_star_wins + limited_five_star_losses;

    AccountOverviewStats {
        total_pulls,
        currency_spent: total_pulls * CURRENCY_PER_PULL,
        five_star_count,
        four_star_count,
        three_star_count,
        avg_pulls_per_five_star: if five_star_count > 0 {
            Some(total_five_star_pull_cost as f64 / five_star_count as f64)
        } else {
            None
        },
        limited_five_star_wins,
        limited_five_star_losses,
        limited_fifty_fifty_win_rate: if attempts > 0 {
            Some(limited_five_star_wins as f64 / attempts as f64)
        } else {
            None
        },
        active_pool_count: ordered_pool_ids.len(),
        monthly_pulls,
        pools,
        ordered_pool_ids,
    }
}
