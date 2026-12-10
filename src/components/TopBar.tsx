import { useEffect, useRef, useState } from "react";
import {
  ArchiveRestore,
  Check,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Languages,
  Moon,
  Plus,
  RefreshCw,
  Settings2,
  Sun,
  Upload,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { formatMessage, LOCALE_OPTIONS, type TranslationBundle } from "@/i18n";
import { formatUidForDisplay } from "@/lib/stats";
import type { AccountSummary, LocaleCode, ThemeMode } from "@/types/gacha";

interface TopBarProps {
  accounts: AccountSummary[];
  activeUid: string | null;
  backupCount: number;
  locale: LocaleCode;
  theme: ThemeMode;
  hideUid: boolean;
  t: TranslationBundle;
  busy: boolean;
  onSelectAccount: (uid: string) => void;
  onOpenAccountManager: (tab: "accounts" | "backups") => void;
  onOpenFetch: () => void;
  onQuickRefresh: () => void;
  onExportExcel: () => void;
  onExportNativeJson: () => void;
  onExportWuwaTracker: () => void;
  onOpenShareCard: () => void;
  onImportJson: () => void;
  onOpenDataFolder: () => void;
  onChangeLocale: (locale: LocaleCode) => void;
  onToggleTheme: () => void;
  onToggleHideUid: () => void;
}

export function TopBar({
  accounts,
  activeUid,
  backupCount,
  locale,
  theme,
  hideUid,
  t,
  busy,
  onSelectAccount,
  onOpenAccountManager,
  onOpenFetch,
  onQuickRefresh,
  onExportExcel,
  onExportNativeJson,
  onExportWuwaTracker,
  onOpenShareCard,
  onImportJson,
  onOpenDataFolder,
  onChangeLocale,
  onToggleTheme,
  onToggleHideUid,
}: TopBarProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [localeMenuOpen, setLocaleMenuOpen] = useState(false);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const exportWrapRef = useRef<HTMLDivElement>(null);
  const localeWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (ev: MouseEvent) => {
      if (!(ev.target instanceof Node)) return;
      if (accountWrapRef.current && !accountWrapRef.current.contains(ev.target)) {
        setAccountMenuOpen(false);
      }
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
          <BrandMark size="sm" />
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
          {/* Rich Multi-Account Switcher Popover */}
          <div ref={accountWrapRef} className="relative">
            <button
              type="button"
              disabled={busy}
              onClick={() => setAccountMenuOpen((v) => !v)}
              className="inline-flex h-9 min-w-[175px] max-w-[260px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <Users size={14} className="shrink-0 text-teal-700 dark:text-teal-400" />
                {activeSummary ? (
                  <span className="truncate tabular-nums">
                    {activeSummary.alias ||
                      `UID ${formatUidForDisplay(activeSummary.uid, hideUid)}`}
                  </span>
                ) : (
                  <span className="truncate text-[var(--text-muted)]">{t.app.noAccount}</span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {activeSummary && (
                  <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                    {activeSummary.serverRegion === "cn" ? t.app.cnServer : t.app.globalServer}
                  </span>
                )}
                <ChevronDown size={13} className="text-[var(--text-muted)]" />
              </div>
            </button>

            {accountMenuOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-50 flex w-[285px] flex-col gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-xl">
                {accounts.length > 0 ? (
                  <div className="max-h-60 space-y-0.5 overflow-y-auto">
                    {accounts.map((acc) => {
                      const selected = acc.uid === activeUid;
                      const shownUid = formatUidForDisplay(acc.uid, hideUid);
                      return (
                        <button
                          key={acc.uid}
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onSelectAccount(acc.uid);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            selected
                              ? "bg-teal-600/12 font-semibold text-teal-800 dark:bg-teal-400/15 dark:text-teal-200"
                              : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold">
                                {acc.alias || `UID ${shownUid}`}
                              </span>
                              <span className="shrink-0 rounded bg-[var(--surface-subtle)] px-1.5 py-0.2 text-[10px] font-medium text-[var(--text-secondary)]">
                                {acc.serverRegion === "cn" ? t.app.cnServer : t.app.globalServer}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)] tabular-nums">
                              {acc.alias ? `UID ${shownUid} · ` : ""}
                              {formatMessage(t.accountsModal.pullsSummary, {
                                pulls: acc.totalPulls,
                                fiveStars: acc.fiveStarCount,
                              })}
                            </div>
                          </div>
                          {selected && (
                            <Check
                              size={14}
                              className="shrink-0 text-teal-700 dark:text-teal-400"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-2.5 py-3 text-center text-xs text-[var(--text-muted)]">
                    {t.app.noAccount}
                  </div>
                )}

                <div className="my-0.5 border-t border-[var(--border-subtle)]" />

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenAccountManager("accounts");
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <Settings2 size={14} className="text-teal-700 dark:text-teal-400" />
                  <span>{t.actions.manageAccounts}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenAccountManager("backups");
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="flex items-center gap-2">
                    <ArchiveRestore size={14} className="text-amber-600 dark:text-amber-400" />
                    <span>{t.accountsModal.tabBackups}</span>
                  </span>
                  {backupCount > 0 && (
                    <span className="rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.2 text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                      {backupCount}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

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
              <span className="hidden lg:inline">{t.actions.refreshSaved}</span>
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
                <div className="absolute right-0 top-[calc(100%+6px)] z-50 flex min-w-[225px] flex-col gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onOpenShareCard();
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-teal-800 transition hover:bg-teal-600/10 dark:text-teal-300 dark:hover:bg-teal-400/10"
                  >
                    <ImageIcon size={14} />
                    <span>{t.actions.exportShareCard}</span>
                  </button>
                  <div className="my-0.5 border-t border-[var(--border-subtle)]" />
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
            <span className="hidden lg:inline">{t.actions.import}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            title={t.accountsModal.tabBackups}
            onClick={() => onOpenAccountManager("backups")}
            className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
          >
            <ArchiveRestore size={16} />
            {backupCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500" />
            )}
          </button>

          <button
            type="button"
            aria-pressed={hideUid}
            aria-label={hideUid ? t.app.hideUidOff : t.app.hideUidOn}
            title={hideUid ? t.app.hideUidOff : t.app.hideUidOn}
            onClick={onToggleHideUid}
            className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition focus-visible:outline-2 focus-visible:outline-teal-600 ${
              hideUid
                ? "bg-teal-600/15 text-teal-700 dark:bg-teal-400/20 dark:text-teal-300"
                : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            }`}
          >
            {hideUid ? <EyeOff size={16} /> : <Eye size={16} />}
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
