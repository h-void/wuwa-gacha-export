import { describe, expect, it } from 'vitest'
import {
  mergeBackupRecords,
  mergeIncrementalRecords,
  syntheticResourceIdForName
} from '@shared/mergeRecords'
import type { GachaRecord } from '@shared/types'

function rec(
  time: string,
  resourceId: number,
  name: string,
  qualityLevel = 3,
  pool = '1'
): GachaRecord {
  return {
    cardPoolType: pool,
    resourceId,
    qualityLevel,
    resourceType: resourceId < 100000 ? '角色' : '武器',
    name,
    count: 1,
    time
  }
}

describe('ID-less gacha record sequence merging', () => {
  it('preserves identical duplicate 3-star weapons within the same 10-pull timestamp', () => {
    // Newest-first: three identical 3-star weapons pulled in the same second
    const existing: GachaRecord[] = [
      rec('2026-05-01 12:00:00', 21020023, '源能迅刀·测贰', 3),
      rec('2026-05-01 12:00:00', 21020023, '源能迅刀·测贰', 3),
      rec('2026-05-01 12:00:00', 21020023, '源能迅刀·测贰', 3),
      rec('2026-05-01 12:00:00', 1601, '桃祈', 4)
    ]

    const fresh: GachaRecord[] = [
      rec('2026-05-02 09:00:00', 1211, '达妮娅', 5),
      ...existing
    ]

    const res = mergeIncrementalRecords(fresh, existing)
    expect(res.hasGap).toBe(false)
    expect(res.addedCount).toBe(1)
    expect(res.merged).toHaveLength(5)
    expect(res.merged.filter((r) => r.resourceId === 21020023)).toHaveLength(3)
  })

  it('aligns records across different game languages via language-agnostic fingerprint', () => {
    const existingZh: GachaRecord[] = [
      rec('2026-05-01 12:00:00', 1503, '维里奈', 5),
      rec('2026-05-01 12:00:00', 1601, '桃祈', 4),
      rec('2026-05-01 12:00:00', 21020023, '源能迅刀·测贰', 3)
    ]

    const freshEn: GachaRecord[] = [
      rec('2026-05-03 18:00:00', 1211, 'Denia', 5),
      rec('2026-05-01 12:00:00', 1503, 'Verina', 5),
      rec('2026-05-01 12:00:00', 1601, 'Taoqi', 4),
      rec('2026-05-01 12:00:00', 21020023, 'Sword of Voyager', 3)
    ]

    const res = mergeIncrementalRecords(freshEn, existingZh)
    expect(res.addedCount).toBe(1)
    expect(res.merged).toHaveLength(4)
    // Preserves existing localized entries in overlap
    expect(res.merged[1].name).toBe('维里奈')
  })

  it('preserves older local records and flags hasGap on >180 day disjoint window', () => {
    const existing: GachaRecord[] = [
      rec('2025-01-10 10:00:00', 1503, '维里奈', 5),
      rec('2025-01-10 10:00:00', 21020023, '源能迅刀', 3)
    ]
    const fresh: GachaRecord[] = [
      rec('2026-09-01 10:00:00', 1211, '达妮娅', 5)
    ]

    const res = mergeIncrementalRecords(fresh, existing)
    expect(res.hasGap).toBe(true)
    expect(res.addedCount).toBe(1)
    expect(res.merged).toHaveLength(3)
    expect(res.merged[0].time).toBe('2026-09-01 10:00:00')
    expect(res.merged[2].time).toBe('2025-01-10 10:00:00')
  })

  it('merges non-contiguous backups with SCS without duplicating overlapping items', () => {
    const a = rec('2026-05-05 10:00:00', 1211, 'Denia', 5)
    const b = rec('2026-05-04 10:00:00', 1601, 'Taoqi', 4)
    const c = rec('2026-05-03 10:00:00', 21020023, 'Sword', 3)
    const d = rec('2026-05-02 10:00:00', 1503, 'Verina', 5)

    // Local is missing `b`; incoming is missing `c`
    const local = [a, c, d]
    const incoming = [a, b, d]

    const res = mergeBackupRecords(local, incoming)
    expect(res.merged).toHaveLength(4)
    expect(res.addedCount).toBe(1)
    expect(res.merged.map((x) => x.resourceId)).toEqual([1211, 1601, 21020023, 1503])
  })

  it('heals legacy negative synthetic resourceId when real official record arrives', () => {
    const synthId = syntheticResourceIdForName('Verina')
    const localWithSynthetic = [rec('2026-05-01 12:00:00', synthId, 'Verina', 5)]
    const incomingReal = [rec('2026-05-01 12:00:00', 1503, 'Verina', 5)]

    const res = mergeBackupRecords(localWithSynthetic, incomingReal)
    expect(res.merged).toHaveLength(1)
    expect(res.merged[0].resourceId).toBe(1503)
  })
})
