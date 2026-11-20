import { formatMessage, type TranslationBundle } from "@/i18n";
import type { AccountOverviewStats } from "@/types/gacha";

interface OverviewCardsProps {
  overview: AccountOverviewStats;
  t: TranslationBundle;
  updatedAt: string;
}

export function OverviewCards({ overview, t, updatedAt }: OverviewCardsProps) {
  const formattedUpdated = updatedAt ? new Date(updatedAt).toLocaleString() : "";

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span>{formatMessage(t.overview.activePools, { count: overview.activePoolCount })}</span>
        {formattedUpdated && (
          <span className="tabular-nums">
            {t.app.updatedAt} {formattedUpdated}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.overview.totalPulls}
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {overview.totalPulls.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatMessage(t.overview.currencyEst, {
              amount: overview.currencySpent.toLocaleString(),
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.overview.fiveStars}
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
            {overview.fiveStarCount}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {overview.totalPulls > 0
              ? `${((overview.fiveStarCount / overview.totalPulls) * 100).toFixed(2)}%`
              : t.overview.noDataYet}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.overview.avgFiveStar}
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-teal-700 dark:text-teal-300 tabular-nums">
            {overview.avgPullsPerFiveStar !== null
              ? `${overview.avgPullsPerFiveStar.toFixed(1)} ${t.app.pullsUnit}`
              : "—"}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            4★ {overview.fourStarCount} · 3★ {overview.threeStarCount}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {t.overview.fiftyFiftyRate}
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
            {overview.limitedFiftyFiftyWinRate !== null
              ? `${(overview.limitedFiftyFiftyWinRate * 100).toFixed(1)}%`
              : "—"}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {overview.limitedFiveStarWins + overview.limitedFiveStarLosses > 0
              ? formatMessage(t.overview.winsLosses, {
                  wins: overview.limitedFiveStarWins,
                  losses: overview.limitedFiveStarLosses,
                })
              : t.overview.noDataYet}
          </div>
        </div>
      </div>
    </section>
  );
}
