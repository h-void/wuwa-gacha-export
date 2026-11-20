use std::collections::{HashMap, HashSet};

use crate::types::GachaRecord;

const ANCHOR_BASE: usize = 3;

/// Returns true if the `resource_id` is synthetic (<= 0), used for legacy third-party
/// imports missing numeric IDs. Real Kuro resourceIds are always strictly positive.
pub fn is_synthetic_resource_id(resource_id: i64) -> bool {
    resource_id <= 0
}

/// Deterministic negative FNV-1a synthetic ID matching our TypeScript implementation.
pub fn synthetic_resource_id_for_name(name: &str) -> i64 {
    let mut hash: u32 = 2_166_136_261;
    for unit in name.encode_utf16() {
        hash ^= u32::from(unit);
        hash = hash.wrapping_mul(16_777_619);
    }
    let positive = if hash == 0 { 1 } else { hash };
    -i64::from(positive)
}

/// Language-agnostic record alignment predicate.
/// Deliberately excludes `name` and `resource_type` so switching game language
/// still aligns historical pulls accurately.
pub fn record_equals(a: &GachaRecord, b: &GachaRecord) -> bool {
    a.time == b.time
        && a.resource_id == b.resource_id
        && a.quality_level == b.quality_level
        && a.count.max(1) == b.count.max(1)
}

fn fingerprint(r: &GachaRecord) -> String {
    format!(
        "{}|{}|{}|{}",
        r.time,
        r.resource_id,
        r.quality_level,
        r.count.max(1)
    )
}

fn heal_key(r: &GachaRecord) -> String {
    format!(
        "{}|{}|{}|{}",
        r.time,
        r.quality_level,
        r.count.max(1),
        r.name
    )
}

fn find_contiguous_alignment(
    haystack: &[GachaRecord],
    needle: &[GachaRecord],
    anchor_len: usize,
) -> Option<usize> {
    if haystack.len() < anchor_len || needle.len() < anchor_len {
        return None;
    }
    let max_start = haystack.len() - anchor_len;
    for start in 0..=max_start {
        if (0..anchor_len).all(|k| record_equals(&haystack[start + k], &needle[k])) {
            return Some(start);
        }
    }
    None
}

fn overlap_equals(a: &[GachaRecord], a_start: usize, b: &[GachaRecord], len: usize) -> bool {
    (0..len).all(|k| record_equals(&a[a_start + k], &b[k]))
}

/// Removes synthetic-ID records whenever a real positive-ID record exists with
/// identical `(time, qualityLevel, count, name)`.
pub fn drop_superseded_synthetic(records: Vec<GachaRecord>) -> Vec<GachaRecord> {
    let real_keys: HashSet<String> = records
        .iter()
        .filter(|r| !is_synthetic_resource_id(r.resource_id))
        .map(heal_key)
        .collect();

    if real_keys.is_empty() {
        return records;
    }

    records
        .into_iter()
        .filter(|r| !is_synthetic_resource_id(r.resource_id) || !real_keys.contains(&heal_key(r)))
        .collect()
}

/// Caps each fingerprint's occurrence count in `merged` to `max(local_count, incoming_count)`.
/// Preserves duplicate items within the same 10-pull while eliminating SCS-induced duplicates.
fn cap_multiplicity(
    merged: Vec<GachaRecord>,
    local: &[GachaRecord],
    incoming: &[GachaRecord],
) -> Vec<GachaRecord> {
    let mut local_counts: HashMap<String, usize> = HashMap::new();
    for r in local {
        *local_counts.entry(fingerprint(r)).or_insert(0) += 1;
    }
    let mut incoming_counts: HashMap<String, usize> = HashMap::new();
    for r in incoming {
        *incoming_counts.entry(fingerprint(r)).or_insert(0) += 1;
    }

    let mut emitted: HashMap<String, usize> = HashMap::new();
    let mut result = Vec::with_capacity(merged.len());
    for r in merged {
        let k = fingerprint(&r);
        let limit = local_counts
            .get(&k)
            .copied()
            .unwrap_or(0)
            .max(incoming_counts.get(&k).copied().unwrap_or(0));
        let used = emitted.entry(k).or_insert(0);
        if *used < limit {
            *used += 1;
            result.push(r);
        }
    }
    result
}

fn merge_by_timestamp_fallback(local: &[GachaRecord], incoming: &[GachaRecord]) -> Vec<GachaRecord> {
    let mut merged = Vec::with_capacity(local.len() + incoming.len());
    let (mut i, mut j) = (0, 0);
    while i < local.len() && j < incoming.len() {
        if record_equals(&local[i], &incoming[j]) {
            merged.push(local[i].clone());
            i += 1;
            j += 1;
        } else if incoming[j].time > local[i].time {
            merged.push(incoming[j].clone());
            j += 1;
        } else {
            merged.push(local[i].clone());
            i += 1;
        }
    }
    merged.extend_from_slice(&local[i..]);
    merged.extend_from_slice(&incoming[j..]);
    merged
}

