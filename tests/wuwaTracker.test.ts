import { describe, expect, it } from 'vitest'
import {
  parseWuwaTrackerJson,
  serverCstToUtcIso,
  toWuwaTrackerJson,
  utcIsoToServerCst,
  type WuwaTrackerExport
} from '@games/wuwa/wuwaTracker'

describe('WuWa Tracker JSON import/export & UTC<->CST conversion', () => {
  it('round-trips UTC ISO timestamps and CST (+8h) server wall-clock strings accurately', () => {
    const utc = '2026-05-21T02:39:03.000Z'
    const cst = utcIsoToServerCst(utc)
    expect(cst).toBe('2026-05-21 10:39:03')
    expect(serverCstToUtcIso(cst)).toBe(utc)
  })

  it('backfills missing resourceId from same-file entries and assigns deterministic negative IDs otherwise', () => {
    const sample: WuwaTrackerExport = {
      playerId: '701234567',
      pulls: [
        // Oldest-first ordering in WuWa Tracker export
        {
          cardPoolType: 1,
          resourceId: null,
          qualityLevel: 5,
          name: 'Verina',
          time: '2026-05-01T00:00:00.000Z'
        },
        {
          cardPoolType: 1,
          resourceId: 1503,
          qualityLevel: 5,
          name: 'Verina',
          time: '2026-05-02T00:00:00.000Z'
        },
        {
          cardPoolType: 1,
          qualityLevel: 4,
          name: 'Legacy Unknown Item',
          time: '2026-05-03T00:00:00.000Z'
        },
        {
          // Unknown cardPoolType should be filtered out
          cardPoolType: 999,
          resourceId: 9999,
          qualityLevel: 5,
          name: 'Invalid Pool Item',
          time: '2026-05-04T00:00:00.000Z'
        }
      ]
    }

    const parsed = parseWuwaTrackerJson(sample)
    expect(parsed.uid).toBe('701234567')
    expect(parsed.serverRegion).toBe('global')
    expect(Object.keys(parsed.pools)).toEqual(['1'])

    const pool1 = parsed.pools['1']
    expect(pool1).toHaveLength(3)
    // Reversed to newest-first
    expect(pool1[0].name).toBe('Legacy Unknown Item')
    expect(pool1[0].resourceId).toBeLessThan(0)
    expect(pool1[0].time).toBe('2026-05-03 08:00:00')

    // Backfilled from same-file Verina -> 1503
    expect(pool1[1].resourceId).toBe(1503)
    expect(pool1[2].resourceId).toBe(1503)

    // Export back to WuWa Tracker format
    const exported = toWuwaTrackerJson(parsed)
    expect(exported.playerId).toBe('701234567')
    expect(exported.pulls).toHaveLength(3)
    expect(exported.pulls[0].time).toBe('2026-05-03T00:00:00.000Z')
    // Synthetic negative ID omitted on export
    expect(exported.pulls[0].resourceId).toBeUndefined()
    expect(exported.pulls[1].resourceId).toBe(1503)
  })
})
