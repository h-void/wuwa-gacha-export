import type { GameConfig, PoolConfig } from '@shared/types'

export const CN_API_ENDPOINT = 'https://gmserver-api.aki-game2.com/gacha/record/query'
export const GLOBAL_API_ENDPOINT = 'https://gmserver-api.aki-game2.net/gacha/record/query'
export const CLOUD_WUWA_URL = 'https://mc.kurogames.com/cloud/index.html#/'

/**
 * Standard 5-star Resonator resourceIds (language-agnostic 50/50 loss check):
 * 1104 Lingyang (凌阳), 1203 Encore (安可), 1301 Calcharo (卡卡罗),
 * 1405 Jianxin (鉴心), 1503 Verina (维里奈).
 */
export const WUWA_STANDARD_FIVE_STAR_CHAR_IDS = [1104, 1203, 1301, 1405, 1503]

export const WUWA_POOLS: PoolConfig[] = [
  {
    id: '1',
    numericId: 1,
    names: {
      'zh-CN': '角色活动唤取',
      'zh-TW': '角色活動喚取',
      'en-US': 'Featured Resonator Convene'
    },
    shortNames: {
      'zh-CN': '角色活动',
      'zh-TW': '角色活動',
      'en-US': 'Featured Resonator'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: 'featured'
  },
  {
    id: '2',
    numericId: 2,
    names: {
      'zh-CN': '武器活动唤取',
      'zh-TW': '武器活動喚取',
      'en-US': 'Featured Weapon Convene'
    },
    shortNames: {
      'zh-CN': '武器活动',
      'zh-TW': '武器活動',
      'en-US': 'Featured Weapon'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: 'featured'
  },
  {
    id: '3',
    numericId: 3,
    names: {
      'zh-CN': '角色常驻唤取',
      'zh-TW': '角色常駐喚取',
      'en-US': 'Standard Resonator Convene'
    },
    shortNames: {
      'zh-CN': '角色常驻',
      'zh-TW': '角色常駐',
      'en-US': 'Standard Resonator'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: 'standard'
  },
  {
    id: '4',
    numericId: 4,
    names: {
      'zh-CN': '武器常驻唤取',
      'zh-TW': '武器常駐喚取',
      'en-US': 'Standard Weapon Convene'
    },
    shortNames: {
      'zh-CN': '武器常驻',
      'zh-TW': '武器常駐',
      'en-US': 'Standard Weapon'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: 'standard'
  },
  {
    id: '5',
    numericId: 5,
    names: {
      'zh-CN': '新手唤取',
      'zh-TW': '新手喚取',
      'en-US': 'Beginner Convene'
    },
    shortNames: {
      'zh-CN': '新手唤取',
      'zh-TW': '新手喚取',
      'en-US': 'Beginner'
    },
    hardPity5: 50,
    softPity5Start: 40,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: 'beginner'
  },
  {
    id: '6',
    numericId: 6,
    names: {
      'zh-CN': '新手自选唤取',
      'zh-TW': '新手自選喚取',
      'en-US': "Beginner's Choice Convene"
    },
    shortNames: {
      'zh-CN': '新手自选',
      'zh-TW': '新手自選',
      'en-US': "Beginner's Choice"
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: 'beginner'
  },
  {
    id: '7',
    numericId: 7,
    names: {
      'zh-CN': '感恩定向唤取',
      'zh-TW': '感恩定向喚取',
      'en-US': 'Giveback Custom Convene'
    },
    shortNames: {
      'zh-CN': '感恩定向',
      'zh-TW': '感恩定向',
      'en-US': 'Giveback Custom'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    category: 'beginner'
  },
  {
    id: '8',
    numericId: 8,
    names: {
      'zh-CN': '角色新旅唤取',
      'zh-TW': '角色新旅喚取',
      'en-US': 'New Voyage Resonator Convene'
    },
    shortNames: {
      'zh-CN': '角色新旅',
      'zh-TW': '角色新旅',
      'en-US': 'New Voyage Resonator'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: 'new_voyage'
  },
  {
    id: '9',
    numericId: 9,
    names: {
      'zh-CN': '武器新旅唤取',
      'zh-TW': '武器新旅喚取',
      'en-US': 'New Voyage Weapon Convene'
    },
    shortNames: {
      'zh-CN': '武器新旅',
      'zh-TW': '武器新旅',
      'en-US': 'New Voyage Weapon'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: 'new_voyage'
  },
  {
    id: '10',
    numericId: 10,
    names: {
      'zh-CN': '角色联动唤取',
      'zh-TW': '角色聯動喚取',
      'en-US': 'Collab Resonator Convene'
    },
    shortNames: {
      'zh-CN': '角色联动',
      'zh-TW': '角色聯動',
      'en-US': 'Collab Resonator'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: 'collab'
  },
  {
    id: '11',
    numericId: 11,
    names: {
      'zh-CN': '武器联动唤取',
      'zh-TW': '武器聯動喚取',
      'en-US': 'Collab Weapon Convene'
    },
    shortNames: {
      'zh-CN': '武器联动',
      'zh-TW': '武器聯動',
      'en-US': 'Collab Weapon'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: 'collab'
  },
  {
    id: '12',
    numericId: 12,
    names: {
      'zh-CN': '角色忆旅唤取',
      'zh-TW': '角色憶旅喚取',
      'en-US': 'Reverb Resonator Convene'
    },
    shortNames: {
      'zh-CN': '角色忆旅',
      'zh-TW': '角色憶旅',
      'en-US': 'Reverb Resonator'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: true,
    category: 'reverb'
  },
  {
    id: '13',
    numericId: 13,
    names: {
      'zh-CN': '武器忆旅唤取',
      'zh-TW': '武器憶旅喚取',
      'en-US': 'Reverb Weapon Convene'
    },
    shortNames: {
      'zh-CN': '武器忆旅',
      'zh-TW': '武器憶旅',
      'en-US': 'Reverb Weapon'
    },
    hardPity5: 80,
    softPity5Start: 66,
    hardPity4: 10,
    hasFiftyFifty: false,
    isWeaponGuaranteedUp: true,
    category: 'reverb'
  }
]

export const wuwaConfig: GameConfig = {
  id: 'wuwa',
  names: {
    'zh-CN': '鸣潮',
    'zh-TW': '鳴潮',
    'en-US': 'Wuthering Waves'
  },
  currencyNames: {
    'zh-CN': '星声',
    'zh-TW': '星聲',
    'en-US': 'Astrite'
  },
  currencyPerPull: 160,
  pools: WUWA_POOLS,
  poolOrder: ['1', '2', '12', '13', '10', '11', '8', '9', '3', '4', '6', '5', '7'],
  standardFiveStarCharIds: WUWA_STANDARD_FIVE_STAR_CHAR_IDS,
  supportsCloudCapture: true,
  cloudUrl: CLOUD_WUWA_URL
}
