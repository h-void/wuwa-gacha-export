<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { Search } from 'lucide-vue-next'

echarts.use([BarChart, PieChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])
import type {
  FiftyFiftyOutcome,
  GameConfig,
  LocaleCode,
  PoolConfig,
  PoolStats,
  ThemeMode
} from '@shared/types'
import type { TranslationBundle } from '@shared/i18n'

const props = defineProps<{
  stats: PoolStats
  poolConfig?: PoolConfig
  gameConfig: GameConfig
  locale: LocaleCode
  theme: ThemeMode
  t: TranslationBundle
}>()

const donutRef = ref<HTMLElement | null>(null)
const barRef = ref<HTMLElement | null>(null)
let donutChart: echarts.ECharts | null = null
let barChart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

const searchQuery = ref('')
const rarityFilter = ref<'all' | '5' | '4' | '3'>('all')
const page = ref(1)
const PAGE_SIZE = 20

watch(
  () => props.stats.poolId,
  () => {
    page.value = 1
    searchQuery.value = ''
    rarityFilter.value = 'all'
  }
)

watch([searchQuery, rarityFilter], () => {
  page.value = 1
})

const filteredRecords = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const r = rarityFilter.value
  // Show newest first in history table
  return [...props.stats.annotatedRecords]
    .reverse()
    .filter((item) => {
      if (r !== 'all' && String(item.qualityLevel) !== r) return false
      if (q && !item.name.toLowerCase().includes(q) && !item.resourceType.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredRecords.value.length / PAGE_SIZE)))

const pagedRecords = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE
  return filteredRecords.value.slice(start, start + PAGE_SIZE)
})

const poolTitle = computed(
  () => props.poolConfig?.names[props.locale] ?? `Pool #${props.stats.poolId}`
)

function pullLuckClass(pulls: number): string {
  const soft = props.stats.softPity5Start
  if (pulls <= Math.round(props.stats.hardPity5 * 0.44)) return 'badge-good'
  if (pulls < soft) return 'badge-mid'
  return 'badge-hard'
}

function outcomeLabel(outcome?: FiftyFiftyOutcome): string {
  if (outcome === 'won') return props.t.pool.outcomeWon
  if (outcome === 'lost') return props.t.pool.outcomeLost
  if (outcome === 'guaranteed') return props.t.pool.outcomeGuaranteed
  return ''
}

function outcomeClass(outcome?: FiftyFiftyOutcome): string {
  if (outcome === 'won') return 'badge-good'
  if (outcome === 'lost') return 'badge-hard'
  if (outcome === 'guaranteed') return 'badge-star5'
  return 'badge-muted'
}

function renderCharts(): void {
  const isDark = props.theme === 'dark'
  const textColor = isDark ? '#a8b0c0' : '#535965'
  const gridColor = isDark ? '#293040' : '#e8e5dd'
  const star5Color = isDark ? '#e6b24c' : '#c6831c'
  const star4Color = isDark ? '#a78bfa' : '#7c3aed'
  const star3Color = isDark ? '#64748b' : '#94a3b8'
  const accentColor = isDark ? '#2dd4bf' : '#0f766e'

  if (donutRef.value) {
    if (!donutChart) donutChart = echarts.init(donutRef.value)
    donutChart.setOption({
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)'
      },
      legend: {
        bottom: 0,
        textStyle: { color: textColor, fontSize: 12 }
      },
      series: [
        {
          type: 'pie',
          radius: ['52%', '74%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 5,
            borderColor: isDark ? '#181c26' : '#ffffff',
            borderWidth: 2
          },
          label: { show: false },
          data: [
            { value: props.stats.fiveStarCount, name: props.t.pool.star5, itemStyle: { color: star5Color } },
            { value: props.stats.fourStarCount, name: props.t.pool.star4, itemStyle: { color: star4Color } },
            { value: props.stats.threeStarCount, name: props.t.pool.star3, itemStyle: { color: star3Color } }
          ]
        }
      ]
    })
  }

  if (barRef.value) {
    if (!barChart) barChart = echarts.init(barRef.value)
    barChart.setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' }
      },
      grid: { top: 18, right: 16, bottom: 28, left: 34 },
      xAxis: {
        type: 'category',
        data: props.stats.pityDistribution.map((b) => b.label),
        axisLabel: { color: textColor, fontSize: 11 },
        axisLine: { lineStyle: { color: gridColor } }
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: textColor, fontSize: 11 },
        splitLine: { lineStyle: { color: gridColor, type: 'dashed' } }
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 28,
          data: props.stats.pityDistribution.map((b) => ({
            value: b.count,
            itemStyle: {
              borderRadius: [5, 5, 0, 0],
              color:
                b.min >= props.stats.softPity5Start
                  ? isDark
                    ? '#fb923c'
                    : '#c2410c'
                  : b.max <= 30
                    ? isDark
                      ? '#4ade80'
                      : '#15803d'
                    : accentColor
            }
          }))
        }
      ]
    })
  }
}

