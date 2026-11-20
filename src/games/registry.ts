import type { GameConfig, GameId } from '@shared/types'
import { wuwaConfig } from './wuwa/config'

export const GAME_IDS: GameId[] = ['wuwa']

export const GAMES: Record<GameId, GameConfig> = {
  wuwa: wuwaConfig
}

export function getGameConfig(gameId: GameId = 'wuwa'): GameConfig {
  return GAMES[gameId] ?? GAMES.wuwa
}

export function listGames(): GameConfig[] {
  return GAME_IDS.map((id) => GAMES[id])
}
