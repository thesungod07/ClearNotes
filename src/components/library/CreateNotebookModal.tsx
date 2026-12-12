import { useState } from 'react';
import { X, FileText, Infinity as InfinityIcon, Check } from 'lucide-react';
import { COVER_PRESETS, PAPER_COLOR_PALETTE, TEMPLATE_LABELS } from '../../engine/templates';
import type {
  NotebookCover,
  PaperColor,
  PaperOrientation,
  PaperSize,
  PaperTemplateType,
} from '../../types/models';
import { PAPER_DIMENSIONS } from '../../types/models';
import { useAppStore } from '../../store/useAppStore';
import { CoverArt } from './CoverArt';

interface CreateNotebookModalProps {
  open: boolean;
  onClose: () => void;
  defaultFolderId: string | null;
}

export function CreateNotebookModal({ open, onClose, defaultFolderId }: CreateNotebookModalProps) {
  const createNotebook = useAppStore((s) => s.createNotebook);
  const openNotebook = useAppStore((s) => s.openNotebook);
  const folders = useAppStore((s) => s.folders);

  const [title, setTitle] = useState('New Notebook');
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [mode, setMode] = useState<'paged' | 'infinite'>('paged');
  const [template, setTemplate] = useState<PaperTemplateType>('lined');
  const [paperColor, setPaperColor] = useState<PaperColor>('white');
  const [paperSize, setPaperSize] = useState<PaperSize>('ipad');
  const [orientation, setOrientation] = useState<PaperOrientation>('portrait');
  const [spacing, setSpacing] = useState<number>(28);
  const [cover, setCover] = useState<NotebookCover>({
    styleId: COVER_PRESETS[0].styleId,
    primaryColor: COVER_PRESETS[0].primaryColor,
    accentColor: COVER_PRESETS[0].accentColor,
    showTitle: true,
  });

  if (!open) return null;

  const handleCreate = async () => {
    const nb = await createNotebook({
      title,
      folderId,
      mode,
      cover,
      template,
      paperColor,
      paperSize,
      orientation,
      spacing,
    });
    onClose();
    openNotebook(nb.id, 0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
      <div className="frosted-bar flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface-solid)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-lg font-semibold">Create Notebook</h2>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--bg-muted)]"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-6 overflow-y-auto p-5 md:grid-cols-[220px_1fr]">
          {/* Live Cover Preview */}
          <div className="flex flex-col items-center gap-3">
            <div className="w-44">
              <CoverArt
                cover={cover}
                title={title || 'Untitled Note'}
                isInfinite={mode === 'infinite'}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={cover.showTitle}
                onChange={(e) => setCover({ ...cover, showTitle: e.target.checked })}
                className="rounded"
              />
              Show title on cover
            </label>
          </div>

          {/* Options */}
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Notebook Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                  placeholder="Biology Lecture 1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Folder
                </label>
                <select
                  value={folderId ?? ''}
                  onChange={(e) => setFolderId(e.target.value || null)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                >
                  <option value="">All Notes (Root)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Canvas Mode */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Notebook Type
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('paged')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    mode === 'paged'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  <FileText className="h-5 w-5 text-[var(--accent)]" />
                  <div>
                    <div className="text-sm font-medium">Paged Notebook</div>
                    <div className="text-xs text-[var(--text-secondary)]">Standard pages & PDF export</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('infinite')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    mode === 'infinite'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  <InfinityIcon className="h-5 w-5 text-[var(--accent)]" />
                  <div>
                    <div className="text-sm font-medium">Infinite Canvas</div>
                    <div className="text-xs text-[var(--text-secondary)]">Unbounded mind-map board</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Cover Style */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Cover Style
              </label>
              <div className="flex flex-wrap gap-2">
                {COVER_PRESETS.map((preset) => {
                  const selected = cover.styleId === preset.styleId;
                  return (
                    <button
                      key={preset.styleId}
                      type="button"
                      onClick={() =>
                        setCover({
                          ...cover,
                          styleId: preset.styleId,
                          primaryColor: preset.primaryColor,
                          accentColor: preset.accentColor,
                        })
                      }
                      title={preset.name}
                      className={`relative h-9 w-9 rounded-lg border-2 transition ${
                        selected ? 'scale-105 border-[var(--accent)]' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: preset.primaryColor }}
                    >
                      {selected && <Check className="mx-auto h-4 w-4 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paper Color & Template */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Paper Template
                </label>
                <select
                  value={template}
                  onChange={(e) => setTemplate(e.target.value as PaperTemplateType)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm outline-none"
                >
                  {TEMPLATE_LABELS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Paper Color
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {(Object.keys(PAPER_COLOR_PALETTE) as PaperColor[]).map((pc) => {
                    const p = PAPER_COLOR_PALETTE[pc];
                    return (
                      <button
                        key={pc}
                        type="button"
                        onClick={() => setPaperColor(pc)}
                        title={p.label}
                        className={`h-8 w-8 rounded-full border-2 transition ${
                          paperColor === pc ? 'scale-110 border-[var(--accent)]' : 'border-[var(--border-subtle)]'
                        }`}
                        style={{ backgroundColor: p.bg }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {mode === 'paged' && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Page Size
                  </label>
                  <select
                    value={paperSize}
                    onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm outline-none"
                  >
                    {(Object.keys(PAPER_DIMENSIONS) as PaperSize[]).map((sz) => (
                      <option key={sz} value={sz}>
                        {PAPER_DIMENSIONS[sz].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Orientation
                  </label>
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as PaperOrientation)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm outline-none"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Line Spacing ({spacing}px)
                  </label>
                  <input
                    type="range"
                    min={18}
                    max={44}
                    step={2}
                    value={spacing}
                    onChange={(e) => setSpacing(Number(e.target.value))}
                    className="mt-2 w-full"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreate}
            className="rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
          >
            Create Notebook
          </button>
        </div>
      </div>
    </div>
  );
}
