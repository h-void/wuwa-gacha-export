import { Cloud, FileSearch, Link2, Upload } from "lucide-react";
import type { TranslationBundle } from "@/i18n";

interface EmptyStateProps {
  t: TranslationBundle;
  onOpenFetch: (tab: "log" | "cloud" | "manual") => void;
  onImportJson: () => void;
}

export function EmptyState({ t, onOpenFetch, onImportJson }: EmptyStateProps) {
  return (
    <section className="mx-auto flex max-w-4xl flex-col items-center px-2 py-12 text-center">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#161922] text-[#2dd4bf] shadow-md">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="9.5"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.4"
          />
          <circle
            cx="12"
            cy="12"
            r="6.2"
            stroke="currentColor"
            strokeOpacity="0.6"
            strokeWidth="1.3"
          />
          <path
            d="M12 3.5L13.9 10.1L20.5 12L13.9 13.9L12 20.5L10.1 13.9L3.5 12L10.1 10.1L12 3.5Z"
            fill="#D9A441"
          />
        </svg>
      </div>

      <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        {t.empty.title}
      </h2>
      <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
        {t.empty.subtitle}
      </p>

      <div className="mt-8 grid w-full grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onOpenFetch("log")}
          className="group flex cursor-pointer flex-col items-start rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 text-left transition hover:-translate-y-0.5 hover:border-teal-600/60 hover:shadow-md dark:hover:border-teal-400/60"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600/12 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
            <FileSearch size={20} />
          </div>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{t.empty.cardLogTitle}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {t.empty.cardLogDesc}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenFetch("cloud")}
          className="group flex cursor-pointer flex-col items-start rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 text-left transition hover:-translate-y-0.5 hover:border-amber-600/60 hover:shadow-md dark:hover:border-amber-400/60"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
            <Cloud size={20} />
          </div>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{t.empty.cardCloudTitle}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {t.empty.cardCloudDesc}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenFetch("manual")}
          className="group flex cursor-pointer flex-col items-start rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-600/60 hover:shadow-md dark:hover:border-violet-400/60"
        >
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
            <Link2 size={20} />
          </div>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {t.empty.cardManualTitle}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {t.empty.cardManualDesc}
          </p>
        </button>
      </div>

      <button
        type="button"
        onClick={onImportJson}
        className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)]/60 px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-teal-600/60 hover:text-[var(--text-primary)]"
      >
        <Upload size={14} />
        <span>{t.actions.importJson}</span>
      </button>
    </section>
  );
}
