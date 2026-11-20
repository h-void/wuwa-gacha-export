import { describe, expect, it } from 'vitest'
import { wuwaConfig } from '@games/wuwa/config'
import { computeAccountStats, computePoolStats } from '@shared/stats'
import type { AccountData, GachaRecord } from '@shared/types'

function pull(
  time: string,
  qualityLevel: number,
  resourceId: number,
  name: string,
  poolId = '1',
  resourceType = '角色'
): GachaRecord {
  return {
    cardPoolType: poolId,
    resourceId,
    qualityLevel,
    resourceType,
    name,
    count: 1,
    time
  }
}

describe('Wuthering Waves pity & 50/50 statistics', () => {
  it('excludes guaranteed 5-star after a loss from 50/50 denominator and computes UP cycle cost', () => {
    // Chronological order:
    // 1..9: 3-star, 10: Verina (1503, LOST 50/50) -> 10 pulls
    // 11..29: 3-star, 30: Featured (1211, GUARANTEED) -> 20 pulls (UP cycle = 30 pulls)
    // 31..39: 3-star, 40: Featured (1212, WON 50/50) -> 10 pulls (UP cycle = 10 pulls)
    // 41..45: 3-star -> current pity5 = 5, pity4 = 5, not guaranteed
    const chronological: GachaRecord[] = []
    for (let i = 1; i <= 45; i++) {
      const ts = `2026-05-01 00:00:${String(i).padStart(2, '0')}`
      if (i === 10) {
        chronological.push(pull(ts, 5, 1503, '维里奈'))
      } else if (i === 30) {
        chronological.push(pull(ts, 5, 1211, '达妮娅'))
      } else if (i === 40) {
        chronological.push(pull(ts, 5, 1212, '限定角色B'))
      } else {
        chronological.push(pull(ts, 3, 21020023, '三星武器', '1', '武器'))
      }
    }

    // Store newest-first as required by AccountData
    const newestFirst = [...chronological].reverse()
    const pool1Config = wuwaConfig.pools.find((p) => p.id === '1')!
    const stats = computePoolStats(newestFirst, pool1Config, wuwaConfig)

    expect(stats.totalPulls).toBe(45)
    expect(stats.currencySpent).toBe(45 * 160)
    expect(stats.fiveStarCount).toBe(3)
    expect(stats.pity5).toBe(5)
    expect(stats.remainingPity5).toBe(75)
    // Pull #40 was 5-star, which also resets 4-star pity -> 5 pulls since pull #40
    expect(stats.pity4).toBe(5)

    // 50/50: 1 loss (#10), #30 guaranteed (excluded!), 1 win (#40) -> 50%
    expect(stats.fiftyFiftyWins).toBe(1)
    expect(stats.fiftyFiftyLosses).toBe(1)
    expect(stats.fiftyFiftyWinRate).toBeCloseTo(0.5)
    expect(stats.isNextGuaranteed).toBe(false)

    // Avg 5-star pulls = (10 + 20 + 10) / 3 = 13.333...
    expect(stats.avgPullsPerFiveStar).toBeCloseTo(40 / 3)
    // Avg limited UP cycle = (30 + 10) / 2 = 20
    expect(stats.avgPullsPerLimitedUp).toBeCloseTo(20)

    expect(stats.fiveStarHistory.map((h) => h.outcome)).toEqual([
      'lost',
      'guaranteed',
      'won'
    ])
  })

  it('tracks active guaranteed state, 50-pull beginner hard pity, and 100% weapon banner', () => {
    const account: AccountData = {
      schemaVersion: 1,
      gameId: 'wuwa',
      uid: '106485288',
      serverRegion: 'cn',
      lang: 'zh-Hans',
      updatedAt: '2026-06-01T00:00:00.000Z',
      pools: {
        // Newest-first: lost 50/50 to Calcharo (1301) on pull 1, then 3-star on pull 2
        '1': [
          pull('2026-05-10 10:00:02', 4, 21040084, '尘雲旋臂', '1', '道具'),
          pull('2026-05-10 10:00:01', 5, 1301, '卡卡罗', '1', '角色')
        ],
        // Weapon pool has no 50/50
        '2': [pull('2026-05-11 10:00:01', 5, 21010095, '限定专武', '2', '武器')],
        // Beginner pool has 50-pull hard pity
        '5': [pull('2026-05-01 10:00:01', 3, 21020023, '三星武器', '5', '武器')]
      }
    }

    const overview = computeAccountStats(account, wuwaConfig)
    expect(overview.totalPulls).toBe(4)
    expect(overview.orderedPoolIds).toEqual(['1', '2', '5'])

    // Pool 1: active guaranteed, 4-star item reset pity4 to 0
    expect(overview.pools['1'].isNextGuaranteed).toBe(true)
    expect(overview.pools['1'].pity4).toBe(0)
    expect(overview.pools['1'].fourStarCount).toBe(1)

    // Pool 2: no 50/50 tracking
    expect(overview.pools['2'].hasFiftyFifty).toBe(false)
    expect(overview.pools['2'].fiftyFiftyWinRate).toBeNull()
    expect(overview.pools['2'].fiveStarHistory[0].outcome).toBe('na')

    // Pool 5: 50 hard pity -> 49 remaining
    expect(overview.pools['5'].hardPity5).toBe(50)
    expect(overview.pools['5'].remainingPity5).toBe(49)
  })
})
