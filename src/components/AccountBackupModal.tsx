import { useEffect, useMemo, useState } from "react";
import {
  ArchiveRestore,
  Check,
  CloudUpload,
  Edit3,
  FolderOpen,
  FolderSync,
  GitMerge,
  History,
  Plus,
  Save,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { formatMessage, type TranslationBundle } from "@/i18n";
import { formatUidForDisplay } from "@/lib/stats";
import type { AccountSummary, BackupEntry, BackupKind } from "@/types/gacha";

interface AccountBackupModalProps {
  initialTab: "accounts" | "backups";
  accounts: AccountSummary[];
  activeUid: string | null;
  backups: BackupEntry[];
  hideUid: boolean;
  syncFolderDir: string | null;
  deviceId: string | null;
  lastSyncAt: string | null;
  t: TranslationBundle;
  busy: boolean;
  onClose: () => void;
  onSelectAccount: (uid: string) => Promise<void>;
  onSaveAlias: (uid: string, alias: string | null) => Promise<void>;
  onDeleteAccount: (uid: string) => Promise<void>;
  onOpenFetch: () => void;
  onCreateSnapshot: (uid: string) => Promise<void>;
  onRestoreBackup: (filename: string) => Promise<void>;
  onDeleteBackup: (filename: string) => Promise<void>;
  onPickSyncFolder: () => Promise<void>;
  onClearSyncFolder: () => Promise<void>;
  onOpenSyncFolder: () => Promise<void>;
  onSyncFolderBackupNow: () => Promise<void>;
  onMergeFromSyncFolder: () => Promise<void>;
}

function formatBackupTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function backupKindLabel(kind: BackupKind, t: TranslationBundle): string {
  if (kind === "manual") return t.accountsModal.kindManual;
  if (kind === "deleted") return t.accountsModal.kindDeleted;
  return t.accountsModal.kindAuto;
}

function backupKindClass(kind: BackupKind): string {
  if (kind === "manual") {
    return "bg-teal-600/15 text-teal-700 dark:bg-teal-400/20 dark:text-teal-300";
  }
  if (kind === "deleted") {
    return "bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-300";
  }
  return "bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200";
}

export function AccountBackupModal({
  initialTab,
  accounts,
  activeUid,
  backups,
  hideUid,
  syncFolderDir,
  deviceId,
  lastSyncAt,
  t,
  busy,
  onClose,
  onSelectAccount,
  onSaveAlias,
  onDeleteAccount,
  onOpenFetch,
  onCreateSnapshot,
  onRestoreBackup,
  onDeleteBackup,
  onPickSyncFolder,
  onClearSyncFolder,
  onOpenSyncFolder,
  onSyncFolderBackupNow,
  onMergeFromSyncFolder,
}: AccountBackupModalProps) {
  const [tab, setTab] = useState<"accounts" | "backups">(initialTab);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmRestoreFile, setConfirmRestoreFile] = useState<string | null>(null);
  const [backupScope, setBackupScope] = useState<"all" | "current">(activeUid ? "all" : "all");
  const [localBusy, setLocalBusy] = useState(false);

  const visibleBackups = useMemo(() => {
    if (backupScope === "current" && activeUid) {
      return backups.filter((b) => b.uid === activeUid);
    }
    return backups;
  }, [backups, backupScope, activeUid]);

  const disabled = busy || localBusy;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !disabled) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disabled, onClose]);

  const runAction = async (fn: () => Promise<void>) => {
    setLocalBusy(true);
    try {
      await fn();
    } finally {
      setLocalBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !disabled) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-backup-modal-title"
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            {tab === "accounts" ? (
              <Users size={18} className="text-teal-700 dark:text-teal-400" />
            ) : (
              <History size={18} className="text-amber-600 dark:text-amber-400" />
            )}
            <h2
              id="account-backup-modal-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              {t.accountsModal.title}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t.actions.close}
            onClick={onClose}
            disabled={disabled}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-5 pt-3">
          <button
            type="button"
            onClick={() => setTab("accounts")}
            className={`inline-flex cursor-pointer items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition ${
              tab === "accounts"
                ? "border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Users size={14} />
            <span>
              {t.accountsModal.tabAccounts} ({accounts.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("backups")}
            className={`inline-flex cursor-pointer items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition ${
              tab === "backups"
                ? "border-teal-700 text-teal-800 dark:border-teal-400 dark:text-teal-300"
                : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ArchiveRestore size={14} />
            <span>
              {t.accountsModal.tabBackups} ({backups.length})
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "accounts" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onClose();
                    onOpenFetch();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  <Plus size={14} />
                  <span>{t.accountsModal.addAccountBtn}</span>
                </button>
              </div>

              {accounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  {t.accountsModal.noAccounts}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {accounts.map((acc) => {
                    const isActive = acc.uid === activeUid;
                    const isEditing = editingUid === acc.uid;
                    const isConfirmingDelete = confirmDeleteUid === acc.uid;
                    const shownUid = formatUidForDisplay(acc.uid, hideUid);

                    return (
                      <div
                        key={acc.uid}
                        className={`rounded-xl border p-3.5 transition ${
                          isActive
                            ? "border-teal-600/60 bg-teal-600/8 dark:border-teal-400/60 dark:bg-teal-400/10"
                            : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-[var(--text-primary)] tabular-nums">
                                {acc.alias || `UID ${shownUid}`}
                              </span>
                              {acc.alias && (
                                <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                                  UID {shownUid}
                                </span>
                              )}
                              <span className="rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                                {acc.serverRegion === "cn" ? t.app.cnServer : t.app.globalServer}
                              </span>
                              {isActive && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-teal-700/15 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-400/20 dark:text-teal-200">
                                  <UserCheck size={11} />
                                  {t.accountsModal.activeBadge}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                              <span>
                                {formatMessage(t.accountsModal.pullsSummary, {
                                  pulls: acc.totalPulls,
                                  fiveStars: acc.fiveStarCount,
                                })}
                              </span>
                              <span>
                                {t.app.updatedAt} {formatBackupTime(acc.updatedAt)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {!isActive && (
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => void runAction(() => onSelectAccount(acc.uid))}
                                className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-50"
                              >
                                {t.accountsModal.switchBtn}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={disabled}
                              title={t.accountsModal.editAlias}
                              onClick={() => {
                                setEditingUid(isEditing ? null : acc.uid);
                                setAliasDraft(acc.alias ?? "");
                                setConfirmDeleteUid(null);
                              }}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={disabled}
                              title={t.accountsModal.deleteBtn}
                              onClick={() => {
                                setConfirmDeleteUid(isConfirmingDelete ? null : acc.uid);
                                setEditingUid(null);
                              }}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/8 text-rose-600 transition hover:bg-rose-500/15 dark:text-rose-400"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <form
                            className="mt-3 flex items-center gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              void runAction(async () => {
                                await onSaveAlias(acc.uid, aliasDraft.trim() || null);
                                setEditingUid(null);
                              });
                            }}
                          >
                            <input
                              type="text"
                              maxLength={32}
                              value={aliasDraft}
                              onChange={(e) => setAliasDraft(e.target.value)}
                              placeholder={t.accountsModal.aliasPlaceholder}
                              className="h-8 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-teal-600 dark:focus:border-teal-400"
                            />
                            <button
                              type="submit"
                              disabled={disabled}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-teal-700 px-3 text-xs font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950"
                            >
                              <Check size={13} />
                              <span>{t.actions.save}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingUid(null)}
                              className="h-8 cursor-pointer rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-secondary)]"
                            >
                              {t.actions.cancel}
                            </button>
                          </form>
                        )}

                        {isConfirmingDelete && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs">
                            <span className="font-medium text-rose-700 dark:text-rose-300">
                              {t.accountsModal.confirmDeleteInline}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  void runAction(async () => {
                                    await onDeleteAccount(acc.uid);
                                    setConfirmDeleteUid(null);
                                  })
                                }
                                className="cursor-pointer rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-rose-700"
                              >
                                {t.actions.confirm}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                              >
                                {t.actions.cancel}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Synced Folder Backup Card */}
              <div className="rounded-xl border border-teal-600/25 bg-teal-600/6 p-3.5 dark:border-teal-400/25 dark:bg-teal-400/8">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <FolderSync size={15} className="text-teal-700 dark:text-teal-400" />
                      <span>{t.accountsModal.syncFolderTitle}</span>
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                      {t.accountsModal.syncFolderDesc}
                    </p>
                  </div>
                </div>

                {syncFolderDir ? (
                  <div className="mt-3 space-y-2.5">
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2">
                      <div className="break-all font-mono text-[11px] font-medium text-[var(--text-primary)]">
                        {syncFolderDir}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-[var(--text-muted)]">
                        {deviceId && (
                          <span className="font-mono">
                            {formatMessage(t.accountsModal.syncFolderDeviceTag, { id: deviceId })}
                          </span>
                        )}
                        {lastSyncAt && (
                          <span>
                            {formatMessage(t.accountsModal.syncFolderLastSync, {
                              time: formatBackupTime(lastSyncAt),
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void runAction(onSyncFolderBackupNow)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                      >
                        <CloudUpload size={13} />
                        <span>{t.accountsModal.syncFolderBackupNow}</span>
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void runAction(onMergeFromSyncFolder)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-600/40 bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-600/10 disabled:opacity-50 dark:border-teal-400/40 dark:text-teal-200"
                      >
                        <GitMerge size={13} />
                        <span>{t.accountsModal.syncFolderMergeNow}</span>
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void runAction(onOpenSyncFolder)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-50"
                      >
                        <FolderOpen size={13} />
                        <span>{t.accountsModal.syncFolderOpen}</span>
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void runAction(onPickSyncFolder)}
                        className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:opacity-50"
                      >
                        {t.accountsModal.syncFolderChange}
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void runAction(onClearSyncFolder)}
                        className="cursor-pointer rounded-lg border border-rose-500/30 bg-rose-500/8 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-500/15 disabled:opacity-50 dark:text-rose-400"
                      >
                        {t.accountsModal.syncFolderDisable}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)]/70 px-3 py-2.5">
                    <span className="text-xs text-[var(--text-muted)]">
                      {t.accountsModal.syncFolderUnset}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void runAction(onPickSyncFolder)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                    >
                      <FolderSync size={13} />
                      <span>{t.accountsModal.syncFolderChoose}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-3.5">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t.accountsModal.backupsSubtitle}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex rounded-lg bg-[var(--surface-subtle)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setBackupScope("all")}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                        backupScope === "all"
                          ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {t.accountsModal.filterAllBackups}
                    </button>
                    {activeUid && (
                      <button
                        type="button"
                        onClick={() => setBackupScope("current")}
                        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                          backupScope === "current"
                            ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {t.accountsModal.filterCurrentUid}
                      </button>
                    )}
                  </div>

                  {activeUid && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void runAction(() => onCreateSnapshot(activeUid))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-600/40 bg-teal-600/10 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-600/20 disabled:opacity-50 dark:border-teal-400/40 dark:text-teal-200"
                    >
                      <Save size={13} />
                      <span>{t.accountsModal.createSnapshotBtn}</span>
                    </button>
                  )}
                </div>

                {visibleBackups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                    {t.accountsModal.noBackups}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleBackups.map((item) => {
                      const isConfirming = confirmRestoreFile === item.filename;
                      return (
                        <div
                          key={item.filename}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${backupKindClass(
                                    item.kind,
                                  )}`}
                                >
                                  {backupKindLabel(item.kind, t)}
                                </span>
                                <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                                  UID {formatUidForDisplay(item.uid, hideUid)}
                                </span>
                                <span className="rounded bg-[var(--surface-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                  {item.serverRegion === "cn" ? t.app.cnServer : t.app.globalServer}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                                <span>{formatBackupTime(item.createdAt)}</span>
                                <span className="font-medium text-[var(--text-secondary)]">
                                  {formatMessage(t.accountsModal.pullsSummary, {
                                    pulls: item.totalPulls,
                                    fiveStars: item.fiveStarCount,
                                  })}
                                </span>
                                <span>{formatBytes(item.sizeBytes)}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  setConfirmRestoreFile(isConfirming ? null : item.filename)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                              >
                                <ArchiveRestore size={13} />
                                <span>{t.accountsModal.restoreBtn}</span>
                              </button>
                              <button
                                type="button"
                                disabled={disabled}
                                title={t.accountsModal.deleteBackupBtn}
                                onClick={() => void runAction(() => onDeleteBackup(item.filename))}
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] transition hover:text-rose-600 dark:hover:text-rose-400"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {isConfirming && (
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                              <span className="font-medium text-amber-800 dark:text-amber-200">
                                {t.accountsModal.confirmRestoreInline}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() =>
                                    void runAction(async () => {
                                      await onRestoreBackup(item.filename);
                                      setConfirmRestoreFile(null);
                                    })
                                  }
                                  className="cursor-pointer rounded-md bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-amber-700"
                                >
                                  {t.actions.confirm}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRestoreFile(null)}
                                  className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                                >
                                  {t.actions.cancel}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
