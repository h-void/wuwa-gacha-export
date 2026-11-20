<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { getGameConfig } from '@games/registry'
import { formatMessage, TRANSLATIONS } from '@shared/i18n'
import { computeAccountStats } from '@shared/stats'
import type {
  AccountData,
  AccountSummary,
  FetchProgressEvent,
  FetchResult,
  GameConfig,
  GameId,
  LocaleCode,
  ThemeMode
} from '@shared/types'
import TopBar from './components/TopBar.vue'
import OverviewCards from './components/OverviewCards.vue'
import PoolSelector from './components/PoolSelector.vue'
import PoolDetail from './components/PoolDetail.vue'
import FetchModal from './components/FetchModal.vue'
import EmptyState from './components/EmptyState.vue'

interface ToastItem {
  id: number
  tone: 'success' | 'error' | 'info'
  text: string
}

const games = ref<GameConfig[]>([getGameConfig('wuwa')])
const currentGame = ref<GameId>('wuwa')
const locale = ref<LocaleCode>('zh-CN')
const theme = ref<ThemeMode>('light')
const accounts = ref<AccountSummary[]>([])
const activeAccount = ref<AccountData | null>(null)
const selectedPoolId = ref<string | null>(null)

const fetchModalOpen = ref(false)
const fetchModalTab = ref<'log' | 'cloud' | 'manual'>('log')
const busy = ref(false)
const progress = ref<FetchProgressEvent | null>(null)
const isDragging = ref(false)
const toasts = ref<ToastItem[]>([])
let toastSeq = 0
let dragDepth = 0
let unsubscribeProgress: (() => void) | null = null

const t = computed(() => TRANSLATIONS[locale.value])
const currentGameConfig = computed(() =>
  games.value.find((g) => g.id === currentGame.value) ?? getGameConfig(currentGame.value)
)
const overview = computed(() =>
  activeAccount.value
    ? computeAccountStats(activeAccount.value, currentGameConfig.value)
    : null
)
const selectedPoolStats = computed(() => {
  if (!overview.value || !selectedPoolId.value) return null
  return overview.value.pools[selectedPoolId.value] ?? null
})
const selectedPoolConfig = computed(() =>
  currentGameConfig.value.pools.find((p) => p.id === selectedPoolId.value)
)

function pushToast(tone: ToastItem['tone'], text: string): void {
  const id = ++toastSeq
  toasts.value.push({ id, tone, text })
  setTimeout(() => {
    toasts.value = toasts.value.filter((item) => item.id !== id)
  }, 5200)
}

function applyTheme(mode: ThemeMode): void {
  theme.value = mode
  document.documentElement.setAttribute('data-theme', mode)
}

function syncSelectedPool(): void {
  const ids = overview.value?.orderedPoolIds ?? []
  if (ids.length === 0) {
    selectedPoolId.value = null
    return
  }
  if (!selectedPoolId.value || !ids.includes(selectedPoolId.value)) {
    selectedPoolId.value = ids[0]
  }
}

async function refreshState(): Promise<void> {
  const state = await window.wuwaGacha.getInitialState()
  games.value = state.games
  currentGame.value = state.config.currentGame
  locale.value = state.config.locale
  applyTheme(state.config.theme)
  accounts.value = state.accounts
  activeAccount.value = state.activeAccount
  syncSelectedPool()
}

function openFetchModal(tab: 'log' | 'cloud' | 'manual' = 'log'): void {
  fetchModalTab.value = tab
  fetchModalOpen.value = true
}

async function handleFetchResult(res: FetchResult): Promise<void> {
  activeAccount.value = res.account
  const state = await window.wuwaGacha.getInitialState()
  accounts.value = state.accounts
  syncSelectedPool()
  fetchModalOpen.value = false

  const msg =
    res.addedCount > 0
      ? formatMessage(t.value.fetchModal.successAdded, {
          added: res.addedCount,
          total: res.totalCount
        })
      : formatMessage(t.value.fetchModal.successNoNew, {
          total: res.totalCount
        })
  pushToast('success', msg)

  if (res.hasGapPools.length > 0) {
    pushToast(
      'info',
      formatMessage(t.value.fetchModal.gapWarning, {
        pools: res.hasGapPools.join(', ')
      })
    )
  }
}

