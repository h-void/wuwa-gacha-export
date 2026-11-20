import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { SavedLogLocation } from '@shared/types'

const execFileAsync = promisify(execFile)

const WINDOWS_UNINSTALL_KEYS = [
  'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\KRInstall Wuthering Waves',
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\KRInstall Wuthering Waves',
  'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\KRInstall Wuthering Waves',
  'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\KRInstall Wuthering Waves Overseas',
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\KRInstall Wuthering Waves Overseas',
  'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\KRInstall Wuthering Waves Overseas'
]

function normalizeGameDirToLogPath(candidate: string): string[] {
  const cleaned = candidate.trim().replace(/^["']|["']$/g, '')
  if (!cleaned) return []

  // If candidate already points to Client.log directly
  if (path.basename(cleaned).toLowerCase() === 'client.log') {
    return [cleaned]
  }

  return [
    path.join(cleaned, 'Client', 'Saved', 'Logs', 'Client.log'),
    path.join(cleaned, 'Wuthering Waves Game', 'Client', 'Saved', 'Logs', 'Client.log')
  ]
}

async function queryWindowsRegistryPaths(): Promise<string[]> {
  if (process.platform !== 'win32') return []
  const found: string[] = []
  for (const regKey of WINDOWS_UNINSTALL_KEYS) {
    try {
      const { stdout } = await execFileAsync('reg', ['query', regKey, '/v', 'InstallPath'], {
        timeout: 3000,
        windowsHide: true
      })
      const match = stdout.match(/InstallPath\s+REG_\w+\s+(.+)/i)
      if (match && match[1]) {
        found.push(match[1].trim())
      }
    } catch {
      // Registry key absent; skip silently
    }
  }
  return found
}

async function queryWindowsRunningProcessPaths(): Promise<string[]> {
  if (process.platform !== 'win32') return []
  try {
    const { stdout } = await execFileAsync(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "(Get-Process -Name 'Client-Win64-Shipping' -ErrorAction SilentlyContinue).Path"
      ],
      { timeout: 4000, windowsHide: true }
    )
    const paths: string[] = []
    for (const line of stdout.split(/\r?\n/)) {
      const exePath = line.trim()
      if (!exePath) continue
      // Expected: <GameDir>\Client\Binaries\Win64\Client-Win64-Shipping.exe
      const clientIdx = exePath.toLowerCase().lastIndexOf('\\client\\binaries\\')
      if (clientIdx > 0) {
        paths.push(exePath.slice(0, clientIdx))
      }
    }
    return paths
  } catch {
    return []
  }
}

function getWindowsCommonGameDirs(): string[] {
  const drives = ['C', 'D', 'E', 'F', 'G']
  const relativeDirs = [
    'Wuthering Waves\\Wuthering Waves Game',
    'Program Files\\Wuthering Waves\\Wuthering Waves Game',
    'Program Files (x86)\\Steam\\steamapps\\common\\Wuthering Waves\\Wuthering Waves Game',
    'SteamLibrary\\steamapps\\common\\Wuthering Waves\\Wuthering Waves Game',
    'Program Files\\Epic Games\\WutheringWavesj3oWh\\Wuthering Waves Game',
    'WeGameApps\\rail_apps\\Wuthering Waves\\Wuthering Waves Game',
    'WeGameApps\\rail_apps\\鸣潮\\Wuthering Waves Game',
    '鸣潮\\Wuthering Waves Game'
  ]
  const out: string[] = []
  for (const drive of drives) {
    for (const rel of relativeDirs) {
      out.push(`${drive}:\\${rel}`)
    }
  }
  return out
}

async function getMacOsCandidateLogs(): Promise<string[]> {
  const home = os.homedir()
  const candidates: string[] = [
    path.join(
      home,
      'Library',
      'Containers',
      'com.kurogame.wutheringwaves.global',
      'Data',
      'Library',
      'Logs',
      'Client',
      'Client.log'
    ),
    path.join(home, 'Library', 'Client', 'Saved', 'Logs', 'Client.log'),
    path.join(home, 'Library', 'Logs', 'Client', 'Client.log')
  ]

  // Scan Containers for any com.kurogame.wutheringwaves* (CN / Global / alternate bundle IDs)
  const containersDir = path.join(home, 'Library', 'Containers')
  try {
    const entries = await fs.readdir(containersDir)
    for (const entry of entries) {
      if (entry.toLowerCase().includes('wutheringwaves') || entry.toLowerCase().includes('kurogame')) {
        candidates.push(
          path.join(containersDir, entry, 'Data', 'Library', 'Logs', 'Client', 'Client.log'),
          path.join(containersDir, entry, 'Data', 'Library', 'Client', 'Saved', 'Logs', 'Client.log')
        )
      }
    }
  } catch {
    // Ignore permission or missing directory errors
  }
  return candidates
}

function getLinuxCandidateLogs(): string[] {
  const home = os.homedir()
  return [
    path.join(
      home,
      '.local',
      'share',
      'Steam',
      'steamapps',
      'common',
      'Wuthering Waves',
      'Wuthering Waves Game',
      'Client',
      'Saved',
      'Logs',
      'Client.log'
    )
  ]
}

async function statIfFile(filePath: string): Promise<number | null> {
  try {
    const st = await fs.stat(filePath)
    return st.isFile() ? st.mtimeMs : null
  } catch {
    return null
  }
}

/**
 * Discovers all existing Wuthering Waves `Client.log` files on the current machine,
 * sorted from most recently modified to oldest.
 */
export async function locateClientLogs(savedPaths: string[] = []): Promise<SavedLogLocation[]> {
  const results = new Map<string, SavedLogLocation>()

  const consider = async (
    rawCandidate: string,
    source: SavedLogLocation['source']
  ): Promise<void> => {
    for (const logPath of normalizeGameDirToLogPath(rawCandidate)) {
      const normalizedKey = process.platform === 'win32' ? logPath.toLowerCase() : logPath
      if (results.has(normalizedKey)) continue
      const mtimeMs = await statIfFile(logPath)
      if (mtimeMs !== null) {
        results.set(normalizedKey, { path: logPath, source, mtimeMs })
      }
    }
  }

  for (const saved of savedPaths) {
    await consider(saved, 'setting')
  }

  if (process.platform === 'win32') {
    const [regPaths, procPaths] = await Promise.all([
      queryWindowsRegistryPaths(),
      queryWindowsRunningProcessPaths()
    ])
    for (const p of procPaths) await consider(p, 'process')
    for (const p of regPaths) await consider(p, 'registry')
    for (const p of getWindowsCommonGameDirs()) await consider(p, 'common')
  } else if (process.platform === 'darwin') {
    for (const p of await getMacOsCandidateLogs()) await consider(p, 'macos')
  } else {
    for (const p of getLinuxCandidateLogs()) await consider(p, 'common')
  }

  return Array.from(results.values()).sort((a, b) => b.mtimeMs - a.mtimeMs)
}

/**
 * Reads `Client.log` safely even while the game process holds it open for writing.
 */
export async function readLogBufferSafely(logPath: string): Promise<Uint8Array> {
  try {
    return await fs.readFile(logPath)
  } catch (err) {
    // Fallback for Windows file-sharing locks: copy to temp file and read
    const tmpFile = path.join(
      os.tmpdir(),
      `wuwa-gacha-log-${Date.now()}-${Math.random().toString(16).slice(2)}.log`
    )
    try {
      await fs.copyFile(logPath, tmpFile)
      return await fs.readFile(tmpFile)
    } catch {
      throw err
    } finally {
      await fs.unlink(tmpFile).catch(() => {})
    }
  }
}
