import { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  Smartphone,
  HardDrive,
  Sun,
  Moon,
  Monitor,
  PenTool,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { getStorageEstimate } from '../../storage/db';
import { exportLibraryBackup, importLibraryBackup } from '../../storage/backup';
import { useAppStore } from '../../store/useAppStore';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const refreshFromDB = useAppStore((s) => s.refreshFromDB);

  const [storage, setStorage] = useState({ usedBytes: 0, quotaBytes: 0 });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      getStorageEstimate().then(setStorage);
      setStatusMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const handleExportBackup = async () => {
    setBusy(true);
    setStatusMsg('Preparing full local backup (.clearnotes.zip)...');
    try {
      const blob = await exportLibraryBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `ClearNotes-Backup-${dateStr}.clearnotes.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Backup exported! Save it to iCloud Drive or Files on your iPad.');
    } catch (err) {
      setStatusMsg(`Backup failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg('Restoring backup into local IndexedDB...');
    try {
      await importLibraryBackup(file);
      await refreshFromDB();
      setStatusMsg('Backup restored successfully!');
    } catch (err) {
      setStatusMsg(`Restore failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
      <div className="frosted-bar flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface-solid)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold">ClearNotes Settings</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              100% Free, Ad-Free & Local on your device
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--bg-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Appearance */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
              Appearance
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ].map((t) => {
                const Icon = t.icon;
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => updateSettings({ theme: t.id as 'light' | 'dark' | 'system' })}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Apple Pencil & Writing */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
              <PenTool className="h-3.5 w-3.5" />
              Apple Pencil & Canvas
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
              <label className="flex cursor-pointer items-center justify-between px-4 py-3">
                <div>
                  <div className="text-sm font-medium">Apple Pencil Palm Rejection</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Only Apple Pencil writes; fingers pan, zoom & tap tape/links
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.palmRejection}
                  onChange={(e) => updateSettings({ palmRejection: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between px-4 py-3">
                <div>
                  <div className="text-sm font-medium">Draw & Hold Shape Snapping</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Pause briefly at stroke end to snap lines, circles, rectangles & triangles
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.holdToSnapShapes}
                  onChange={(e) => updateSettings({ holdToSnapShapes: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
              </label>

              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <div className="text-sm font-medium">Favorites Pen Bar Position</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Quick-switch pen & highlighter presets
                  </div>
                </div>
                <select
                  value={settings.favoritesBarPosition}
                  onChange={(e) =>
                    updateSettings({
                      favoritesBarPosition: e.target.value as 'left' | 'right' | 'bottom' | 'hidden',
                    })
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-1.5 text-sm"
                >
                  <option value="left">Left Edge</option>
                  <option value="right">Right Edge</option>
                  <option value="bottom">Bottom</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
            </div>
          </section>

          {/* Local Storage & Backup */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
              <HardDrive className="h-3.5 w-3.5" />
              Local Storage & Backup
            </h3>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="text-[var(--text-secondary)]">On-device usage</span>
                <span className="font-semibold">
                  {formatBytes(storage.usedBytes)}
                  {storage.quotaBytes > 0 ? ` / ${formatBytes(storage.quotaBytes)}` : ''}
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  disabled={busy}
                  onClick={handleExportBackup}
                  className="flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-95 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  Export Full Backup (.zip)
                </button>
                <button
                  disabled={busy}
                  onClick={() => restoreInputRef.current?.click()}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-muted)] disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  Restore Backup
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".zip"
                  onChange={handleRestoreBackup}
                  className="hidden"
                />
              </div>
              {statusMsg && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--accent)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}
            </div>
          </section>

          {/* iPad Offline Install Guide */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
              <Smartphone className="h-3.5 w-3.5" />
              Install on iPad (100% Offline App)
            </h3>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 text-sm leading-relaxed text-[var(--text-secondary)]">
              <ol className="list-inside list-decimal space-y-1.5">
                <li>
                  Open ClearNotes in <strong>Safari</strong> on your iPad (via your hosted HTTPS link
                  or local preview server).
                </li>
                <li>
                  Tap the <strong>Share</strong> icon in Safari&apos;s toolbar and choose{' '}
                  <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Launch <strong>ClearNotes</strong> from your Home Screen. It runs full-screen with
                  no Safari bars, works 100% offline, and keeps all notebooks &amp; PDFs locally on
                  your iPad.
                </li>
              </ol>
              <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
                <Sparkles className="h-3.5 w-3.5" />
                Zero ads. Zero accounts. Zero subscriptions.
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