async function runWithBusy(task: () => Promise<FetchResult>): Promise<void> {
  busy.value = true
  progress.value = null
  try {
    const res = await task()
    await handleFetchResult(res)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (!message.includes('Aborted') && !message.includes('取消')) {
      pushToast('error', `${t.value.toast.errorPrefix}${message}`)
    }
  } finally {
    busy.value = false
    progress.value = null
  }
}

function handleFetchLog(logPath?: string): void {
  runWithBusy(() => window.wuwaGacha.fetchFromLog(currentGame.value, logPath))
}

function handleFetchCloud(): void {
  runWithBusy(() => window.wuwaGacha.fetchFromCloud(currentGame.value))
}

function handleFetchUrl(rawUrl: string): void {
  runWithBusy(() => window.wuwaGacha.fetchFromUrl(currentGame.value, rawUrl))
}

async function handleQuickRefresh(): Promise<void> {
  if (!activeAccount.value) return
  fetchModalOpen.value = true
  await runWithBusy(() =>
    window.wuwaGacha.fetchFromSavedUrl(currentGame.value, activeAccount.value!.uid)
  )
}

async function handleCancelFetch(): Promise<void> {
  await window.wuwaGacha.cancelFetch()
}

async function handleSelectAccount(uid: string): Promise<void> {
  activeAccount.value = await window.wuwaGacha.selectAccount(currentGame.value, uid)
  syncSelectedPool()
}

async function handleDeleteAccount(uid: string): Promise<void> {
  const confirmed = window.confirm(
    formatMessage(t.value.app.confirmDelete, { uid })
  )
  if (!confirmed) return
  const res = await window.wuwaGacha.deleteAccount(currentGame.value, uid)
  accounts.value = res.accounts
  activeAccount.value = res.activeAccount
  syncSelectedPool()
  pushToast('info', formatMessage(t.value.toast.deleted, { uid }))
}

async function handleChangeGame(gameId: GameId): Promise<void> {
  if (gameId === currentGame.value) return
  await window.wuwaGacha.updateSettings({ currentGame: gameId })
  await refreshState()
}

async function handleChangeLocale(nextLocale: LocaleCode): Promise<void> {
  locale.value = nextLocale
  await window.wuwaGacha.updateSettings({ locale: nextLocale })
}

async function handleToggleTheme(): Promise<void> {
  const next: ThemeMode = theme.value === 'light' ? 'dark' : 'light'
  applyTheme(next)
  await window.wuwaGacha.updateSettings({ theme: next })
}

async function handleExportExcel(): Promise<void> {
  if (!activeAccount.value) return
  try {
    const res = await window.wuwaGacha.exportExcel(currentGame.value, activeAccount.value.uid)
    if (res) pushToast('success', formatMessage(t.value.toast.exported, { path: res.filePath }))
  } catch (err) {
    pushToast('error', `${t.value.toast.errorPrefix}${err instanceof Error ? err.message : String(err)}`)
  }
}

async function handleExportNativeJson(): Promise<void> {
  if (!activeAccount.value) return
  try {
    const res = await window.wuwaGacha.exportNativeJson(
      currentGame.value,
      activeAccount.value.uid
    )
    if (res) pushToast('success', formatMessage(t.value.toast.exported, { path: res.filePath }))
  } catch (err) {
    pushToast('error', `${t.value.toast.errorPrefix}${err instanceof Error ? err.message : String(err)}`)
  }
}

async function handleExportWuwaTracker(): Promise<void> {
  if (!activeAccount.value) return
  try {
    const res = await window.wuwaGacha.exportWuwaTrackerJson(
      currentGame.value,
      activeAccount.value.uid
    )
    if (res) pushToast('success', formatMessage(t.value.toast.exported, { path: res.filePath }))
  } catch (err) {
    pushToast('error', `${t.value.toast.errorPrefix}${err instanceof Error ? err.message : String(err)}`)
  }
}

async function handleImportJson(): Promise<void> {
  try {
    const res = await window.wuwaGacha.importJsonFile(currentGame.value)
    if (!res) return
    await refreshState()
    pushToast(
      'success',
      formatMessage(t.value.toast.imported, {
        added: res.addedCount,
        dup: res.duplicateCount
      })
    )
  } catch (err) {
    pushToast('error', `${t.value.toast.errorPrefix}${err instanceof Error ? err.message : String(err)}`)
  }
}