onMounted(() => {
  renderCharts()
  resizeObserver = new ResizeObserver(() => {
    donutChart?.resize()
    barChart?.resize()
  })
  if (donutRef.value) resizeObserver.observe(donutRef.value)
  if (barRef.value) resizeObserver.observe(barRef.value)
})

watch(
  () => [props.stats, props.theme, props.locale],
  () => renderCharts(),
  { deep: true }
)

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  donutChart?.dispose()
  barChart?.dispose()
})
</script>

<template>
  <section class="detail-wrap">
    <!-- Banner Summary Header -->
    <div class="card detail-header">
      <div class="detail-title-row">
        <div>
          <h2 class="detail-title">{{ poolTitle }}</h2>
          <div v-if="stats.firstTime && stats.lastTime" class="detail-range tabular">
            {{ stats.firstTime.slice(0, 10) }} ~ {{ stats.lastTime.slice(0, 10) }}
          </div>
        </div>
        <div class="detail-kpis tabular">
          <div class="kpi">
            <span class="kpi-label">{{ t.pool.pity5Label }}</span>
            <span class="kpi-val">{{ stats.pity5 }} / {{ stats.hardPity5 }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">{{ t.pool.pity4Label }}</span>
            <span class="kpi-val">{{ stats.pity4 }} / {{ stats.hardPity4 }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">{{ t.pool.avgFiveStar }}</span>
            <span class="kpi-val star5-val">
              {{ stats.avgPullsPerFiveStar !== null ? stats.avgPullsPerFiveStar.toFixed(1) : '—' }}
            </span>
          </div>
          <div v-if="stats.hasFiftyFifty" class="kpi">
            <span class="kpi-label">{{ t.pool.avgLimitedUp }}</span>
            <span class="kpi-val">
              {{ stats.avgPullsPerLimitedUp !== null ? stats.avgPullsPerLimitedUp.toFixed(1) : '—' }}
            </span>
          </div>
          <div v-if="stats.hasFiftyFifty" class="kpi">
            <span class="kpi-label">{{ t.pool.fiftyFiftyRate }}</span>
            <span class="kpi-val accent-val">
              {{
                stats.fiftyFiftyWinRate !== null
                  ? `${(stats.fiftyFiftyWinRate * 100).toFixed(1)}%`
                  : '—'
              }}
            </span>
          </div>
        </div>
      </div>

      <!-- Five-star timeline pills -->
      <div class="timeline-block">
        <div class="section-sub">{{ t.pool.fiveStarTimeline }}</div>
        <div v-if="stats.fiveStarHistory.length === 0" class="muted-note">
          {{ t.pool.noFiveStars }}
        </div>
        <div v-else class="timeline-pills">
          <div
            v-for="(hit, idx) in [...stats.fiveStarHistory].reverse()"
            :key="`${hit.time}-${hit.resourceId}-${idx}`"
            class="hit-pill"
            :title="hit.time"
          >
            <span class="hit-name">{{ hit.name }}</span>
            <span class="badge tabular" :class="pullLuckClass(hit.pullsUsed)">
              {{ hit.pullsUsed }}
            </span>
            <span
              v-if="hit.outcome !== 'na'"
              class="badge"
              :class="outcomeClass(hit.outcome)"
            >
              {{ outcomeLabel(hit.outcome) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Charts Row -->
    <div class="charts-grid">
      <div class="card chart-card">
        <div class="section-sub">{{ t.pool.rarityBreakdown }}</div>
        <div ref="donutRef" class="chart-box" />
      </div>
      <div class="card chart-card">
        <div class="section-sub">{{ t.pool.pityDistribution }}</div>
        <div ref="barRef" class="chart-box" />
      </div>
    </div>

    <!-- Full History Table -->
    <div class="card table-card">
      <div class="table-toolbar">
        <h3 class="table-title">{{ t.pool.historyTitle }} ({{ filteredRecords.length }})</h3>
        <div class="table-filters">
          <div class="search-box">
            <Search :size="14" class="search-icon" />
            <input
              v-model="searchQuery"
              type="text"
              class="input search-input"
              :placeholder="t.pool.searchPlaceholder"
            />
          </div>
          <div class="rarity-tabs">
            <button
              v-for="opt in [
                { key: 'all', label: t.pool.allRarity },
                { key: '5', label: t.pool.star5 },
                { key: '4', label: t.pool.star4 },
                { key: '3', label: t.pool.star3 }
              ] as const"
              :key="opt.key"
              type="button"
              class="rarity-tab"
              :class="{ active: rarityFilter === opt.key }"
              @click="rarityFilter = opt.key"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </div>

      <div class="table-scroll">
        <table class="history-table">
          <thead>
            <tr>
              <th>{{ t.pool.colTotal }}</th>
              <th>{{ t.pool.colName }}</th>
              <th>{{ t.pool.colType }}</th>
              <th>{{ t.pool.colRank }}</th>
              <th>{{ t.pool.colPity }}</th>
              <th>{{ t.pool.colNote }}</th>
              <th>{{ t.pool.colTime }}</th>
            </tr>
          </thead>
          <tbody class="tabular">
            <tr
              v-for="row in pagedRecords"
              :key="`${row.totalIndex}-${row.time}-${row.resourceId}`"
              :class="`row-rank-${row.qualityLevel}`"
            >
              <td class="col-muted">#{{ row.totalIndex }}</td>
              <td class="col-name">{{ row.name }}</td>
              <td class="col-muted">{{ row.resourceType || '—' }}</td>
              <td>
                <span
                  class="badge"
                  :class="
                    row.qualityLevel >= 5
                      ? 'badge-star5'
                      : row.qualityLevel === 4
                        ? 'badge-star4'
                        : 'badge-muted'
                  "
                >
                  {{ row.qualityLevel }}★
                </span>
              </td>
              <td>{{ row.pityIndex }}</td>
              <td>
                <span
                  v-if="row.outcome && row.outcome !== 'na'"
                  class="badge"
                  :class="outcomeClass(row.outcome)"
                >
                  {{ outcomeLabel(row.outcome) }}
                </span>
              </td>
              <td class="col-muted">{{ row.time }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="totalPages > 1" class="pagination tabular">
        <button
          type="button"
          class="btn"
          :disabled="page <= 1"
          @click="page--"
        >
          {{ t.pool.pagePrev }}
        </button>
        <span class="page-info">{{ page }} / {{ totalPages }}</span>
        <button
          type="button"
          class="btn"
          :disabled="page >= totalPages"
          @click="page++"
        >
          {{ t.pool.pageNext }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.detail-wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.detail-header {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.detail-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.detail-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}

.detail-range {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.detail-kpis {
  display: flex;
  gap: 20px;
  flex-wrap: wrap;
}

.kpi {
  display: flex;
  flex-direction: column;
}

.kpi-label {
  font-size: 11px;
  color: var(--text-muted);
}

.kpi-val {
  font-size: 16px;
  font-weight: 700;
}

.star5-val {
  color: var(--star5);
}

.accent-val {
  color: var(--accent);
}

.section-sub {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 10px;
}

.timeline-block {
  border-top: 1px solid var(--border-color);
  padding-top: 14px;
}

.timeline-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.hit-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-color);
  font-size: 13px;
}

.hit-name {
  font-weight: 600;
  color: var(--text-primary);
}

.muted-note {
  font-size: 13px;
  color: var(--text-muted);
}

.charts-grid {
  display: grid;
  grid-template-columns: 1fr 1.6fr;
  gap: 14px;
}

.chart-card {
  padding: 16px 18px;
}

.chart-box {
  width: 100%;
  height: 210px;
}

.table-card {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.table-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.table-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.table-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.search-box {
  position: relative;
  width: 210px;
}

.search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  padding-left: 30px;
  height: 32px;
}

.rarity-tabs {
  display: inline-flex;
  padding: 2px;
  background: var(--bg-subtle);
  border-radius: 8px;
  gap: 2px;
}

.rarity-tab {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 6px;
  cursor: pointer;
}

.rarity-tab.active {
  background: var(--bg-surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-sm);
}

.table-scroll {
  overflow-x: auto;
}

.history-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.history-table th {
  text-align: left;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  padding: 9px 10px;
  border-bottom: 1px solid var(--border-color);
  white-space: nowrap;
}

.history-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-color);
  white-space: nowrap;
}

.history-table tbody tr:hover {
  background: var(--bg-subtle);
}

.row-rank-5 .col-name {
  color: var(--star5);
  font-weight: 700;
}

.row-rank-4 .col-name {
  color: var(--star4);
  font-weight: 600;
}

.col-muted {
  color: var(--text-muted);
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.page-info {
  font-size: 12px;
  color: var(--text-secondary);
}

@media (max-width: 860px) {
  .charts-grid {
    grid-template-columns: 1fr;
  }
}
</style>
