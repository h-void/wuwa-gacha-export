import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FolderOpen,
  Languages,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { LOCALE_OPTIONS, type TranslationBundle } from "@/i18n";
import type { AccountSummary, LocaleCode, ThemeMode } from "@/types/gacha";

interface TopBarProps {
  accounts: AccountSummary[];
  activeUid: string | null;
  locale: LocaleCode;
  theme: ThemeMode;
  t: TranslationBundle;
  busy: boolean;
  onSelectAccount: (uid: string) => void;
  onDeleteAccount: (uid: string) => void;
  onOpenFetch: () => void;
  onQuickRefresh: () => void;
  onExportExcel: () => void;
  onExportNativeJson: () => void;
  onExportWuwaTracker: () => void;
  onImportJson: () => void;
  onOpenDataFolder: () => void;
  onChangeLocale: (locale: LocaleCode) => void;
  onToggleTheme: () => void;
}

export function TopBar({
  accounts,
  activeUid,
  locale,
  theme,
  t,
  busy,
  onSelectAccount,
  onDeleteAccount,
  onOpenFetch,
  onQuickRefresh,
  onExportExcel,
  onExportNativeJson,
  onExportWuwaTracker,
  onImportJson,
  onOpenDataFolder,
  onChangeLocale,
  onToggleTheme,
}: TopBarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [localeMenuOpen, setLocaleMenuOpen] = useState(false);
  const exportWrapRef = useRef<HTMLDivElement>(null);
  const localeWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (ev: MouseEvent) => {
      if (!(ev.target instanceof Node)) return;
      if (exportWrapRef.current && !exportWrapRef.current.contains(ev.target)) {
        setExportMenuOpen(false);
      }
      if (localeWrapRef.current && !localeWrapRef.current.contains(ev.target)) {
        setLocaleMenuOpen(false);
      }
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  const activeSummary = accounts.find((a) => a.uid === activeUid);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-3 px-6 py-2.5">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#161922] text-[#2dd4bf] shadow-sm"
            aria-hidden="true"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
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
                strokeOpacity="0.55"
                strokeWidth="1.3"
              />
              <path
                d="M12 3.5L13.9 10.1L20.5 12L13.9 13.9L12 20.5L10.1 13.9L3.5 12L10.1 10.1L12 3.5Z"
                fill="#D9A441"
              />
            </svg>
          </div>
          <div className="flex flex-col leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
              {t.app.title}
            </h1>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {t.app.subtitle}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                className="h-9 min-w-[195px] cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-teal-600 dark:focus:border-teal-400 tabular-nums"
                value={activeUid ?? ""}
                disabled={busy}
                onChange={(e) => {
                  if (e.target.value) onSelectAccount(e.target.value);
                }}
              >
                {accounts.map((acc) => (
                  <option key={acc.uid} value={acc.uid}>
                    UID {acc.uid} ({acc.serverRegion === "cn" ? t.app.cnServer : t.app.globalServer}{" "}
                    · {acc.totalPulls})
                  </option>
                ))}
              </select>
              {activeSummary && (
                <button
                  type="button"
                  disabled={busy}
                  title={t.app.deleteAccount}
                  onClick={() => onDeleteAccount(activeSummary.uid)}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-transparent text-rose-600 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-rose-400"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onOpenFetch}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <Plus size={15} />
            <span>{t.actions.fetch}</span>
          </button>

          {activeUid && (
            <button
              type="button"
              disabled={busy}
              title={t.actions.refreshSaved}
              onClick={onQuickRefresh}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
              <span className="hidden md:inline">{t.actions.refreshSaved}</span>
            </button>
          )}

          {activeUid && (
            <div ref={exportWrapRef} className="relative">
              <button
                type="button"
                disabled={busy}
                onClick={() => setExportMenuOpen((v) => !v)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={14} />
                <span>{t.actions.export}</span>
                <ChevronDown size={13} />
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-50 flex min-w-[220px] flex-col gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportExcel();
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    {t.actions.exportExcel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportNativeJson();
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    {t.actions.exportNativeJson}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportWuwaTracker();
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    {t.actions.exportWuwaTracker}
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            title={t.actions.importJson}
            onClick={onImportJson}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload size={14} />
            <span className="hidden md:inline">{t.actions.import}</span>
          </button>

          <button
            type="button"
            title={t.app.openDataFolder}
            onClick={onOpenDataFolder}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <FolderOpen size={16} />
          </button>

          {/* 5-Language Switcher */}
          <div ref={localeWrapRef} className="relative">
            <button
              type="button"
              title={t.app.languageLabel}
              onClick={() => setLocaleMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <Languages size={16} />
            </button>
            {localeMenuOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-50 flex min-w-[140px] flex-col gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-lg">
                {LOCALE_OPTIONS.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setLocaleMenuOpen(false);
                      onChangeLocale(item.code);
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      item.code === locale
                        ? "bg-teal-600/15 font-semibold text-teal-700 dark:bg-teal-400/15 dark:text-teal-300"
                        : "font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            title={theme === "light" ? t.app.themeToDark : t.app.themeToLight}
            onClick={onToggleTheme}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </div>
    </header>
  );
}
