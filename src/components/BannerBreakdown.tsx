import { useMemo, useState } from "react";
import { CalendarRange, Filter, Layers, Sparkles } from "lucide-react";
import { ItemAvatar } from "@/components/ItemAvatar";
import { formatFeaturedUnitName, hasScheduledPhasesForPool } from "@/data/banners";
import { formatMessage, type TranslationBundle } from "@/i18n";
import { computePoolSegments } from "@/lib/stats";
import type { BannerSegmentStats, FiftyFiftyOutcome, LocaleCode, PoolStats } from "@/types/gacha";

interface BannerBreakdownProps {
  stats: PoolStats;
  locale: LocaleCode;
  t: TranslationBundle;
  iconMap: Record<string, string>;
  activeSegmentId: string | null;
  onSelectSegment: (segment: BannerSegmentStats | null) => void;
}

export function formatSegmentTitle(segment: BannerSegmentStats, t: TranslationBundle): string {
  if (segment.kind === "monthly") return segment.segmentId;
  if (segment.kind === "collab") {
    return formatMessage(t.pool.segmentCollabLabel, { version: segment.version ?? "" });
  }
  if (segment.kind === "reverb") {
    return formatMessage(t.pool.segmentReverbLabel, { version: segment.version ?? "" });
  }
  return formatMessage(t.pool.segmentPhaseLabel, {
    version: segment.version ?? "",
    phase: segment.phase ?? 1,
  });
}

function outcomeShort(outcome: FiftyFiftyOutcome, t: TranslationBundle): string | null {
  if (outcome === "won") return t.pool.outcomeWon;
  if (outcome === "lost") return t.pool.outcomeLost;
  if (outcome === "guaranteed") return t.pool.outcomeGuaranteed;
  return null;
}

function pityTone(pullsUsed: number, softStart: number): string {
  if (pullsUsed <= 30) {
    return "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-200";
  }
  if (pullsUsed < softStart) {
    return "bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200";
  }
  return "bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-200";
}

