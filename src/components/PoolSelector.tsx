import { getPoolConfig } from "@/data/pools";
import type { TranslationBundle } from "@/i18n";
import type { AccountOverviewStats, LocaleCode } from "@/types/gacha";

interface PoolSelectorProps {
  overview: AccountOverviewStats;
  selectedPoolId: string | null;
  locale: LocaleCode;
  t: TranslationBundle;
  onSelect: (poolId: string) => void;
}

export function PoolSelector({ overview, selectedPoolId, locale, t, onSelect }: PoolSelectorProps) {
  return (
    <section className="flex flex-wrap gap-2">
      {overview.orderedPoolIds.map((poolId) => {
        const stats = overview.pools[poolId];
        if (!stats) return null;
        const cfg = getPoolConfig(poolId);
        const active = selectedPoolId === poolId;

        return (
          <button
            key={poolId}
            type="button"
            onClick={() => onSelect(poolId)}
            className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs transition ${
              active
                ? "border-teal-700 bg-teal-700/10 font-semibold text-teal-800 shadow-xs dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-200"
                : "border-[var(--border-subtle)] bg-[var(--surface-card)] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            }`}
          >
            <span>{cfg.shortNames[locale]}</span>
            <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] tabular-nums">
              {stats.totalPulls}
            </span>
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
              {stats.pity5}/{stats.hardPity5}
            </span>
            {stats.isNextGuaranteed && (
              <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                {t.pool.guaranteedBadge}
              </span>
            )}
          </button>
        );
      })}
    </section>
  );
}
