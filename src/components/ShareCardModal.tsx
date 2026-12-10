import { useEffect, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon, Loader2, X } from "lucide-react";
import type { TranslationBundle } from "@/i18n";
import { renderShareCardPng } from "@/lib/shareCard";
import type { AccountData, AccountOverviewStats, LocaleCode, ThemeMode } from "@/types/gacha";

interface ShareCardModalProps {
  account: AccountData;
  alias?: string;
  overview: AccountOverviewStats;
  activePoolId: string;
  locale: LocaleCode;
  initialTheme: ThemeMode;
  initialMaskUid?: boolean;
  t: TranslationBundle;
  iconMap: Record<string, string>;
  onClose: () => void;
  onSavePng: (pngBase64: string, defaultName: string) => Promise<void>;
  onCopied: () => void;
  onError: (message: string) => void;
}

export function ShareCardModal({
  account,
  alias,
  overview,
  activePoolId,
  locale,
  initialTheme,
  initialMaskUid = true,
  t,
  iconMap,
  onClose,
  onSavePng,
  onCopied,
  onError,
}: ShareCardModalProps) {
  const [scope, setScope] = useState<"pool" | "overview">("pool");
  const [cardTheme, setCardTheme] = useState<ThemeMode>(initialTheme);
  const [maskUidDigits, setMaskUidDigits] = useState(initialMaskUid);
  const [includePhases, setIncludePhases] = useState(true);
  const renderKey = `${account.uid}|${alias ?? ""}|${activePoolId}|${scope}|${cardTheme}|${String(maskUidDigits)}|${String(includePhases)}|${locale}|${overview.totalPulls}`;
  const [rendered, setRendered] = useState<{ key: string; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const freshPreviewUrl = rendered?.key === renderKey ? rendered.url : null;
  const displayUrl = rendered?.url ?? null;
  const rendering = freshPreviewUrl === null;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  useEffect(() => {
    let cancelled = false;
    void renderShareCardPng({
      account,
      alias,
      overview,
      activePoolId,
      scope,
      theme: cardTheme,
      maskUidDigits,
      includePhases,
      locale,
      t,
      iconMap,
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setRendered({ key: renderKey, url: dataUrl });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    renderKey,
    account,
    alias,
    overview,
    activePoolId,
    scope,
    cardTheme,
    maskUidDigits,
    includePhases,
    locale,
    t,
    iconMap,
    onError,
  ]);

  const handleSave = async () => {
    if (!freshPreviewUrl) return;
    setSaving(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
      const uidTag = maskUidDigits ? "masked" : account.uid;
      const scopeTag = scope === "overview" ? "overview" : `pool${activePoolId}`;
      const filename = `wuwa-share-${uidTag}-${scopeTag}-${stamp}.png`;
      await onSavePng(freshPreviewUrl, filename);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!freshPreviewUrl) return;
    try {
      const resp = await fetch(freshPreviewUrl);
      const blob = await resp.blob();
      if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
        onError(t.shareCard.copyFailed);
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      onCopied();
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onError(t.shareCard.copyFailed);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-card-modal-title"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ImageIcon size={17} className="text-teal-700 dark:text-teal-400" />
            <h2
              id="share-card-modal-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              {t.shareCard.title}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t.actions.close}
            onClick={onClose}
            disabled={saving}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <X size={16} />
          </button>
        </div>

        {/* Options toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setScope("pool")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  scope === "pool"
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.shareCard.scopePool}
              </button>
              <button
                type="button"
                onClick={() => setScope("overview")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  scope === "overview"
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.shareCard.scopeOverview}
              </button>
            </div>

            <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCardTheme("dark")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  cardTheme === "dark"
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.shareCard.themeDark}
              </button>
              <button
                type="button"
                onClick={() => setCardTheme("light")}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  cardTheme === "light"
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.shareCard.themeLight}
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] select-none">
              <input
                type="checkbox"
                checked={maskUidDigits}
                onChange={(e) => setMaskUidDigits(e.target.checked)}
                className="accent-teal-600"
              />
              <span>{t.shareCard.maskUid}</span>
            </label>

            {scope === "pool" && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] select-none">
                <input
                  type="checkbox"
                  checked={includePhases}
                  onChange={(e) => setIncludePhases(e.target.checked)}
                  className="accent-teal-600"
                />
                <span>{t.shareCard.includePhases}</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={rendering || saving || !freshPreviewUrl}
              onClick={() => void handleCopy()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-50"
            >
              {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              <span>{copied ? t.shareCard.copied : t.shareCard.copyImage}</span>
            </button>
            <button
              type="button"
              disabled={rendering || saving || !freshPreviewUrl}
              onClick={() => void handleSave()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <Download size={13} />
              <span>{t.shareCard.savePng}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Preview Area */}
        <div className="flex-1 overflow-y-auto bg-[var(--surface-canvas)] p-5">
          {displayUrl ? (
            <div className="relative mx-auto w-full max-w-[760px]">
              <img
                src={displayUrl}
                alt={t.shareCard.title}
                className={`w-full rounded-xl border border-[var(--border-subtle)] shadow-lg transition-opacity duration-150 ${
                  rendering ? "opacity-65" : "opacity-100"
                }`}
              />
              {rendering && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)]/90 px-3 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-md backdrop-blur-xs"
                >
                  <Loader2 size={12} className="animate-spin text-teal-600 dark:text-teal-400" />
                  <span>{t.shareCard.updating}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-72 items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 size={16} className="animate-spin" />
              <span>{t.shareCard.rendering}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
