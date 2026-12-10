import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { wuwaApi } from "@/bridge/tauri";
import { AccountBackupModal } from "@/components/AccountBackupModal";
import { EmptyState } from "@/components/EmptyState";
import { FetchModal } from "@/components/FetchModal";
import { OverviewCards } from "@/components/OverviewCards";
import { PoolDetail } from "@/components/PoolDetail";
import { PoolSelector } from "@/components/PoolSelector";
import { ShareCardModal } from "@/components/ShareCardModal";
import { TopBar } from "@/components/TopBar";
import { applyConveneMetadata } from "@/data/banners";
import { applyPoolMetadata, getPoolConfig } from "@/data/pools";
import { formatMessage, TRANSLATIONS } from "@/i18n";
import { computeAccountStats, formatUidForDisplay } from "@/lib/stats";
import type {
  AccountData,
  AccountSummary,
  AppConfig,
  BackupEntry,
  ConveneMetadata,
  FetchProgressEvent,
  FetchResult,
  IconLookupItem,
  LocaleCode,
  ThemeMode,
} from "@/types/gacha";

interface ToastItem {
  id: number;
  tone: "success" | "error" | "info";
  text: string;
}

function errorToString(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export default function App() {
  const [locale, setLocale] = useState<LocaleCode>("zh-CN");
  const [theme, setTheme] = useState<ThemeMode>(() =>
    document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
  );
  const [hideUid, setHideUid] = useState(false);
  const [syncFolderDir, setSyncFolderDir] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [activeAccount, setActiveAccount] = useState<AccountData | null>(null);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [selectedPoolId, setSelectedPoolId] = useState<string | null>(null);

  const [fetchModalOpen, setFetchModalOpen] = useState(false);
  const [fetchModalTab, setFetchModalTab] = useState<"log" | "cloud" | "manual">("log");
  const [accountModalTab, setAccountModalTab] = useState<"accounts" | "backups" | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<FetchProgressEvent | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeqRef = useRef(0);
  const [iconMap, setIconMap] = useState<Record<string, string>>({});
  const requestedIconIdsRef = useRef<Set<number>>(new Set());
  const [metadataVersion, setMetadataVersion] = useState<string>("bundled");

  const t = TRANSLATIONS[locale];

  const applyConfigState = useCallback((cfg: AppConfig) => {
    setLocale(cfg.locale);
    setTheme(cfg.theme);
    setHideUid(Boolean(cfg.hideUid));
    setSyncFolderDir(cfg.syncFolderDir ?? null);
    setDeviceId(cfg.deviceId ?? null);
    setLastSyncAt(cfg.lastSyncAt ?? null);
  }, []);

  const applyHotMetadata = useCallback((meta: ConveneMetadata) => {
    applyConveneMetadata(meta);
    applyPoolMetadata(meta.standardFiveStarCharIds, meta.extraPools);
    setMetadataVersion(`${meta.dataVersion}:${meta.phases.length}:${meta.extraPools.length}`);
  }, []);

  const overview = useMemo(() => {
    if (!activeAccount || !metadataVersion) return null;
    return computeAccountStats(activeAccount);
  }, [activeAccount, metadataVersion]);

  const activeAccountSummary = useMemo(
    () => accounts.find((a) => a.uid === activeAccount?.uid) ?? null,
    [accounts, activeAccount?.uid],
  );

  // Deduplicate all positive resourceIds + names for the active account, prioritizing 5★ and 4★ first.
  const activeIconItems = useMemo(() => {
    if (!activeAccount) return [];
    const seen = new Set<number>();
    const highPriority: IconLookupItem[] = [];
    const lowPriority: IconLookupItem[] = [];
    for (const records of Object.values(activeAccount.pools)) {
      for (const rec of records) {
        if (rec.resourceId <= 0 || seen.has(rec.resourceId)) continue;
        seen.add(rec.resourceId);
        const item: IconLookupItem = { resourceId: rec.resourceId, name: rec.name };
        if (rec.qualityLevel >= 4) {
          highPriority.push(item);
        } else {
          lowPriority.push(item);
        }
      }
    }
    return [...highPriority, ...lowPriority];
  }, [activeAccount]);

  useEffect(() => {
    const missing = activeIconItems.filter(
      (item) => !requestedIconIdsRef.current.has(item.resourceId),
    );
    if (missing.length === 0) return undefined;

    for (const item of missing) {
      requestedIconIdsRef.current.add(item.resourceId);
    }

    let disposed = false;
    void wuwaApi
      .getItemIcons(missing)
      .then((loaded) => {
        if (disposed) return;
        const keys = Object.keys(loaded);
        if (keys.length > 0) {
          setIconMap((prev) => ({ ...prev, ...loaded }));
        }
      })
      .catch(() => {
        // Allow retry if the IPC call failed temporarily
        for (const item of missing) {
          requestedIconIdsRef.current.delete(item.resourceId);
        }
      });

    return () => {
      disposed = true;
    };
  }, [activeIconItems]);

  const activePoolId = useMemo(() => {
    const ids = overview?.orderedPoolIds ?? [];
    if (ids.length === 0) return null;
    return selectedPoolId && ids.includes(selectedPoolId) ? selectedPoolId : (ids[0] ?? null);
  }, [overview, selectedPoolId]);

  // Keep document title & theme attribute synced
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${t.app.title} — ${t.app.subtitle}`;
  }, [locale, t.app.subtitle, t.app.title]);

  const pushToast = useCallback((tone: ToastItem["tone"], text: string) => {
    const id = ++toastSeqRef.current;
    setToasts((prev) => [...prev, { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5200);
  }, []);

  const refreshState = useCallback(async () => {
    const state = await wuwaApi.getInitialState();
    applyConfigState(state.config);
    setAccounts(state.accounts);
    setActiveAccount(state.activeAccount);
    setBackups(state.backups ?? []);
  }, [applyConfigState]);

  const handleFetchResult = useCallback(
    async (res: FetchResult) => {
      setActiveAccount(res.account);
      const state = await wuwaApi.getInitialState();
      applyConfigState(state.config);
      setAccounts(state.accounts);
      setBackups(state.backups ?? []);
      setFetchModalOpen(false);

      const currentT = TRANSLATIONS[state.config.locale];
      const msg =
        res.addedCount > 0
          ? formatMessage(currentT.fetchModal.successAdded, {
              added: res.addedCount,
              total: res.totalCount,
            })
          : formatMessage(currentT.fetchModal.successNoNew, {
              total: res.totalCount,
            });
      pushToast("success", msg);

      if (res.hasGapPools.length > 0) {
        pushToast(
          "info",
          formatMessage(currentT.fetchModal.gapWarning, {
            pools: res.hasGapPools.join(", "),
          }),
        );
      }
    },
    [applyConfigState, pushToast],
  );

  const runWithBusy = useCallback(
    async (task: () => Promise<FetchResult>) => {
      setBusy(true);
      setProgress(null);
      try {
        const res = await task();
        await handleFetchResult(res);
      } catch (err) {
        const message = errorToString(err);
        const lower = message.toLowerCase();
        if (
          !lower.includes("aborted") &&
          !lower.includes("cancelled") &&
          !message.includes("取消") &&
          !message.includes("キャンセル") &&
          !message.includes("취소")
        ) {
          pushToast("error", `${t.toast.errorPrefix}${message}`);
        }
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [handleFetchResult, pushToast, t.toast.errorPrefix],
  );

  const handleDroppedFile = useCallback(
    async (filePath: string) => {
      if (!filePath) return;
      if (filePath.toLowerCase().endsWith(".json")) {
        try {
          const res = await wuwaApi.importJsonPath(filePath);
          await refreshState();
          pushToast(
            "success",
            formatMessage(t.toast.imported, {
              added: res.addedCount,
              dup: res.duplicateCount,
            }),
          );
        } catch (err) {
          pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
        }
        return;
      }

      setFetchModalOpen(true);
      await runWithBusy(() => wuwaApi.fetchFromLog(filePath));
    },
    [pushToast, refreshState, runWithBusy, t.toast.errorPrefix, t.toast.imported],
  );

  // Initial load + Tauri events
  useEffect(() => {
    let disposed = false;
    let unlistenProgress: (() => void) | undefined;
    let unlistenDrop: (() => void) | undefined;

    void wuwaApi
      .getInitialState()
      .then((state) => {
        if (disposed) return;
        applyConfigState(state.config);
        setAccounts(state.accounts);
        setActiveAccount(state.activeAccount);
        setBackups(state.backups ?? []);
      })
      .catch(() => {});

    // Apply any cached hot-update metadata immediately, then silently check remote mirrors (24h TTL)
    if (isTauriRuntime()) {
      void wuwaApi
        .getConveneMetadata()
        .then((res) => {
          if (!disposed) applyHotMetadata(res.metadata);
          return wuwaApi.refreshConveneMetadata(false);
        })
        .then((res) => {
          if (!disposed && res?.updated) {
            applyHotMetadata(res.metadata);
          }
        })
        .catch(() => {});
    }

    void wuwaApi
      .onFetchProgress((ev) => {
        if (!disposed) setProgress(ev);
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenProgress = fn;
      })
      .catch(() => {});

    void wuwaApi
      .onNativeDragDrop({
        onEnter: () => setIsDragging(true),
        onLeave: () => setIsDragging(false),
        onDrop: (paths) => {
          const first = paths[0];
          if (first) void handleDroppedFile(first);
        },
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenDrop = fn;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      unlistenProgress?.();
      unlistenDrop?.();
    };
  }, [applyConfigState, applyHotMetadata, handleDroppedFile]);

  const openFetchModal = (tab: "log" | "cloud" | "manual" = "log") => {
    setFetchModalTab(tab);
    setFetchModalOpen(true);
  };

  const handleSelectAccount = async (uid: string) => {
    try {
      const acc = await wuwaApi.selectAccount(uid);
      setActiveAccount(acc);
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleSaveAlias = async (uid: string, alias: string | null) => {
    try {
      const updated = await wuwaApi.setAccountAlias(uid, alias);
      setAccounts(updated);
      pushToast("success", t.toast.aliasSaved);
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleDeleteAccount = async (uid: string) => {
    try {
      const res = await wuwaApi.deleteAccount(uid);
      setAccounts(res.accounts);
      setActiveAccount(res.activeAccount);
      setBackups(res.backups ?? []);
      pushToast("info", formatMessage(t.toast.deleted, { uid: formatUidForDisplay(uid, hideUid) }));
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleCreateSnapshot = async (uid: string) => {
    try {
      const next = await wuwaApi.createManualBackup(uid);
      setBackups(next);
      pushToast("success", t.toast.snapshotCreated);
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    try {
      const res = await wuwaApi.restoreBackup(filename);
      setAccounts(res.accounts);
      setActiveAccount(res.activeAccount);
      setBackups(res.backups);
      pushToast(
        "success",
        formatMessage(t.toast.restored, { uid: formatUidForDisplay(res.restoredUid, hideUid) }),
      );
      const latest = await wuwaApi.getInitialState();
      applyConfigState(latest.config);
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    try {
      const next = await wuwaApi.deleteBackup(filename);
      setBackups(next);
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handlePickSyncFolder = async () => {
    try {
      const cfg = await wuwaApi.pickSyncFolder();
      if (!cfg) return;
      applyConfigState(cfg);
      if (cfg.syncFolderDir) {
        pushToast("success", formatMessage(t.toast.syncFolderSet, { path: cfg.syncFolderDir }));
      }
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleClearSyncFolder = async () => {
    try {
      const cfg = await wuwaApi.clearSyncFolder();
      applyConfigState(cfg);
      pushToast("info", t.toast.syncFolderCleared);
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleOpenSyncFolder = async () => {
    try {
      await wuwaApi.openSyncFolder();
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleSyncFolderBackupNow = async () => {
    try {
      const res = await wuwaApi.syncFolderBackupNow();
      setLastSyncAt(res.syncedAt);
      pushToast(
        "success",
        formatMessage(t.toast.syncFolderBackedUp, { accounts: res.accountCount }),
      );
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleMergeFromSyncFolder = async () => {
    try {
      const res = await wuwaApi.mergeFromSyncFolder();
      applyConfigState(res.config);
      setAccounts(res.accounts);
      setActiveAccount(res.activeAccount);
      setBackups(res.backups ?? []);
      if (res.merge.addedCount > 0) {
        pushToast(
          "success",
          formatMessage(t.toast.syncFolderMerged, {
            files: res.merge.filesMerged,
            added: res.merge.addedCount,
          }),
        );
      } else {
        pushToast(
          "info",
          formatMessage(t.toast.syncFolderNoNew, {
            files: res.merge.filesScanned,
          }),
        );
      }
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleChangeLocale = async (nextLocale: LocaleCode) => {
    setLocale(nextLocale);
    await wuwaApi.updateSettings({ locale: nextLocale });
  };

  const handleToggleTheme = async () => {
    const next: ThemeMode = theme === "light" ? "dark" : "light";
    setTheme(next);
    await wuwaApi.updateSettings({ theme: next });
  };

  const handleToggleHideUid = async () => {
    const next = !hideUid;
    setHideUid(next);
    await wuwaApi.updateSettings({ hideUid: next });
  };

  const handleExportExcel = async () => {
    if (!activeAccount) return;
    try {
      const res = await wuwaApi.exportExcel(activeAccount.uid);
      if (res) pushToast("success", formatMessage(t.toast.exported, { path: res.filePath }));
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleExportNativeJson = async () => {
    if (!activeAccount) return;
    try {
      const res = await wuwaApi.exportNativeJson(activeAccount.uid);
      if (res) pushToast("success", formatMessage(t.toast.exported, { path: res.filePath }));
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleExportWuwaTracker = async () => {
    if (!activeAccount) return;
    try {
      const res = await wuwaApi.exportWuwaTrackerJson(activeAccount.uid);
      if (res) pushToast("success", formatMessage(t.toast.exported, { path: res.filePath }));
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleSaveShareImage = async (pngBase64: string, defaultName: string) => {
    try {
      if (isTauriRuntime()) {
        const res = await wuwaApi.saveShareImage(pngBase64, defaultName);
        if (res) pushToast("success", formatMessage(t.toast.exported, { path: res.filePath }));
        return;
      }
      const link = document.createElement("a");
      link.href = pngBase64;
      link.download = defaultName;
      link.click();
      pushToast("success", formatMessage(t.toast.exported, { path: defaultName }));
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const handleImportJson = async () => {
    try {
      const res = await wuwaApi.importJsonFile();
      if (!res) return;
      await refreshState();
      pushToast(
        "success",
        formatMessage(t.toast.imported, {
          added: res.addedCount,
          dup: res.duplicateCount,
        }),
      );
    } catch (err) {
      pushToast("error", `${t.toast.errorPrefix}${errorToString(err)}`);
    }
  };

  const selectedPoolStats =
    overview && activePoolId ? (overview.pools[activePoolId] ?? null) : null;

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <TopBar
        accounts={accounts}
        activeUid={activeAccount?.uid ?? null}
        backupCount={backups.length}
        locale={locale}
        theme={theme}
        hideUid={hideUid}
        t={t}
        busy={busy}
        onSelectAccount={(uid) => void handleSelectAccount(uid)}
        onOpenAccountManager={(tab) => setAccountModalTab(tab)}
        onOpenFetch={() => openFetchModal("log")}
        onQuickRefresh={() => {
          if (!activeAccount) return;
          setFetchModalOpen(true);
          void runWithBusy(() => wuwaApi.fetchFromSavedUrl(activeAccount.uid));
        }}
        onExportExcel={() => void handleExportExcel()}
        onExportNativeJson={() => void handleExportNativeJson()}
        onExportWuwaTracker={() => void handleExportWuwaTracker()}
        onOpenShareCard={() => setShareModalOpen(true)}
        onImportJson={() => void handleImportJson()}
        onOpenDataFolder={() => void wuwaApi.openDataFolder()}
        onChangeLocale={(next) => void handleChangeLocale(next)}
        onToggleTheme={() => void handleToggleTheme()}
        onToggleHideUid={() => void handleToggleHideUid()}
      />

      <main className="mx-auto max-w-[1260px] space-y-5 px-6 py-6">
        {!activeAccount || !overview || overview.totalPulls === 0 ? (
          <EmptyState
            t={t}
            onOpenFetch={openFetchModal}
            onImportJson={() => void handleImportJson()}
          />
        ) : (
          <>
            <OverviewCards overview={overview} t={t} updatedAt={activeAccount.updatedAt} />

            <PoolSelector
              overview={overview}
              selectedPoolId={activePoolId}
              locale={locale}
              t={t}
              onSelect={setSelectedPoolId}
            />

            {selectedPoolStats && activePoolId && (
              <PoolDetail
                key={`${activePoolId}:${metadataVersion}`}
                stats={selectedPoolStats}
                poolConfig={getPoolConfig(activePoolId)}
                locale={locale}
                theme={theme}
                t={t}
                iconMap={iconMap}
                onOpenShareCard={() => setShareModalOpen(true)}
              />
            )}
          </>
        )}
      </main>

      {fetchModalOpen && (
        <FetchModal
          initialTab={fetchModalTab}
          t={t}
          busy={busy}
          progress={progress}
          onClose={() => setFetchModalOpen(false)}
          onFetchLog={(logPath) => void runWithBusy(() => wuwaApi.fetchFromLog(logPath))}
          onFetchCloud={() => void runWithBusy(() => wuwaApi.fetchFromCloud())}
          onFetchUrl={(rawUrl) => void runWithBusy(() => wuwaApi.fetchFromUrl(rawUrl))}
          onCancelFetch={() => void wuwaApi.cancelFetch()}
        />
      )}

      {accountModalTab && (
        <AccountBackupModal
          initialTab={accountModalTab}
          accounts={accounts}
          activeUid={activeAccount?.uid ?? null}
          backups={backups}
          hideUid={hideUid}
          syncFolderDir={syncFolderDir}
          deviceId={deviceId}
          lastSyncAt={lastSyncAt}
          t={t}
          busy={busy}
          onClose={() => setAccountModalTab(null)}
          onSelectAccount={handleSelectAccount}
          onSaveAlias={handleSaveAlias}
          onDeleteAccount={handleDeleteAccount}
          onOpenFetch={() => openFetchModal("log")}
          onCreateSnapshot={handleCreateSnapshot}
          onRestoreBackup={handleRestoreBackup}
          onDeleteBackup={handleDeleteBackup}
          onPickSyncFolder={handlePickSyncFolder}
          onClearSyncFolder={handleClearSyncFolder}
          onOpenSyncFolder={handleOpenSyncFolder}
          onSyncFolderBackupNow={handleSyncFolderBackupNow}
          onMergeFromSyncFolder={handleMergeFromSyncFolder}
        />
      )}

      {shareModalOpen && activeAccount && overview && activePoolId && (
        <ShareCardModal
          account={activeAccount}
          alias={activeAccountSummary?.alias}
          overview={overview}
          activePoolId={activePoolId}
          locale={locale}
          initialTheme={theme}
          t={t}
          iconMap={iconMap}
          onClose={() => setShareModalOpen(false)}
          onSavePng={handleSaveShareImage}
          onCopied={() => pushToast("success", t.toast.shareCopied)}
          onError={(msg) => pushToast("error", `${t.toast.errorPrefix}${msg}`)}
        />
      )}

      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-teal-950/40 backdrop-blur-xs">
          <div className="rounded-2xl border-2 border-dashed border-teal-400 bg-[var(--surface-card)] px-8 py-6 text-sm font-bold text-[var(--text-primary)] shadow-2xl">
            {t.empty.dropZone}
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-md flex-col gap-2">
          {toasts.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
                item.tone === "success"
                  ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-100"
                  : item.tone === "error"
                    ? "border-rose-500/40 bg-rose-950/90 text-rose-100"
                    : "border-slate-500/40 bg-slate-900/95 text-slate-100"
              }`}
            >
              {item.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
