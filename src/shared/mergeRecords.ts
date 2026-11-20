import type { GachaRecord } from './types'

const ANCHOR_BASE = 3

/**
 * Deterministic negative synthetic resourceId helper for third-party imports
 * (e.g., legacy WuWa Tracker files missing resourceId). Real Kuro resourceIds
 * are always strictly positive integers.
 */
export function isSyntheticResourceId(resourceId: number): boolean {
  return !Number.isFinite(resourceId) || resourceId <= 0
}

export function syntheticResourceIdForName(name: string): number {
  let hash = 2166136261
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const positive = (hash >>> 0) || 1
  return -positive
}

/**
 * Language-agnostic record alignment predicate.
 * Deliberately excludes `name` and `resourceType` so switching game language
 * still aligns historical pulls accurately.
 */
export function recordEquals(a: GachaRecord, b: GachaRecord): boolean {
  return (
    a.time === b.time &&
    Number(a.resourceId) === Number(b.resourceId) &&
    Number(a.qualityLevel) === Number(b.qualityLevel) &&
    Number(a.count || 1) === Number(b.count || 1)
  )
}

function fingerprint(r: GachaRecord): string {
  return `${r.time}|${Number(r.resourceId)}|${Number(r.qualityLevel)}|${Number(r.count || 1)}`
}

function healKey(r: GachaRecord): string {
  return `${r.time}|${Number(r.qualityLevel)}|${Number(r.count || 1)}|${r.name}`
}

function findContiguousAlignment(
  haystack: GachaRecord[],
  needle: GachaRecord[],
  anchorLen: number
): number | null {
  const maxStart = haystack.length - anchorLen
  for (let start = 0; start <= maxStart; start++) {
    let matched = true
    for (let k = 0; k < anchorLen; k++) {
      if (!recordEquals(haystack[start + k], needle[k])) {
        matched = false
        break
      }
    }
    if (matched) return start
  }
  return null
}

function overlapEquals(
  a: GachaRecord[],
  aStart: number,
  b: GachaRecord[],
  len: number
): boolean {
  for (let k = 0; k < len; k++) {
    if (!recordEquals(a[aStart + k], b[k])) return false
  }
  return true
}

/**
 * Removes synthetic-ID records whenever a real positive-ID record exists with
 * identical (time, qualityLevel, count, name). Prevents duplicates when a user
 * imports legacy WuWa Tracker records first and later refreshes from the official API.
 */
export function dropSupersededSynthetic(records: GachaRecord[]): GachaRecord[] {
  const realKeys = new Set<string>()
  for (const r of records) {
    if (!isSyntheticResourceId(r.resourceId)) {
      realKeys.add(healKey(r))
    }
  }
  if (realKeys.size === 0) return records
  return records.filter(
    (r) => !isSyntheticResourceId(r.resourceId) || !realKeys.has(healKey(r))
  )
}

/**
 * Caps each fingerprint's occurrence count in `merged` to max(localCount, incomingCount).
 * Preserves duplicate items within the same 10-pull while eliminating any SCS-induced duplicates.
 */
function capMultiplicity(
  merged: GachaRecord[],
  local: GachaRecord[],
  incoming: GachaRecord[]
): GachaRecord[] {
  const localCounts = new Map<string, number>()
  for (const r of local) {
    const k = fingerprint(r)
    localCounts.set(k, (localCounts.get(k) ?? 0) + 1)
  }
  const incomingCounts = new Map<string, number>()
  for (const r of incoming) {
    const k = fingerprint(r)
    incomingCounts.set(k, (incomingCounts.get(k) ?? 0) + 1)
  }

  const emitted = new Map<string, number>()
  const result: GachaRecord[] = []
  for (const r of merged) {
    const k = fingerprint(r)
    const limit = Math.max(localCounts.get(k) ?? 0, incomingCounts.get(k) ?? 0)
    const used = emitted.get(k) ?? 0
    if (used < limit) {
      result.push(r)
      emitted.set(k, used + 1)
    }
  }
  return result
}

/**
 * Shortest Common Supersequence (SCS) merge for two newest-first sequences
 * when no contiguous overlap exists (e.g., mid-history gap or 3rd-party partial backup).
 */
function mergeBySupersequence(
  local: GachaRecord[],
  incoming: GachaRecord[]
): GachaRecord[] {
  const n = local.length
  const m = incoming.length

  // Guard memory on extreme sizes; fall back to timestamp-ordered merge if huge
  if (n * m > 4_000_000) {
    return mergeByTimestampFallback(local, incoming)
  }

  const dp: Int32Array[] = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (recordEquals(local[i], incoming[j])) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1]
      }
    }
  }

  const merged: GachaRecord[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (recordEquals(local[i], incoming[j])) {
      merged.push(local[i])
      i++
      j++
    } else if (dp[i + 1][j] > dp[i][j + 1]) {
      merged.push(local[i++])
    } else if (dp[i + 1][j] < dp[i][j + 1]) {
      merged.push(incoming[j++])
    } else {
      // Tie-breaker: newer timestamp first (newest-first invariant), local wins on equal time
      if (incoming[j].time > local[i].time) {
        merged.push(incoming[j++])
      } else {
        merged.push(local[i++])
      }
    }
  }
  while (i < n) merged.push(local[i++])
  while (j < m) merged.push(incoming[j++])
  return merged
}

