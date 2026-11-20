<script setup lang="ts">
import type { AccountOverviewStats } from '@shared/types'
import { formatMessage, type TranslationBundle } from '@shared/i18n'

defineProps<{
  overview: AccountOverviewStats
  t: TranslationBundle
  updatedAt?: string
}>()

function formatNumber(n: number): string {
  return n.toLocaleString()
}
</script>

<template>
  <section class="overview-grid">
    <div class="card metric-card">
      <div class="metric-label">{{ t.overview.totalPulls }}</div>
      <div class="metric-value tabular">{{ formatNumber(overview.totalPulls) }}</div>
      <div class="metric-sub tabular">
        {{ formatMessage(t.overview.currencyEst, { amount: formatNumber(overview.currencySpent) }) }}
      </div>
    </div>

    <div class="card metric-card">
      <div class="metric-label">{{ t.overview.fiveStars }}</div>
      <div class="metric-value tabular star5-text">{{ overview.fiveStarCount }}</div>
      <div class="metric-sub tabular">
        {{ t.overview.avgFiveStar }}:
        <strong>
          {{ overview.avgPullsPerFiveStar !== null ? overview.avgPullsPerFiveStar.toFixed(1) : t.overview.noDataYet }}
        </strong>
        <span v-if="overview.avgPullsPerFiveStar !== null"> {{ t.app.pullsUnit }}</span>
      </div>
    </div>

    <div class="card metric-card">
      <div class="metric-label">{{ t.overview.fiftyFiftyRate }}</div>
      <div class="metric-value tabular accent-text">
        {{
          overview.limitedFiftyFiftyWinRate !== null
            ? `${(overview.limitedFiftyFiftyWinRate * 100).toFixed(1)}%`
            : t.overview.noDataYet
        }}
      </div>
      <div class="metric-sub tabular">
        {{
          overview.limitedFiveStarWins + overview.limitedFiveStarLosses > 0
            ? formatMessage(t.overview.winsLosses, {
                wins: overview.limitedFiveStarWins,
                losses: overview.limitedFiveStarLosses
              })
            : t.overview.noDataYet
        }}
      </div>
    </div>

    <div class="card metric-card">
      <div class="metric-label">{{ t.overview.activePools }}</div>
      <div class="metric-value tabular">{{ overview.activePoolCount }}</div>
      <div class="metric-sub tabular">
        {{ updatedAt ? `${t.app.updatedAt} ${updatedAt.slice(0, 16).replace('T', ' ')}` : t.overview.noDataYet }}
      </div>
    </div>
  </section>
</template>

<style scoped>
.overview-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.metric-card {
  padding: 15px 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
}

.metric-value {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.metric-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.star5-text {
  color: var(--star5);
}

.accent-text {
  color: var(--accent);
}

@media (max-width: 860px) {
  .overview-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
