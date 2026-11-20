<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { FileSearch, Cloud, Link2, FolderOpen, X } from 'lucide-vue-next'
import type {
  FetchProgressEvent,
  GameId,
  SavedLogLocation
} from '@shared/types'
import type { TranslationBundle } from '@shared/i18n'

const props = defineProps<{
  gameId: GameId
  initialTab?: 'log' | 'cloud' | 'manual'
  t: TranslationBundle
  busy: boolean
  progress: FetchProgressEvent | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'fetch-log', logPath?: string): void
  (e: 'fetch-cloud'): void
  (e: 'fetch-url', rawUrl: string): void
  (e: 'cancel-fetch'): void
}>()

const activeTab = ref<'log' | 'cloud' | 'manual'>(props.initialTab ?? 'log')
const detectedLogs = ref<SavedLogLocation[]>([])
const selectedLogPath = ref<string>('')
const manualUrl = ref('')
const scanning = ref(false)

async function scanLogs(): Promise<void> {
  scanning.value = true
  try {
    detectedLogs.value = await window.wuwaGacha.detectLogs(props.gameId)
    if (detectedLogs.value.length > 0 && !selectedLogPath.value) {
      selectedLogPath.value = detectedLogs.value[0].path
    }
  } finally {
    scanning.value = false
  }
}

async function browseLogFile(): Promise<void> {
  const picked = await window.wuwaGacha.pickLogFile(props.gameId)
  if (picked) {
    selectedLogPath.value = picked
    await scanLogs()
  }
}

onMounted(() => {
  scanLogs()
})
</script>

<template>
  <div class="modal-backdrop" @click.self="!busy && emit('close')">
    <div class="modal-panel">
      <div class="modal-header">
        <h2 class="modal-title">{{ t.fetchModal.title }}</h2>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          :disabled="busy"
          @click="emit('close')"
        >
          <X :size="16" />
        </button>
      </div>

      <!-- Progress state -->
      <div v-if="busy" class="modal-body progress-body">
        <div class="progress-title">{{ t.fetchModal.fetchingTitle }}</div>
        <div class="progress-msg">{{ progress?.message || '...' }}</div>
        <div v-if="progress?.poolTotal" class="progress-bar-track">
          <div
            class="progress-bar-fill"
            :style="{
              width: `${Math.round(((progress.poolIndex ?? 0) / progress.poolTotal) * 100)}%`
            }"
          />
        </div>
        <div class="progress-actions">
          <button type="button" class="btn" @click="emit('cancel-fetch')">
            {{ t.actions.cancel }}
          </button>
        </div>
      </div>

      <!-- Method tabs -->
      <template v-else>
        <div class="tab-bar">
          <button
            type="button"
            class="tab-btn"
            :class="{ active: activeTab === 'log' }"
            @click="activeTab = 'log'"
          >
            <FileSearch :size="14" />
            <span>{{ t.fetchModal.tabAutoLog }}</span>
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: activeTab === 'cloud' }"
            @click="activeTab = 'cloud'"
          >
            <Cloud :size="14" />
            <span>{{ t.fetchModal.tabCloud }}</span>
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: activeTab === 'manual' }"
            @click="activeTab = 'manual'"
          >
            <Link2 :size="14" />
            <span>{{ t.fetchModal.tabManual }}</span>
          </button>
        </div>

        <!-- Tab 1: Auto Client.log -->
        <div v-if="activeTab === 'log'" class="modal-body">
          <p class="desc-text">{{ t.fetchModal.autoLogDesc }}</p>

          <div class="log-list-header">
            <span class="sub-label">{{ t.fetchModal.detectedLogs }}</span>
            <button type="button" class="btn" @click="browseLogFile">
              <FolderOpen :size="14" />
              <span>{{ t.fetchModal.pickLogBtn }}</span>
            </button>
          </div>

          <div v-if="detectedLogs.length > 0" class="log-items">
            <label
              v-for="item in detectedLogs"
              :key="item.path"
              class="log-item"
              :class="{ selected: selectedLogPath === item.path }"
            >
              <input
                v-model="selectedLogPath"
                type="radio"
                name="logPath"
                :value="item.path"
              />
              <div class="log-item-info">
                <div class="log-path">{{ item.path }}</div>
                <div class="log-meta tabular">
                  {{ item.source.toUpperCase() }} · {{ new Date(item.mtimeMs).toLocaleString() }}
                </div>
              </div>
            </label>
          </div>
          <div v-else class="empty-log-box">
            {{ scanning ? '...' : t.fetchModal.noLogFound }}
          </div>

          <div class="modal-footer">
            <button type="button" class="btn" @click="emit('close')">
              {{ t.actions.close }}
            </button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="!selectedLogPath"
              @click="emit('fetch-log', selectedLogPath)"
            >
              {{ t.actions.startFetch }}
            </button>
          </div>
        </div>

        <!-- Tab 2: Cloud WuWa -->
        <div v-else-if="activeTab === 'cloud'" class="modal-body">
          <p class="desc-text">{{ t.fetchModal.cloudDesc }}</p>
          <ol class="cloud-steps">
            <li>{{ t.fetchModal.cloudStep1 }}</li>
            <li>{{ t.fetchModal.cloudStep2 }}</li>
            <li>{{ t.fetchModal.cloudStep3 }}</li>
          </ol>
          <div class="modal-footer">
            <button type="button" class="btn" @click="emit('close')">
              {{ t.actions.close }}
            </button>
            <button
              type="button"
              class="btn btn-primary"
              @click="emit('fetch-cloud')"
            >
              <Cloud :size="15" />
              <span>{{ t.actions.openCloudWindow }}</span>
            </button>
          </div>
        </div>

        <!-- Tab 3: Manual URL -->
        <div v-else class="modal-body">
          <p class="desc-text">{{ t.fetchModal.manualDesc }}</p>
          <textarea
            v-model="manualUrl"
            rows="4"
            class="textarea"
            :placeholder="t.fetchModal.manualPlaceholder"
          />
          <p class="hint-text">{{ t.fetchModal.dropHint }}</p>
          <div class="modal-footer">
            <button type="button" class="btn" @click="emit('close')">
              {{ t.actions.close }}
            </button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="!manualUrl.trim()"
              @click="emit('fetch-url', manualUrl.trim())"
            >
              {{ t.actions.startFetch }}
            </button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.modal-header {
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.tab-bar {
  display: flex;
  gap: 4px;
  padding: 10px 20px 0;
  border-bottom: 1px solid var(--border-color);
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  padding: 9px 13px;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.tab-btn.active {
  color: var(--accent);
  border-bottom-color: var(--accent);
}

.modal-body {
  padding: 18px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.desc-text {
  margin: 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.hint-text {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.log-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sub-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.log-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 200px;
  overflow-y: auto;
}

.log-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.log-item.selected {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.log-item-info {
  min-width: 0;
  flex: 1;
}

.log-path {
  font-size: 12px;
  font-weight: 500;
  word-break: break-all;
}

.log-meta {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}

.empty-log-box {
  padding: 18px;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 13px;
  text-align: center;
}

.cloud-steps {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  color: var(--text-primary);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

.progress-body {
  padding: 28px 24px;
  text-align: center;
  align-items: center;
}

.progress-title {
  font-size: 15px;
  font-weight: 700;
}

.progress-msg {
  font-size: 13px;
  color: var(--text-secondary);
}

.progress-bar-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: var(--bg-subtle);
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.2s ease;
}

.progress-actions {
  margin-top: 6px;
}
</style>
