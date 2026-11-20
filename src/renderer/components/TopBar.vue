<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import {
  Download,
  Upload,
  RefreshCw,
  FolderOpen,
  Sun,
  Moon,
  Trash2,
  Plus,
  ChevronDown,
  Languages
} from 'lucide-vue-next'
import type {
  AccountSummary,
  GameConfig,
  GameId,
  LocaleCode,
  ThemeMode
} from '@shared/types'
import type { TranslationBundle } from '@shared/i18n'

const props = defineProps<{
  games: GameConfig[]
  currentGame: GameId
  accounts: AccountSummary[]
  activeUid: string | null
  locale: LocaleCode
  theme: ThemeMode
  t: TranslationBundle
  busy: boolean
}>()

const emit = defineEmits<{
  (e: 'change-game', gameId: GameId): void
  (e: 'select-account', uid: string): void
  (e: 'delete-account', uid: string): void
  (e: 'open-fetch'): void
  (e: 'quick-refresh'): void
  (e: 'export-excel'): void
  (e: 'export-native-json'): void
  (e: 'export-wuwa-tracker'): void
  (e: 'import-json'): void
  (e: 'open-data-folder'): void
  (e: 'change-locale', locale: LocaleCode): void
  (e: 'toggle-theme'): void
}>()

const exportMenuOpen = ref(false)
const localeMenuOpen = ref(false)
const exportWrapRef = ref<HTMLElement | null>(null)
const localeWrapRef = ref<HTMLElement | null>(null)

const LOCALES: Array<{ code: LocaleCode; label: string }> = [
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en-US', label: 'English' }
]

function onDocClick(ev: MouseEvent): void {
  const target = ev.target as Node
  if (exportWrapRef.value && !exportWrapRef.value.contains(target)) {
    exportMenuOpen.value = false
  }
  if (localeWrapRef.value && !localeWrapRef.value.contains(target)) {
    localeMenuOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocClick))

function handleAccountChange(ev: Event): void {
  const val = (ev.target as HTMLSelectElement).value
  if (val) emit('select-account', val)
}