export function BannerBreakdown({
  stats,
  locale,
  t,
  iconMap,
  activeSegmentId,
  onSelectSegment,
}: BannerBreakdownProps) {
  const supportsPhases = hasScheduledPhasesForPool(stats.poolId);
  const [mode, setMode] = useState<"phase" | "monthly">(supportsPhases ? "phase" : "monthly");
  const [sortBy, setSortBy] = useState<"time" | "pulls">("time");
  const [onlyFiveStar, setOnlyFiveStar] = useState(false);

  const effectiveMode = supportsPhases ? mode : "monthly";

  const segments = useMemo(() => {
    const list = computePoolSegments(stats, effectiveMode);
    const filtered = onlyFiveStar ? list.filter((s) => s.fiveStarCount > 0) : list;
    if (sortBy === "pulls") {
      return filtered.toSorted(
        (a, b) => b.totalPulls - a.totalPulls || b.lastTime.localeCompare(a.lastTime),
      );
    }
    return filtered;
  }, [stats, effectiveMode, onlyFiveStar, sortBy]);

  const maxPulls = useMemo(
    () => segments.reduce((m, s) => Math.max(m, s.totalPulls), 1),
    [segments],
  );

  if (stats.totalPulls === 0) return null;

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Layers size={15} className="text-teal-700 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {t.pool.segmentsTitle}{" "}
            <span className="font-normal text-[var(--text-muted)] tabular-nums">
              ({segments.length})
            </span>
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {supportsPhases && (
            <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setMode("phase");
                  onSelectSegment(null);
                }}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  effectiveMode === "phase"
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.pool.segmentsByPhase}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("monthly");
                  onSelectSegment(null);
                }}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  effectiveMode === "monthly"
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.pool.segmentsByMonth}
              </button>
            </div>
          )}

          <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSortBy("time")}
              className={`cursor-pointer rounded-md px-2 py-1 font-medium transition ${
                sortBy === "time"
                  ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.pool.segmentsSortTime}
            </button>
            <button
              type="button"
              onClick={() => setSortBy("pulls")}
              className={`cursor-pointer rounded-md px-2 py-1 font-medium transition ${
                sortBy === "pulls"
                  ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.pool.segmentsSortPulls}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOnlyFiveStar((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              onlyFiveStar
                ? "border-amber-500/60 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Sparkles size={12} />
            <span>{t.pool.segmentsOnlyFiveStar}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {segments.map((seg) => {
          const title = formatSegmentTitle(seg, t);
          const isSelected = activeSegmentId === seg.segmentId;
          const barPct = Math.max(4, Math.round((seg.totalPulls / maxPulls) * 100));
          const rangeText =
            seg.kind === "monthly"
              ? `${seg.firstTime.slice(0, 10)} ~ ${seg.lastTime.slice(0, 10)}`
              : `${seg.startDate} ~ ${seg.endDate}`;

          return (
            <button
              key={`${seg.kind}-${seg.segmentId}`}
              type="button"
              title={t.pool.segmentClickToFilter}
              onClick={() => onSelectSegment(isSelected ? null : seg)}
              className={`group flex cursor-pointer flex-col gap-2 rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? "border-teal-600 bg-teal-600/8 shadow-xs dark:border-teal-400 dark:bg-teal-400/10"
                  : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 hover:border-teal-600/45 hover:bg-[var(--surface-subtle)]/75 dark:hover:border-teal-400/45"
              }`}
            >
              {/* Header row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-teal-700/12 px-2 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-400/15 dark:text-teal-200">
                    {title}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                    <CalendarRange size={11} />
                    {rangeText}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] tabular-nums">
                  <span>
                    {seg.totalPulls} {t.app.pullsUnit}
                  </span>
                  {isSelected && <Filter size={12} className="text-teal-600 dark:text-teal-400" />}
                </div>
              </div>

              {/* Featured Debut / Rerun Lineup */}
              {seg.featured.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {seg.featured.map((unit) => {
                    const isDebut = unit.runNumber <= 1;
                    const runTag = isDebut
                      ? t.pool.segmentDebut
                      : formatMessage(t.pool.segmentRerun, { n: unit.runNumber - 1 });
                    return (
                      <span
                        key={`${seg.segmentId}-${unit.key}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
                      >
                        <span>{formatFeaturedUnitName(unit, locale)}</span>
                        <span
                          className={`rounded px-1 py-0.2 text-[10px] font-bold ${
                            isDebut
                              ? "bg-teal-600/15 text-teal-700 dark:bg-teal-400/20 dark:text-teal-300"
                              : "bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300"
                          }`}
                        >
                          {runTag}
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Spend Bar + KPIs */}
              <div className="space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-600 to-amber-500 transition-all dark:from-teal-400 dark:to-amber-400"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                  <span>
                    5★{" "}
                    <strong className="text-amber-600 dark:text-amber-400">
                      {seg.fiveStarCount}
                    </strong>
                  </span>
                  <span>
                    4★{" "}
                    <strong className="text-violet-600 dark:text-violet-400">
                      {seg.fourStarCount}
                    </strong>
                  </span>
                  {seg.avgPullsPerFiveStar !== null && (
                    <span>
                      {t.pool.avgFiveStar}{" "}
                      <strong className="text-[var(--text-primary)]">
                        {seg.avgPullsPerFiveStar.toFixed(1)}
                      </strong>
                    </span>
                  )}
                  {stats.hasFiftyFifty && seg.fiftyFiftyWins + seg.fiftyFiftyLosses > 0 && (
                    <span>
                      {formatMessage(t.overview.winsLosses, {
                        wins: seg.fiftyFiftyWins,
                        losses: seg.fiftyFiftyLosses,
                      })}
                    </span>
                  )}
                </div>
              </div>

              {/* 5★ hits obtained in this phase */}
              {seg.fiveStarHits.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {seg.fiveStarHits.map((hit, idx) => {
                    const outText = outcomeShort(hit.outcome, t);
                    return (
                      <div
                        key={`${hit.time}-${hit.resourceId}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px]"
                      >
                        <ItemAvatar
                          resourceId={hit.resourceId}
                          name={hit.name}
                          qualityLevel={5}
                          resourceType={hit.resourceType}
                          iconSrc={iconMap[String(hit.resourceId)]}
                          size="sm"
                        />
                        <span className="font-semibold text-[var(--text-primary)]">{hit.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.2 font-bold tabular-nums ${pityTone(
                            hit.pullsUsed,
                            stats.softPity5Start,
                          )}`}
                        >
                          {hit.pullsUsed}
                        </span>
                        {outText && (
                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                            {outText}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
