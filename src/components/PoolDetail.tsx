import { useEffect, useMemo, useRef, useState } from "react";
import { PieChart } from "echarts/charts";
import { LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { Image as ImageIcon, Search, X } from "lucide-react";
import { BannerBreakdown, formatSegmentTitle } from "@/components/BannerBreakdown";
import { ItemAvatar } from "@/components/ItemAvatar";
import { PityDistributionChart } from "@/components/PityDistributionChart";
import { matchBannerPhase } from "@/data/banners";
import { localizeResourceType } from "@/data/items";
import { formatMessage, type TranslationBundle } from "@/i18n";
import type {
  BannerSegmentStats,
  FiftyFiftyOutcome,
  LocaleCode,
  PoolConfig,
  PoolStats,
  ThemeMode,
} from "@/types/gacha";

echarts.use([PieChart, LegendComponent, TooltipComponent, CanvasRenderer]);

const PAGE_SIZE = 25;

interface PoolDetailProps {
  stats: PoolStats;
  poolConfig: PoolConfig;
  locale: LocaleCode;
  theme: ThemeMode;
  t: TranslationBundle;
  iconMap: Record<string, string>;
  onOpenShareCard?: () => void;
}

function outcomeLabel(outcome: FiftyFiftyOutcome | undefined, t: TranslationBundle): string | null {
  if (outcome === "won") return t.pool.outcomeWon;
  if (outcome === "lost") return t.pool.outcomeLost;
  if (outcome === "guaranteed") return t.pool.outcomeGuaranteed;
  return null;
}

function outcomePillClass(outcome: FiftyFiftyOutcome | undefined): string {
  if (outcome === "won") {
    return "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200";
  }
  if (outcome === "guaranteed") {
    return "bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200";
  }
  if (outcome === "lost") {
    return "bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-200";
  }
  return "bg-black/8 text-[var(--text-secondary)] dark:bg-white/12";
}

function pityBadgeClass(pullsUsed: number, softStart: number): string {
  if (pullsUsed <= 30) {
    return "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (pullsUsed < softStart) {
    return "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300";
}

function pityPillClass(pullsUsed: number, softStart: number): string {
  if (pullsUsed <= 30) {
    return "bg-emerald-500/18 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200";
  }
  if (pullsUsed < softStart) {
    return "bg-amber-500/18 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200";
  }
  return "bg-rose-500/18 text-rose-700 dark:bg-rose-400/20 dark:text-rose-200";
}

export function PoolDetail({
  stats,
  poolConfig,
  locale,
  theme,
  t,
  iconMap,
  onOpenShareCard,
}: PoolDetailProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [rarityFilter, setRarityFilter] = useState<"all" | "5" | "4" | "3">("all");
  const [selectedSegment, setSelectedSegment] = useState<BannerSegmentStats | null>(null);
  const [page, setPage] = useState(1);

  const rarityChartRef = useRef<HTMLDivElement>(null);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    // Display newest-first in the history table
    return stats.annotatedRecords.toReversed().filter((rec) => {
      if (rarityFilter !== "all" && String(rec.qualityLevel) !== rarityFilter) {
        return false;
      }
      if (selectedSegment) {
        if (selectedSegment.kind === "monthly") {
          if (rec.time.slice(0, 7) !== selectedSegment.segmentId) return false;
        } else {
          const matched = matchBannerPhase(stats.poolId, rec.time);
          if (!matched || matched.id !== selectedSegment.segmentId) return false;
        }
      }
      if (!q) return true;
      return rec.name.toLowerCase().includes(q);
    });
  }, [stats.annotatedRecords, stats.poolId, rarityFilter, searchQuery, selectedSegment]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, currentPage]);

  // Render ECharts 6 Rarity Pie Chart
  useEffect(() => {
    const el = rarityChartRef.current;
    if (!el) return undefined;

    const isDark = theme === "dark";
    const textColor = isDark ? "#a7b0c2" : "#5a6070";

    const rarityInst = echarts.init(el);
    rarityInst.setOption({
      tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
      legend: {
        bottom: 0,
        textStyle: { color: textColor, fontSize: 12 },
      },
      series: [
        {
          type: "pie",
          radius: ["48%", "74%"],
          center: ["50%", "44%"],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 6,
            borderWidth: 2,
            borderColor: isDark ? "#171b24" : "#fff",
          },
          label: { show: false },
          data: [
            { value: stats.fiveStarCount, name: t.pool.star5, itemStyle: { color: "#d9a441" } },
            { value: stats.fourStarCount, name: t.pool.star4, itemStyle: { color: "#8b5cf6" } },
            { value: stats.threeStarCount, name: t.pool.star3, itemStyle: { color: "#64748b" } },
          ],
        },
      ],
    });

    const ro = new ResizeObserver(() => rarityInst.resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      rarityInst.dispose();
    };
  }, [stats, theme, t]);

  const pity5Pct = Math.min(100, (stats.pity5 / Math.max(1, stats.hardPity5)) * 100);
  const pity4Pct = Math.min(100, (stats.pity4 / Math.max(1, stats.hardPity4)) * 100);
  const isSoftPityHot = stats.pity5 >= stats.softPity5Start;

  return (
    <section className="space-y-4">
      {/* Banner Header & Pity Progress */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              {poolConfig.names[locale]}
            </h2>
            {stats.isNextGuaranteed && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                {t.pool.guaranteedBadge}
              </span>
            )}
            {poolConfig.isWeaponGuaranteedUp && (
              <span className="rounded-full bg-teal-600/12 px-2.5 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                {t.pool.weaponNoLoseBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {stats.firstTime && stats.lastTime && (
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {stats.firstTime.slice(0, 10)} ~ {stats.lastTime.slice(0, 10)}
              </span>
            )}
            {onOpenShareCard && (
              <button
                type="button"
                onClick={onOpenShareCard}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 px-2.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-teal-600/50 hover:bg-teal-600/10 dark:hover:border-teal-400/50"
              >
                <ImageIcon size={13} className="text-teal-700 dark:text-teal-400" />
                <span>{t.actions.exportShareCard}</span>
              </button>
            )}
          </div>
        </div>

        {/* Pity Bars */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">{t.pool.pity5Label}</span>
              <span
                className={`font-bold tabular-nums ${
                  isSoftPityHot
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {stats.pity5} / {stats.hardPity5}
              </span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--border-subtle)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isSoftPityHot ? "bg-rose-500" : "bg-amber-500"
                }`}
                style={{ width: `${pity5Pct}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatMessage(t.pool.remainingToPity, { n: stats.remainingPity5 })}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">{t.pool.pity4Label}</span>
              <span className="font-bold text-violet-600 dark:text-violet-400 tabular-nums">
                {stats.pity4} / {stats.hardPity4}
              </span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--border-subtle)]">
              <div
                className="h-full rounded-full bg-violet-500 transition-all duration-300"
                style={{ width: `${pity4Pct}%` }}
              />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
              <span>
                {t.pool.avgFiveStar}:{" "}
                <strong className="text-[var(--text-primary)]">
                  {stats.avgPullsPerFiveStar !== null ? stats.avgPullsPerFiveStar.toFixed(1) : "—"}
                </strong>
              </span>
              {stats.hasFiftyFifty && (
                <>
                  <span>
                    {t.pool.avgLimitedUp}:{" "}
                    <strong className="text-[var(--text-primary)]">
                      {stats.avgPullsPerLimitedUp !== null
                        ? stats.avgPullsPerLimitedUp.toFixed(1)
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    {t.pool.fiftyFiftyRate}:{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {stats.fiftyFiftyWinRate !== null
                        ? `${(stats.fiftyFiftyWinRate * 100).toFixed(1)}%`
                        : "—"}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 5-Star Timeline */}
        <div className="mt-4">
          <div className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">
            {t.pool.fiveStarTimeline} ({stats.fiveStarHistory.length})
          </div>
          {stats.fiveStarHistory.length === 0 ? (
            <div className="rounded-xl bg-[var(--surface-subtle)]/60 px-3.5 py-3 text-xs text-[var(--text-muted)]">
              {t.pool.noFiveStars}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {stats.fiveStarHistory.map((hit, idx) => {
                const badge = outcomeLabel(hit.outcome, t);
                return (
                  <div
                    key={`${hit.time}-${hit.resourceId}-${idx}`}
                    title={`${hit.name} · ${hit.time}`}
                    className={`inline-flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-shadow hover:shadow-xs ${pityBadgeClass(
                      hit.pullsUsed,
                      stats.softPity5Start,
                    )}`}
                  >
                    <ItemAvatar
                      resourceId={hit.resourceId}
                      name={hit.name}
                      qualityLevel={5}
                      resourceType={hit.resourceType}
                      iconSrc={iconMap[String(hit.resourceId)]}
                      size="md"
                    />
                    <div className="flex flex-col leading-tight">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[var(--text-primary)]">{hit.name}</span>
                        {badge && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${outcomePillClass(
                              hit.outcome,
                            )}`}
                          >
                            {badge}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums">
                        <span
                          className={`rounded-md px-1.5 py-0.2 font-bold ${pityPillClass(
                            hit.pullsUsed,
                            stats.softPity5Start,
                          )}`}
                        >
                          {hit.pullsUsed}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {hit.time.slice(5, 10)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <h3 className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
            {t.pool.rarityBreakdown}
          </h3>
          <div ref={rarityChartRef} className="h-56 w-full" />
        </div>
        <PityDistributionChart
          hits={stats.fiveStarHistory}
          hardPity5={stats.hardPity5}
          softPity5Start={stats.softPity5Start}
          theme={theme}
          t={t}
        />
      </div>

      {/* Banner / Rerun Phase Segmented Statistics */}
      <BannerBreakdown
        stats={stats}
        locale={locale}
        t={t}
        iconMap={iconMap}
        activeSegmentId={selectedSegment?.segmentId ?? null}
        onSelectSegment={(seg) => {
          setSelectedSegment(seg);
          setPage(1);
        }}
      />

      {/* Pull History Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {t.pool.historyTitle}{" "}
              <span className="font-normal text-[var(--text-muted)] tabular-nums">
                ({filteredRecords.length})
              </span>
            </h3>
            {selectedSegment && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSegment(null);
                  setPage(1);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-teal-600/12 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-600/20 dark:bg-teal-400/15 dark:text-teal-200"
              >
                <span>
                  {formatMessage(t.pool.segmentFilterActive, {
                    label: formatSegmentTitle(selectedSegment, t),
                  })}
                </span>
                <X size={11} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={t.pool.searchPlaceholder}
                className="h-8 w-52 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-8 pr-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-teal-600 dark:focus:border-teal-400"
              />
            </div>

            <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-xs">
              {(
                [
                  ["all", t.pool.allRarity],
                  ["5", t.pool.star5],
                  ["4", t.pool.star4],
                  ["3", t.pool.star3],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setRarityFilter(value);
                    setPage(1);
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                    rarityFilter === value
                      ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2 font-semibold">{t.pool.colTime}</th>
                <th className="px-3 py-2 font-semibold">{t.pool.colName}</th>
                <th className="px-3 py-2 font-semibold">{t.pool.colType}</th>
                <th className="px-3 py-2 text-center font-semibold">{t.pool.colRank}</th>
                <th className="px-3 py-2 text-center font-semibold">{t.pool.colTotal}</th>
                <th className="px-3 py-2 text-center font-semibold">{t.pool.colPity}</th>
                <th className="px-3 py-2 text-center font-semibold">{t.pool.colNote}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]/60">
              {pagedRecords.map((rec) => {
                const displayType = localizeResourceType(rec.resourceId, rec.resourceType, locale);
                const note = outcomeLabel(rec.outcome, t);
                const rowTone =
                  rec.qualityLevel >= 5
                    ? "bg-amber-500/8 font-semibold text-amber-700 dark:text-amber-300"
                    : rec.qualityLevel === 4
                      ? "bg-violet-500/6 font-medium text-violet-700 dark:text-violet-300"
                      : "text-[var(--text-primary)]";

                return (
                  <tr key={`${rec.totalIndex}-${rec.time}-${rec.resourceId}`} className={rowTone}>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-[var(--text-secondary)]">
                      {rec.time}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <ItemAvatar
                          resourceId={rec.resourceId}
                          name={rec.name}
                          qualityLevel={rec.qualityLevel}
                          resourceType={rec.resourceType}
                          iconSrc={iconMap[String(rec.resourceId)]}
                          size="sm"
                        />
                        <span>{rec.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{displayType}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{rec.qualityLevel}★</td>
                    <td className="px-3 py-2 text-center tabular-nums">{rec.totalIndex}</td>
                    <td className="px-3 py-2 text-center tabular-nums">{rec.pityIndex}</td>
                    <td className="px-3 py-2 text-center">{note ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-xs">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.pool.pagePrev}
            </button>
            <span className="px-1 text-[var(--text-secondary)] tabular-nums">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.pool.pageNext}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