/// Shortest Common Supersequence (SCS) merge for two newest-first sequences
/// when no contiguous overlap exists.
fn merge_by_supersequence(local: &[GachaRecord], incoming: &[GachaRecord]) -> Vec<GachaRecord> {
    let n = local.len();
    let m = incoming.len();
    if n.saturating_mul(m) > 4_000_000 {
        return merge_by_timestamp_fallback(local, incoming);
    }

    let cols = m + 1;
    let mut dp = vec![0u32; (n + 1) * cols];

    for i in (0..n).rev() {
        for j in (0..m).rev() {
            dp[i * cols + j] = if record_equals(&local[i], &incoming[j]) {
                dp[(i + 1) * cols + (j + 1)] + 1
            } else {
                dp[(i + 1) * cols + j].max(dp[i * cols + (j + 1)])
            };
        }
    }

    let mut merged = Vec::with_capacity(n + m);
    let (mut i, mut j) = (0, 0);
    while i < n && j < m {
        if record_equals(&local[i], &incoming[j]) {
            merged.push(local[i].clone());
            i += 1;
            j += 1;
        } else {
            let down = dp[(i + 1) * cols + j];
            let right = dp[i * cols + (j + 1)];
            if down > right {
                merged.push(local[i].clone());
                i += 1;
            } else if down < right || incoming[j].time > local[i].time {
                merged.push(incoming[j].clone());
                j += 1;
            } else {
                merged.push(local[i].clone());
                i += 1;
            }
        }
    }
    merged.extend_from_slice(&local[i..]);
    merged.extend_from_slice(&incoming[j..]);
    merged
}

#[derive(Debug, Clone)]
pub struct IncrementalMergeResult {
    pub merged: Vec<GachaRecord>,
    pub added_count: usize,
    pub has_gap: bool,
}

/// Merges a freshly fetched newest-first API list (`fresh`) onto existing local history (`existing`).
pub fn merge_incremental_records(
    fresh: &[GachaRecord],
    existing: &[GachaRecord],
) -> IncrementalMergeResult {
    if existing.is_empty() {
        return IncrementalMergeResult {
            merged: fresh.to_vec(),
            added_count: fresh.len(),
            has_gap: false,
        };
    }
    if fresh.is_empty() {
        return IncrementalMergeResult {
            merged: existing.to_vec(),
            added_count: 0,
            has_gap: false,
        };
    }

    let max_anchor = ANCHOR_BASE.min(existing.len());
    for anchor_len in (1..=max_anchor).rev() {
        if let Some(align_idx) = find_contiguous_alignment(fresh, existing, anchor_len) {
            let mut combined = Vec::with_capacity(align_idx + existing.len());
            combined.extend_from_slice(&fresh[..align_idx]);
            combined.extend_from_slice(existing);
            let merged = drop_superseded_synthetic(combined);
            let added_count = merged.len().saturating_sub(existing.len());
            return IncrementalMergeResult {
                merged,
                added_count,
                has_gap: false,
            };
        }
    }

    // Disjoint >180-day gap: oldest fresh strictly after newest existing
    if let (Some(oldest_fresh), Some(newest_existing)) = (fresh.last(), existing.first())
        && oldest_fresh.time > newest_existing.time
    {
        let mut merged = Vec::with_capacity(fresh.len() + existing.len());
        merged.extend_from_slice(fresh);
        merged.extend_from_slice(existing);
        return IncrementalMergeResult {
            merged,
            added_count: fresh.len(),
            has_gap: true,
        };
    }

    let two_way = merge_backup_records(existing, fresh);
    IncrementalMergeResult {
        merged: two_way.merged,
        added_count: two_way.added_count,
        has_gap: false,
    }
}

#[derive(Debug, Clone)]
pub struct BackupMergeResult {
    pub merged: Vec<GachaRecord>,
    pub added_count: usize,
    pub duplicate_count: usize,
}

/// Non-destructive two-way merge for importing native JSON or WuWa Tracker backups.
pub fn merge_backup_records(local: &[GachaRecord], incoming: &[GachaRecord]) -> BackupMergeResult {
    if local.is_empty() {
        let cleaned = drop_superseded_synthetic(incoming.to_vec());
        let added = cleaned.len();
        return BackupMergeResult {
            merged: cleaned,
            added_count: added,
            duplicate_count: 0,
        };
    }
    if incoming.is_empty() {
        return BackupMergeResult {
            merged: local.to_vec(),
            added_count: 0,
            duplicate_count: 0,
        };
    }

    let mut stitched: Option<Vec<GachaRecord>> = None;

    // Case 1: local top appears in incoming
    let max_anchor_1 = ANCHOR_BASE.min(local.len());
    for anchor_len in (1..=max_anchor_1).rev() {
        if let Some(j) = find_contiguous_alignment(incoming, local, anchor_len) {
            let overlap_len = local.len().min(incoming.len() - j);
            if overlap_equals(incoming, j, local, overlap_len) {
                let older_start = (j + local.len()).min(incoming.len());
                let mut buf = Vec::with_capacity(j + local.len() + (incoming.len() - older_start));
                buf.extend_from_slice(&incoming[..j]);
                buf.extend_from_slice(local);
                buf.extend_from_slice(&incoming[older_start..]);
                stitched = Some(buf);
                break;
            }
        }
    }

    // Case 2: incoming top appears in local
    if stitched.is_none() {
        let max_anchor_2 = ANCHOR_BASE.min(incoming.len());
        for anchor_len in (1..=max_anchor_2).rev() {
            if let Some(i) = find_contiguous_alignment(local, incoming, anchor_len) {
                let overlap_len = incoming.len().min(local.len() - i);
                if overlap_equals(local, i, incoming, overlap_len) {
                    let older_start = (local.len() - i).min(incoming.len());
                    let mut buf = Vec::with_capacity(local.len() + (incoming.len() - older_start));
                    buf.extend_from_slice(local);
                    buf.extend_from_slice(&incoming[older_start..]);
                    stitched = Some(buf);
                    break;
                }
            }
        }
    }

    // Case 3: gap-tolerant SCS fallback
    let stitched = stitched.unwrap_or_else(|| merge_by_supersequence(local, incoming));
    let capped = cap_multiplicity(stitched, local, incoming);
    let merged = drop_superseded_synthetic(capped);
    let added_count = merged.len().saturating_sub(local.len());
    let duplicate_count = incoming.len().saturating_sub(added_count);

    BackupMergeResult {
        merged,
        added_count,
        duplicate_count,
    }
}
