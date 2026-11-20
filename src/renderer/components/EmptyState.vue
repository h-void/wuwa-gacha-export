<script setup lang="ts">
import { FileSearch, Cloud, Link2, Upload } from 'lucide-vue-next'
import type { TranslationBundle } from '@shared/i18n'

defineProps<{
  t: TranslationBundle
}>()

const emit = defineEmits<{
  (e: 'open-fetch', tab: 'log' | 'cloud' | 'manual'): void
  (e: 'import-json'): void
}>()
</script>

<template>
  <section class="empty-shell">
    <div class="empty-hero">
      <h2 class="empty-title">{{ t.empty.title }}</h2>
      <p class="empty-subtitle">{{ t.empty.subtitle }}</p>
    </div>

    <div class="empty-cards">
      <button
        type="button"
        class="card action-card"
        @click="emit('open-fetch', 'log')"
      >
        <div class="action-icon icon-accent">
          <FileSearch :size="20" />
        </div>
        <div class="action-title">{{ t.empty.cardLogTitle }}</div>
        <div class="action-desc">{{ t.empty.cardLogDesc }}</div>
      </button>

      <button
        type="button"
        class="card action-card"
        @click="emit('open-fetch', 'cloud')"
      >
        <div class="action-icon icon-gold">
          <Cloud :size="20" />
        </div>
        <div class="action-title">{{ t.empty.cardCloudTitle }}</div>
        <div class="action-desc">{{ t.empty.cardCloudDesc }}</div>
      </button>

      <button
        type="button"
        class="card action-card"
        @click="emit('open-fetch', 'manual')"
      >
        <div class="action-icon icon-muted">
          <Link2 :size="20" />
        </div>
        <div class="action-title">{{ t.empty.cardManualTitle }}</div>
        <div class="action-desc">{{ t.empty.cardManualDesc }}</div>
      </button>
    </div>

    <div class="drop-hint-bar">
      <Upload :size="15" />
      <span>{{ t.empty.dropZone }}</span>
      <button type="button" class="btn" @click="emit('import-json')">
        {{ t.actions.importJson }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.empty-shell {
  margin: 24px auto;
  max-width: 860px;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.empty-hero {
  text-align: center;
}

.empty-title {
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.empty-subtitle {
  margin: 0 auto;
  max-width: 580px;
  font-size: 14px;
  color: var(--text-secondary);
}

.empty-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.action-card {
  padding: 20px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease;
}

.action-card:hover {
  border-color: var(--accent);
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.action-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-accent {
  background: var(--accent-soft);
  color: var(--accent);
}

.icon-gold {
  background: var(--star5-soft);
  color: var(--star5);
}

.icon-muted {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.action-title {
  font-size: 15px;
  font-weight: 700;
}

.action-desc {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.drop-hint-bar {
  padding: 16px 20px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
  color: var(--text-secondary);
  font-size: 13px;
}

@media (max-width: 760px) {
  .empty-cards {
    grid-template-columns: 1fr;
  }
}
</style>
