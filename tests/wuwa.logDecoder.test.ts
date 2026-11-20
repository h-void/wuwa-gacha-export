import { describe, expect, it, vi } from 'vitest'
import { CN_API_ENDPOINT, GLOBAL_API_ENDPOINT } from '@games/wuwa/config'
import { fetchAllWuwaPools, getApiEndpoint, KuroApiError } from '@games/wuwa/fetcher'
import {
  decodeClientLogXor,
  encodeClientLogXorForTest,
  extractConveneUrlFromLogBuffer,
  extractConveneUrlFromText,
  parseConveneUrl
} from '@games/wuwa/logDecoder'

const SAMPLE_CN_URL =
  'https://aki-gm-resources.aki-game.com/aki/gacha/index.html#/record?svr_id=76402e5b20be2c39f095a152090afddc&player_id=106485288&lang=zh-Hans&gacha_id=100074&gacha_type=1&svr_area=cn&record_id=acdf99a1891e329555d37279a48f68ba&resources_id=c9fbcd24b02d54c175875b81513cfacc&platform=PC'

const SAMPLE_GLOBAL_URL =
  'https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=86d5a1234567890&player_id=701234567&lang=zh-Hant&gacha_id=100074&gacha_type=1&svr_area=global&record_id=0632abcdef&resources_id=2e23abcdef2768'

describe('Wuthering Waves Client.log XOR decoder & URL parser', () => {
  it('decodes v3.4+ XOR-encrypted Client.log with BOM and extracts latest OpenWebView URL', () => {
    const olderUrl = SAMPLE_CN_URL.replace('acdf99a1891e329555d37279a48f68ba', 'old_token_111')
    const plainLog = [
      `[2026.07.30-10.00.00:000] LogWebView: OpenWebView: sdkJson: {"url":"${olderUrl.replace(/&/g, '\\u0026')}"}`,
      `[2026.07.30-12.30.45:123] LogWebView: OpenWebView: sdkJson: {"url":"${SAMPLE_CN_URL.replace(/&/g, '\\u0026')}"}`
    ].join('\n')

    const encrypted = encodeClientLogXorForTest(plainLog, true)
    expect(decodeClientLogXor(encrypted)).toBe(plainLog)

    const extracted = extractConveneUrlFromLogBuffer(encrypted)
    expect(extracted).toBe(SAMPLE_CN_URL)
  })

  it('supports legacy plaintext Client.log without XOR encryption', () => {
    const plainLog = `some startup text\n${SAMPLE_GLOBAL_URL}\nclosing text`
    const raw = new TextEncoder().encode(plainLog)
    expect(extractConveneUrlFromLogBuffer(raw)).toBe(SAMPLE_GLOBAL_URL)
  })

  it('trims trailing non-ASCII punctuation from shared text', () => {
    const shared = `我的唤取链接：${SAMPLE_GLOBAL_URL}，请查收！`
    expect(extractConveneUrlFromText(shared)).toBe(SAMPLE_GLOBAL_URL)
  })

  it('parses Cloud WuWa URLs where hash fragment params override top-level query params', () => {
    const cloudUrl =
      'https://aki-gm-resources.aki-game.com/aki/gacha/index.html?player_id=old&record_id=stale&resources_id=oldpool&svr_id=oldsvr&lang=en#/record?player_id=106485288&record_id=fresh_token&resources_id=fresh_pool&svr_id=cn_svr&lang=zh-Hans'
    const cred = parseConveneUrl(cloudUrl)
    expect(cred.playerId).toBe('106485288')
    expect(cred.recordId).toBe('fresh_token')
    expect(cred.cardPoolId).toBe('fresh_pool')
    expect(cred.serverId).toBe('cn_svr')
    expect(cred.languageCode).toBe('zh-Hans')
    expect(cred.serverRegion).toBe('cn')
    expect(getApiEndpoint(cred)).toBe(CN_API_ENDPOINT)
  })

  it('routes global URLs to aki-game2.net endpoint', () => {
    const cred = parseConveneUrl(SAMPLE_GLOBAL_URL)
    expect(cred.serverRegion).toBe('global')
    expect(getApiEndpoint(cred)).toBe(GLOBAL_API_ENDPOINT)
  })

  it('throws clear error when required parameters are missing', () => {
    expect(() =>
      parseConveneUrl('https://aki-gm-resources.aki-game.com/aki/gacha/index.html#/record?player_id=123')
    ).toThrow(/svr_id/)
  })

  it('fetches all 13 pools with forced requested poolId and surfaces KuroApiError on code != 0', async () => {
    const cred = parseConveneUrl(SAMPLE_CN_URL)
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { cardPoolType: number }
      const data =
        body.cardPoolType === 1
          ? [
              {
                cardPoolType: '角色精准调谐',
                resourceId: 1211,
                qualityLevel: 5,
                resourceType: '角色',
                name: '达妮娅',
                count: 1,
                time: '2026-05-21 10:39:03'
              }
            ]
          : []
      return new Response(JSON.stringify({ code: 0, message: 'success', data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    })

    const pools = await fetchAllWuwaPools(cred, {
      rateLimitMs: 0,
      fetchImpl: mockFetch as unknown as typeof fetch
    })

    expect(mockFetch).toHaveBeenCalledTimes(13)
    expect(pools['1']).toHaveLength(1)
    expect(pools['1'][0].cardPoolType).toBe('1')
    expect(pools['1'][0].name).toBe('达妮娅')

    const expiredFetch = vi.fn(async () =>
      new Response(JSON.stringify({ code: -1, message: '请求游戏获取日志异常!', data: [] }), {
        status: 200
      })
    )
    await expect(
      fetchAllWuwaPools(cred, {
        rateLimitMs: 0,
        fetchImpl: expiredFetch as unknown as typeof fetch
      })
    ).rejects.toThrow(KuroApiError)
  })
})