function mergeByTimestampFallback(
  local: GachaRecord[],
  incoming: GachaRecord[]
): GachaRecord[] {
  const merged: GachaRecord[] = []
  let i = 0
  let j = 0
  while (i < local.length && j < incoming.length) {
    if (recordEquals(local[i], incoming[j])) {
      merged.push(local[i])
      i++
      j++
    } else if (incoming[j].time > local[i].time) {
      merged.push(incoming[j++])
    } else {
      merged.push(local[i++])
    }
  }
  while (i < local.length) merged.push(local[i++])
  while (j < incoming.length) merged.push(incoming[j++])
  return merged
}

export interface IncrementalMergeResult {
  merged: GachaRecord[]
  addedCount: number
  hasGap: boolean
}

/**
 * Merges a freshly fetched newest-first API list (`fresh`) onto existing local history (`existing`).
 *
 * Strategy:
 * 1. Find contiguous anchor of length K (3 -> 2 -> 1) from top of `existing` in `fresh`.
 * 2. Prepend `fresh[0 .. alignIndex)` ahead of `existing` (preserving 10-pull duplicates & order).
 * 3. If no anchor matches:
 *    - If `fresh` is strictly newer than `existing` (e.g., >180 day gap), concatenate `[...fresh, ...existing]`
 *      and mark `hasGap = true` so older local records are preserved rather than overwritten.
 *    - Otherwise fall back to two-way backup merge (handles synthetic-ID healing & overlapping ranges).
 */
export function mergeIncrementalRecords(
  fresh: GachaRecord[],
  existing: GachaRecord[]
): IncrementalMergeResult {
  if (existing.length === 0) {
    return { merged: [...fresh], addedCount: fresh.length, hasGap: false }
  }
  if (fresh.length === 0) {
    return { merged: [...existing], addedCount: 0, hasGap: false }
  }

  const maxAnchor = Math.min(ANCHOR_BASE, existing.length)
  for (let anchorLen = maxAnchor; anchorLen >= 1; anchorLen--) {
    const alignIndex = findContiguousAlignment(fresh, existing, anchorLen)
    if (alignIndex !== null) {
      const newOnes = fresh.slice(0, alignIndex)
      const merged = dropSupersededSynthetic([...newOnes, ...existing])
      return {
        merged,
        addedCount: Math.max(0, merged.length - existing.length),
        hasGap: false
      }
    }
  }

  // Check for clean >180-day disjoint gap: oldest fresh strictly after newest existing
  const oldestFreshTime = fresh[fresh.length - 1].time
  const newestExistingTime = existing[0].time
  if (oldestFreshTime > newestExistingTime) {
    const merged = [...fresh, ...existing]
    return { merged, addedCount: fresh.length, hasGap: true }
  }

  // Fallback for synthetic IDs or non-contiguous overlap
  const twoWay = mergeBackupRecords(existing, fresh)
  return {
    merged: twoWay.merged,
    addedCount: twoWay.addedCount,
    hasGap: false
  }
}

export interface BackupMergeResult {
  merged: GachaRecord[]
  addedCount: number
  duplicateCount: number
}

/**
 * Non-destructive two-way merge for importing native JSON or WuWa Tracker backups.
 * Both `local` and `incoming` are newest-first for the same UID & pool.
 */
export function mergeBackupRecords(
  local: GachaRecord[],
  incoming: GachaRecord[]
): BackupMergeResult {
  if (local.length === 0) {
    const cleaned = dropSupersededSynthetic([...incoming])
    return { merged: cleaned, addedCount: cleaned.length, duplicateCount: 0 }
  }
  if (incoming.length === 0) {
    return { merged: [...local], addedCount: 0, duplicateCount: 0 }
  }

  let stitched: GachaRecord[] | null = null

  // Case 1: local top appears in incoming (incoming is newer or covers local)
  const maxAnchor1 = Math.min(ANCHOR_BASE, local.length)
  for (let anchorLen = maxAnchor1; anchorLen >= 1; anchorLen--) {
    const j = findContiguousAlignment(incoming, local, anchorLen)
    if (j !== null) {
      const overlapLen = Math.min(local.length, incoming.length - j)
      if (overlapEquals(incoming, j, local, overlapLen)) {
        const olderStart = Math.min(j + local.length, incoming.length)
        stitched = [
          ...incoming.slice(0, j),
          ...local,
          ...incoming.slice(olderStart)
        ]
        break
      }
    }
  }

  // Case 2: incoming top appears in local (incoming is older or subset of local)
  if (!stitched) {
    const maxAnchor2 = Math.min(ANCHOR_BASE, incoming.length)
    for (let anchorLen = maxAnchor2; anchorLen >= 1; anchorLen--) {
      const i = findContiguousAlignment(local, incoming, anchorLen)
      if (i !== null) {
        const overlapLen = Math.min(incoming.length, local.length - i)
        if (overlapEquals(local, i, incoming, overlapLen)) {
          const olderStart = Math.min(local.length - i, incoming.length)
          stitched = [...local, ...incoming.slice(olderStart)]
          break
        }
      }
    }
  }

  // Case 3: gap-tolerant SCS fallback
  if (!stitched) {
    stitched = mergeBySupersequence(local, incoming)
  }

  const capped = capMultiplicity(stitched, local, incoming)
  const merged = dropSupersededSynthetic(capped)
  const addedCount = Math.max(0, merged.length - local.length)
  const duplicateCount = Math.max(0, incoming.length - addedCount)
  return { merged, addedCount, duplicateCount }
}
