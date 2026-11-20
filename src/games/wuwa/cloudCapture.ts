import { BrowserWindow } from 'electron'
import { CLOUD_WUWA_URL } from './config'
import { isValidConveneUrl, parseConveneUrl } from './logDecoder'

const CLOUD_BANNER_SCRIPT = `
(() => {
  if (window.location.origin !== 'https://mc.kurogames.com' || window !== window.top) return;
  if (document.getElementById('wuwa-gacha-cloud-banner')) return;

  const banner = document.createElement('div');
  banner.id = 'wuwa-gacha-cloud-banner';
  banner.style.cssText = [
    'position:fixed', 'top:14px', 'left:50%', 'transform:translateX(-50%)',
    'z-index:2147483647', 'padding:10px 16px', 'border-radius:10px',
    'background:rgba(20,23,31,0.92)', 'color:#f5f4ef',
    'border:1px solid rgba(217,164,65,0.45)',
    'font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
    'box-shadow:0 8px 24px rgba(0,0,0,0.35)', 'pointer-events:none'
  ].join(';');
  banner.textContent = '请登录云鸣潮后打开「工具 → 唤取记录」，软件将自动捕获链接并关闭此窗口';
  document.body?.appendChild(banner);
})();
`

const IFRAME_POLL_SCRIPT = `
(() => {
  const frames = document.querySelectorAll('iframe[src*="aki-gm-resources"]');
  for (const frame of frames) {
    const src = frame.src || frame.getAttribute('src') || '';
    if (src.includes('/aki/gacha/index.html')) return src;
  }
  return '';
})();
`

/**
 * Opens an embedded Electron BrowserWindow pointing to official Cloud Wuthering Waves (CN).
 * Automatically captures the convene history URL once the user opens "工具 → 唤取记录".
 */
export function captureConveneUrlFromCloud(
  parentWindow?: BrowserWindow | null
): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false
    let pollTimer: NodeJS.Timeout | null = null

    const win = new BrowserWindow({
      width: 1120,
      height: 760,
      parent: parentWindow ?? undefined,
      title: '云鸣潮 — 自动获取唤取记录链接',
      autoHideMenuBar: true,
      webPreferences: {
        partition: 'persist:wuwa-cloud-session',
        contextIsolation: true,
        nodeIntegration: false
      }
    })

    const cleanup = (): void => {
      if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
      if (!win.isDestroyed()) {
        win.destroy()
      }
    }

    const tryCapture = (candidateUrl: string): boolean => {
      if (settled || !candidateUrl) return false
      if (!isValidConveneUrl(candidateUrl)) return false
      try {
        parseConveneUrl(candidateUrl)
        settled = true
        cleanup()
        resolve(candidateUrl)
        return true
      } catch {
        return false
      }
    }

    win.webContents.on('did-finish-load', () => {
      win.webContents.executeJavaScript(CLOUD_BANNER_SCRIPT).catch(() => {})
    })

    win.webContents.on('did-frame-navigate', (_event, url) => {
      tryCapture(url)
    })

    win.webContents.on('did-navigate-in-page', (_event, url) => {
      tryCapture(url)
    })

    // Poll iframe[src] as fallback because hash-only SPA navigations may not re-fire frame events
    pollTimer = setInterval(async () => {
      if (settled || win.isDestroyed()) return
      try {
        const src = await win.webContents.executeJavaScript(IFRAME_POLL_SCRIPT)
        if (typeof src === 'string' && src) {
          tryCapture(src)
        }
      } catch {
        // Ignore transient navigation execution errors
      }
    }, 600)

    win.on('closed', () => {
      if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }
      if (!settled) {
        settled = true
        reject(new Error('已取消云鸣潮窗口提取'))
      }
    })

    win.loadURL(CLOUD_WUWA_URL).catch((err) => {
      if (!settled) {
        settled = true
        cleanup()
        reject(err)
      }
    })
  })
}
