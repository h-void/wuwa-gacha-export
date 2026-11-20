<script setup lang="ts">
import type {
  AccountOverviewStats,
  GameConfig,
  LocaleCode,
  PoolConfig,
  PoolStats
} from '@shared/types'
import { formatMessage, type TranslationBundle } from '@shared/i18n'

const props = defineProps<{
  overview: AccountOverviewStats
  gameConfig: GameConfig
  selectedPoolId: string | null
  locale: LocaleCode
  t: TranslationBundle
}>()

const emit = defineEmits<{
  (e: 'select', poolId: string): void
}>()

function poolMeta(poolId: string): PoolConfig | undefined {
  return props.gameConfig.pools.find((p) => p.id === poolId)
}

function poolName(poolId: string): string {
  return poolMeta(poolId)?.names[props.locale] ?? `Pool #${poolId}`
}

function pityPercent(stats: PoolStats): number {
  return Math.min(100, Math.round((stats.pity5 / Math.max(1, stats.hardPity5)) * 100))
}

function pityTone(stats: PoolStats): string {
  if (stats.pity5 >= stats.softPity5Start) return 'hard'
  if (stats.pity5 >= Math.round(stats.hardPity5 * 0.45)) return 'mid'
  return 'good'
}
</script>

<template>
  <section class="pool-strip">
    <button
      v-for="poolId in overview.orderedPoolIds"
      :key="poolId"
      type="button"
      class="card pool-card"
      :class="{ selected: poolId === selectedPoolId }"
      @click="emit('select', poolId)"
    >
      <div class="pool-card-head">
        <span class="pool-title">{{ poolName(poolId) }}</span>
        <span v-if="overview.pools[poolId].isNextGuaranteed" class="badge badge-star5">
          {{ t.pool.guaranteedBadge }}
        </span>
        <span
          v-else-if="poolMeta(poolId)?.isWeaponGuaranteedUp"
          class="badge badge-accent"
        >
          {{ t.pool.weaponNoLoseBadge }}
        </span>
      </div>

      <div class="pool-pity-row tabular">
        <span class="pity-count">
          {{ t.pool.pity5Label }}
          <strong :class="`tone-${pityTone(overview.pools[poolId])}`">
            {{ overview.pools[poolId].pity5 }}
          </strong>
          <span class="pity-max"> / {{ overview.pools[poolId].hardPity5 }}</span>
        </span>
        <span class="pool-total">{{ overview.pools[poolId].totalPulls }} {{ t.app.pullsUnit }}</span>
      </div>

      <div class="pity-track">
        <div
          class="pity-fill"
          :class="`fill-${pityTone(overview.pools[poolId])}`"
          :style="{ width: `${pityPercent(overview.pools[poolId])}%` }"
        />
      </div>

      <div class="pool-foot tabular">
        <span>{{ formatMessage(t.pool.remainingToPity, { n: overview.pools[poolId].remainingPity5 }) }}</span>
        <span>5★ × {{ overview.pools[poolId].fiveStarCount }}</span>
      </div>
    </button>
  </section>
</template>

<style scoped>
.pool-strip {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 10px;
}

.pool-card {
  padding: 13px 15px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.pool-card:hover {
  border-color: var(--border-strong);
  background: var(--bg-subtle);
}

.pool-card.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), var(--shadow-sm);
}

.pool-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.pool-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pool-pity-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-secondary);
}

.pity-count strong {
  font-size: 16px;
  margin-left: 4px;
}

.pity-max {
  color: var(--text-muted);
}

.pool-total {
  color: var(--text-muted);
  font-weight: 500;
}

.pity-track {
  height: 6px;
  border-radius: 999px;
  background: var(--bg-subtle);
  overflow: hidden;
}

.pity-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s ease;
}

.tone-good {
  color: var(--luck-good);
}
.tone-mid {
  color: var(--luck-mid);
}
.tone-hard {
  color: var(--luck-hard);
}

.fill-good {
  background: var(--luck-good);
}
.fill-mid {
  background: var(--luck-mid);
}
.fill-hard {
  background: var(--luck-hard);
}

.pool-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
}
</style>