async function handleOpenDataFolder(): Promise<void> {
  await window.wuwaGacha.openDataFolder()
}

function handleDragEnter(ev: DragEvent): void {
  ev.preventDefault()
  dragDepth++
  isDragging.value = true
}

function handleDragOver(ev: DragEvent): void {
  ev.preventDefault()
}

function handleDragLeave(ev: DragEvent): void {
  ev.preventDefault()
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDragging.value = false
}

async function handleDrop(ev: DragEvent): Promise<void> {
  ev.preventDefault()
  dragDepth = 0
  isDragging.value = false

  const file = ev.dataTransfer?.files?.[0]
  if (!file) return
  const filePath = window.wuwaGacha.getPathForFile?.(file)
  if (!filePath) return

  if (filePath.toLowerCase().endsWith('.json')) {
    try {
      const res = await window.wuwaGacha.importJsonPath(currentGame.value, filePath)
      await refreshState()
      pushToast(
        'success',
        formatMessage(t.value.toast.imported, {
          added: res.addedCount,
          dup: res.duplicateCount
        })
      )
    } catch (err) {
      pushToast('error', `${t.value.toast.errorPrefix}${err instanceof Error ? err.message : String(err)}`)
    }
    return
  }

  fetchModalOpen.value = true
  await runWithBusy(() => window.wuwaGacha.fetchFromLog(currentGame.value, filePath))
}

onMounted(async () => {
  unsubscribeProgress = window.wuwaGacha.onFetchProgress((ev) => {
    progress.value = ev
  })
  await refreshState()
})

onBeforeUnmount(() => {
  unsubscribeProgress?.()
})
</script>

<template>
  <div
    class="app-shell"
    @dragenter="handleDragEnter"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <TopBar
      :games="games"
      :current-game="currentGame"
      :accounts="accounts"
      :active-uid="activeAccount?.uid ?? null"
      :locale="locale"
      :theme="theme"
      :t="t"
      :busy="busy"
      @change-game="handleChangeGame"
      @select-account="handleSelectAccount"
      @delete-account="handleDeleteAccount"
      @open-fetch="openFetchModal('log')"
      @quick-refresh="handleQuickRefresh"
      @export-excel="handleExportExcel"
      @export-native-json="handleExportNativeJson"
      @export-wuwa-tracker="handleExportWuwaTracker"
      @import-json="handleImportJson"
      @open-data-folder="handleOpenDataFolder"
      @change-locale="handleChangeLocale"
      @toggle-theme="handleToggleTheme"
    />

    <main class="main-container">
      <EmptyState
        v-if="!activeAccount || !overview || overview.totalPulls === 0"
        :t="t"
        @open-fetch="openFetchModal"
        @import-json="handleImportJson"
      />

      <template v-else>
        <OverviewCards
          :overview="overview"
          :t="t"
          :updated-at="activeAccount.updatedAt"
        />

        <PoolSelector
          :overview="overview"
          :game-config="currentGameConfig"
          :selected-pool-id="selectedPoolId"
          :locale="locale"
          :t="t"
          @select="selectedPoolId = $event"
        />

        <PoolDetail
          v-if="selectedPoolStats"
          :stats="selectedPoolStats"
          :pool-config="selectedPoolConfig"
          :game-config="currentGameConfig"
          :locale="locale"
          :theme="theme"
          :t="t"
        />
      </template>
    </main>

    <FetchModal
      v-if="fetchModalOpen"
      :game-id="currentGame"
      :initial-tab="fetchModalTab"
      :t="t"
      :busy="busy"
      :progress="progress"
      @close="fetchModalOpen = false"
      @fetch-log="handleFetchLog"
      @fetch-cloud="handleFetchCloud"
      @fetch-url="handleFetchUrl"
      @cancel-fetch="handleCancelFetch"
    />

    <div v-if="isDragging" class="drag-overlay">
      <div class="drag-overlay-box">
        {{ t.empty.dropZone }}
      </div>
    </div>

    <div v-if="toasts.length > 0" class="toast-container">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast"
        :class="`toast-${item.tone}`"
      >
        {{ item.text }}
      </div>
    </div>
  </div>
</template>
