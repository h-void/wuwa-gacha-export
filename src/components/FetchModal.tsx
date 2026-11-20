import { useCallback, useEffect, useState } from "react";
import { Cloud, FileSearch, FolderOpen, Link2, X } from "lucide-react";
import { wuwaApi } from "@/bridge/tauri";
import type { TranslationBundle } from "@/i18n";
import type { FetchProgressEvent, SavedLogLocation } from "@/types/gacha";

interface FetchModalProps {
  initialTab: "log" | "cloud" | "manual";
  t: TranslationBundle;
  busy: boolean;
  progress: FetchProgressEvent | null;
  onClose: () => void;
  onFetchLog: (logPath?: string) => void;
  onFetchCloud: () => void;
  onFetchUrl: (rawUrl: string) => void;
  onCancelFetch: () => void;
}

export function FetchModal({
  initialTab,
  t,
  busy,
  progress,
  onClose,
  onFetchLog,
  onFetchCloud,
  onFetchUrl,
  onCancelFetch,
}: FetchModalProps) {
  const [activeTab, setActiveTab] = useState<"log" | "cloud" | "manual">(initialTab);
  const [detectedLogs, setDetectedLogs] = useState<SavedLogLocation[]>([]);
  const [selectedLogPath, setSelectedLogPath] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [scanning, setScanning] = useState(true);

  const refreshLogs = useCallback(async () => {
    setScanning(true);
    try {
      const list = await wuwaApi.detectLogs();
      setDetectedLogs(list);
      const first = list[0];
      if (first) {
        setSelectedLogPath((prev) => prev || first.path);
      }
    } catch {
      setDetectedLogs([]);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void wuwaApi
      .detectLogs()
      .then((list) => {
        if (!active) return;
        setDetectedLogs(list);
        const first = list[0];
        if (first) {
          setSelectedLogPath((prev) => prev || first.path);
        }
      })
      .catch(() => {
        if (active) setDetectedLogs([]);
      })
      .finally(() => {
        if (active) setScanning(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBrowseLog = async () => {
    const picked = await wuwaApi.pickLogFile();
    if (picked) {
      setSelectedLogPath(picked);
      await refreshLogs();
    }
  };

  const pct =
    progress?.poolTotal && progress.poolTotal > 0
      ? Math.round(((progress.poolIndex ?? 0) / progress.poolTotal) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-base font-bold text-[var(--text-primary)]">{t.fetchModal.title}</h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        {/* Busy progress view */}
        {busy ? (
          <div className="flex flex-col items-center gap-3.5 px-6 py-8 text-center">
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {t.fetchModal.fetchingTitle}
            </div>
            <div className="text-xs text-[var(--text-secondary)]">{progress?.message || "..."}</div>
            {progress?.poolTotal ? (
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-200 dark:bg-teal-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
            ) : (
              <div className="h-1.5 w-48 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div className="h-full w-1/2 animate-pulse rounded-full bg-teal-600 dark:bg-teal-400" />
              </div>
            )}
            <button
              type="button"
              onClick={onCancelFetch}
              className="mt-2 cursor-pointer rounded-lg border border-[var(--border-subtle)] px-4 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
            >
              {t.actions.cancel}
            </button>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex gap-1 border-b border-[var(--border-subtle)] px-5 pt-2.5">
              {(
                [
                  ["log", FileSearch, t.fetchModal.tabAutoLog],
                  ["cloud", Cloud, t.fetchModal.tabCloud],
                  ["manual", Link2, t.fetchModal.tabManual],
                ] as const
              ).map(([tabKey, Icon, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                    activeTab === tabKey
                      ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300"
                      : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Tab 1: Auto Log */}
            {activeTab === "log" && (
              <div className="space-y-3.5 p-5">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t.fetchModal.autoLogDesc}
                </p>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.fetchModal.detectedLogs}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleBrowseLog()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    <FolderOpen size={14} />
                    <span>{t.fetchModal.pickLogBtn}</span>
                  </button>
                </div>

                {detectedLogs.length > 0 ? (
                  <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
                    {detectedLogs.map((item) => {
                      const selected = selectedLogPath === item.path;
                      return (
                        <label
                          key={item.path}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition ${
                            selected
                              ? "border-teal-600 bg-teal-600/8 dark:border-teal-400 dark:bg-teal-400/10"
                              : "border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)]/60"
                          }`}
                        >
                          <input
                            type="radio"
                            name="logPath"
                            checked={selected}
                            onChange={() => setSelectedLogPath(item.path)}
                            className="mt-0.5 accent-teal-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="break-all text-xs font-medium text-[var(--text-primary)]">
                              {item.path}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                              {item.source.toUpperCase()} ·{" "}
                              {new Date(item.mtimeMs).toLocaleString()}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[var(--surface-subtle)]/70 p-4 text-center text-xs text-[var(--text-secondary)]">
                    {scanning ? "..." : t.fetchModal.noLogFound}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    {t.actions.close}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedLogPath}
                    onClick={() => onFetchLog(selectedLogPath)}
                    className="cursor-pointer rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {t.actions.startFetch}
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Cloud WuWa */}
            {activeTab === "cloud" && (
              <div className="space-y-3.5 p-5">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t.fetchModal.cloudDesc}
                </p>
                <ol className="list-decimal space-y-2 pl-5 text-xs text-[var(--text-primary)]">
                  <li>{t.fetchModal.cloudStep1}</li>
                  <li>{t.fetchModal.cloudStep2}</li>
                  <li>{t.fetchModal.cloudStep3}</li>
                </ol>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    {t.actions.close}
                  </button>
                  <button
                    type="button"
                    onClick={onFetchCloud}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    <Cloud size={14} />
                    <span>{t.actions.openCloudWindow}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 3: Manual URL */}
            {activeTab === "manual" && (
              <div className="space-y-3.5 p-5">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t.fetchModal.manualDesc}
                </p>
                <textarea
                  rows={4}
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder={t.fetchModal.manualPlaceholder}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-teal-600 dark:focus:border-teal-400"
                />
                <p className="text-[11px] text-[var(--text-muted)]">{t.fetchModal.dropHint}</p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-lg border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)]"
                  >
                    {t.actions.close}
                  </button>
                  <button
                    type="button"
                    disabled={!manualUrl.trim()}
                    onClick={() => onFetchUrl(manualUrl.trim())}
                    className="cursor-pointer rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {t.actions.startFetch}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