function activeAccountSummary(): AccountSummary | undefined {
  return props.accounts.find((a) => a.uid === props.activeUid)
}
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand-group">
        <div class="brand-emblem" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.4" />
            <circle cx="12" cy="12" r="6.2" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.3" />
            <path d="M12 3.5L13.9 10.1L20.5 12L13.9 13.9L12 20.5L10.1 13.9L3.5 12L10.1 10.1L12 3.5Z" fill="#D9A441" />
          </svg>
        </div>
        <div class="brand-text">
          <h1 class="brand-title">{{ t.app.title }}</h1>
          <div v-if="games.length > 1" class="game-pills">
            <button
              v-for="game in games"
              :key="game.id"
              type="button"
              class="game-pill"
              :class="{ active: game.id === currentGame }"
              @click="emit('change-game', game.id)"
            >
              {{ game.names[locale] }}
            </button>
          </div>
        </div>
      </div>

      <div class="controls-group">
        <!-- Account Switcher -->
        <div v-if="accounts.length > 0" class="account-box">
          <select
            class="select account-select tabular"
            :value="activeUid ?? ''"
            :disabled="busy"
            @change="handleAccountChange"
          >
            <option v-for="acc in accounts" :key="acc.uid" :value="acc.uid">
              UID {{ acc.uid }} ({{ acc.serverRegion === 'cn' ? t.app.cnServer : t.app.globalServer }} · {{ acc.totalPulls }})
            </option>
          </select>
          <button
            v-if="activeAccountSummary()"
            type="button"
            class="btn btn-danger btn-icon"
            :title="t.app.deleteAccount"
            :disabled="busy"
            @click="emit('delete-account', activeAccountSummary()!.uid)"
          >
            <Trash2 :size="15" />
          </button>
        </div>

        <!-- Fetch / Refresh -->
        <button
          type="button"
          class="btn btn-primary"
          :disabled="busy"
          @click="emit('open-fetch')"
        >
          <Plus :size="15" />
          <span>{{ t.actions.fetch }}</span>
        </button>

        <button
          v-if="activeUid"
          type="button"
          class="btn"
          :disabled="busy"
          :title="t.actions.refreshSaved"
          @click="emit('quick-refresh')"
        >
          <RefreshCw :size="14" :class="{ spin: busy }" />
          <span class="hide-sm">{{ t.actions.refreshSaved }}</span>
        </button>

        <!-- Export Dropdown -->
        <div v-if="activeUid" ref="exportWrapRef" class="dropdown-wrap">
          <button
            type="button"
            class="btn"
            :disabled="busy"
            @click="exportMenuOpen = !exportMenuOpen"
          >
            <Download :size="14" />
            <span>{{ t.actions.export }}</span>
            <ChevronDown :size="13" />
          </button>
          <div v-if="exportMenuOpen" class="dropdown-menu">
            <button
              type="button"
              class="dropdown-item"
              @click="exportMenuOpen = false; emit('export-excel')"
            >
              {{ t.actions.exportExcel }}
            </button>
            <button
              type="button"
              class="dropdown-item"
              @click="exportMenuOpen = false; emit('export-native-json')"
            >
              {{ t.actions.exportNativeJson }}
            </button>
            <button
              type="button"
              class="dropdown-item"
              @click="exportMenuOpen = false; emit('export-wuwa-tracker')"
            >
              {{ t.actions.exportWuwaTracker }}
            </button>
          </div>
        </div>

        <!-- Import -->
        <button
          type="button"
          class="btn"
          :disabled="busy"
          :title="t.actions.importJson"
          @click="emit('import-json')"
        >
          <Upload :size="14" />
          <span class="hide-sm">{{ t.actions.import }}</span>
        </button>

        <!-- Data Folder -->
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :title="t.app.openDataFolder"
          @click="emit('open-data-folder')"
        >
          <FolderOpen :size="16" />
        </button>

        <!-- Locale Switcher -->
        <div ref="localeWrapRef" class="dropdown-wrap">
          <button
            type="button"
            class="btn btn-ghost btn-icon"
            title="Language"
            @click="localeMenuOpen = !localeMenuOpen"
          >
            <Languages :size="16" />
          </button>
          <div v-if="localeMenuOpen" class="dropdown-menu dropdown-menu-sm">
            <button
              v-for="item in LOCALES"
              :key="item.code"
              type="button"
              class="dropdown-item"
              :class="{ active: item.code === locale }"
              @click="localeMenuOpen = false; emit('change-locale', item.code)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <!-- Theme Toggle -->
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :title="theme === 'light' ? 'Dark mode' : 'Light mode'"
          @click="emit('toggle-theme')"
        >
          <Moon v-if="theme === 'light'" :size="16" />
          <Sun v-else :size="16" />
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-color);
}

.topbar-inner {
  max-width: 1240px;
  margin: 0 auto;
  padding: 10px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.brand-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-emblem {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #161922;
  color: #2dd4bf;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.brand-text {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.game-pills {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: 8px;
  background: var(--bg-subtle);
}

.game-pill {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
}

.game-pill.active {
  background: var(--bg-surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-sm);
}

.controls-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.account-box {
  display: flex;
  align-items: center;
  gap: 4px;
}

.account-select {
  height: 34px;
  width: auto;
  min-width: 185px;
  font-weight: 500;
}

.dropdown-wrap {
  position: relative;
}

.dropdown-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  min-width: 210px;
  padding: 5px;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-md);
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 80;
}

.dropdown-menu-sm {
  min-width: 120px;
}

.dropdown-item {
  border: none;
  background: transparent;
  color: var(--text-primary);
  text-align: left;
  font-size: 13px;
  padding: 8px 10px;
  border-radius: 6px;
  cursor: pointer;
}

.dropdown-item:hover {
  background: var(--bg-subtle);
}

.dropdown-item.active {
  color: var(--accent);
  font-weight: 600;
  background: var(--accent-soft);
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 960px) {
  .hide-sm {
    display: none;
  }
}
</style>
