/// <reference types="vite/client" />
import type { WuwaGachaBridge } from '@shared/types'

declare global {
  interface Window {
    wuwaGacha: WuwaGachaBridge
  }
}

export {}
