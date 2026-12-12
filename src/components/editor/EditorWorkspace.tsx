import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Columns2,
  Download,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  Hand,
  Maximize2,
  Mic,
  Minimize2,
  PanelRight,
  Redo2,
  SearchCode,
  Settings,
  Undo2,
} from 'lucide-react';
import { exportNotebookToPdf, exportPageToPng } from '../../engine/pdfExport';
import { getBlobCached, useAppStore } from '../../store/useAppStore';
import { AudioPanel } from './AudioPanel';
import { NotePane } from './NotePane';
import { PageSidebar } from './PageSidebar';
import { SettingsModal } from './SettingsModal';
import { Toolbar } from './Toolbar';

export function EditorWorkspace() {
  const {
    notebooks,
    activeNotebookId,
    splitNotebookId,
    activePane,
    splitRatio,
    focusMode,
    primaryPageIndex,
    secondaryPageIndex,
    saveStatus,
    settings,
    history,
    closeNotebook,
    renameNotebook,
    toggleSplitView,
    setSplitNotebookId,
    setSplitRatio,
    setFocusMode,
    setPanePageIndex,
    updateElements,
    updateSettings,
    undo,
    redo,
    copySelectedElements,
    pasteClipboardElements,
  } = useAppStore();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [zoomBoxOpen, setZoomBoxOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef(false);

  const primaryNb = notebooks.find((n) => n.id === activeNotebookId);
  const secondaryNb = splitNotebookId ? notebooks.find((n) => n.id === splitNotebookId) : undefined;

  const focusedNb = activePane === 'secondary' && secondaryNb ? secondaryNb : primaryNb;
  const focusedPageIdx = activePane === 'secondary' && secondaryNb ? secondaryPageIndex : primaryPageIndex;
  const focusedPage = focusedNb?.pages[focusedPageIdx] ?? focusedNb?.pages[0];

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (!focusedNb) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(focusedNb.id);
        else undo(focusedNb.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo(focusedNb.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        copySelectedElements(focusedNb.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && focusedPage) {
        pasteClipboardElements(focusedNb.id, focusedPage.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedNb, focusedPage, undo, redo, copySelectedElements, pasteClipboardElements]);

  if (!primaryNb) return null;

  const hist = focusedNb ? history[focusedNb.id] : undefined;
  const canUndo = (hist?.past.length ?? 0) > 0;
  const canRedo = (hist?.future.length ?? 0) > 0;

  const handleBulkTape = (revealed: boolean) => {
    if (!focusedNb || !focusedPage) return;
    updateElements(focusedNb.id, focusedPage.id, (els) =>
      els.map((el) => (el.type === 'tape' ? { ...el, revealed } : el)),
    );
  };

  const handleExportPdf = async () => {
    if (!focusedNb) return;
    setExporting(true);
    setExportMenuOpen(false);
    try {
      const bytes = await exportNotebookToPdf(focusedNb, getBlobCached);
      const copy = new Uint8Array(bytes.length);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${focusedNb.title}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Export PDF failed: ${(err as Error).message}`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportPng = async () => {
    if (!focusedNb || !focusedPage) return;
    setExporting(true);
    setExportMenuOpen(false);
    try {
      const blob = await exportPageToPng(focusedPage, focusedNb, getBlobCached);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${focusedNb.title}-p${focusedPageIdx + 1}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Export PNG failed: ${(err as Error).message}`);
    } finally {
      setExporting(false);
    }
  };

  const handleDividerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
    setSplitRatio(ratio);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Top Bar */}
      {!focusMode && (
        <header className="safe-top z-30 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 backdrop-blur-md">
          {/* Left: Back, Title, Undo/Redo */}
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              onClick={closeNotebook}
              className="flex h-9 items-center gap-1 rounded-xl px-2.5 text-sm font-medium hover:bg-[var(--bg-muted)]"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Library</span>
            </button>

            <input
              value={primaryNb.title}
              onChange={(e) => renameNotebook(primaryNb.id, e.target.value)}
              className="max-w-[180px] truncate rounded-lg bg-transparent px-2 py-1 text-sm font-semibold outline-none hover:bg-[var(--bg-muted)] focus:bg-[var(--bg-surface-solid)] sm:max-w-[260px]"
            />

            <span className="hidden rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] md:inline">
              {primaryNb.mode === 'infinite'
                ? '∞ Canvas'
                : `${primaryPageIndex + 1} / ${primaryNb.pages.length}`}
            </span>

            <span className="hidden text-[11px] text-[var(--text-tertiary)] lg:inline">
              {saveStatus === 'saving' ? 'Saving...' : 'Saved locally'}
            </span>
          </div>

          {/* Right: Undo/Redo + Feature Toggles */}
          <div className="flex items-center gap-1">
            <button
              disabled={!canUndo}
              onClick={() => focusedNb && undo(focusedNb.id)}
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)] disabled:opacity-30"
              title="Undo (2-finger tap)"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              disabled={!canRedo}
              onClick={() => focusedNb && redo(focusedNb.id)}
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)] disabled:opacity-30"
              title="Redo (3-finger tap)"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

            {/* Palm Rejection Quick Toggle */}
            <button
              onClick={() => updateSettings({ palmRejection: !settings.palmRejection })}
              className={`flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium ${
                settings.palmRejection
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'hover:bg-[var(--bg-muted)]'
              }`}
              title="Apple Pencil Palm Rejection"
            >
              <Hand className="h-4 w-4" />
              <span className="hidden xl:inline">Palm</span>
            </button>

            {/* Close-up Zoom Box */}
            <button
              onClick={() => setZoomBoxOpen((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                zoomBoxOpen ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--bg-muted)]'
              }`}
              title="Zoom Writing Box"
            >
              <SearchCode className="h-4 w-4" />
            </button>

            {/* Duo Split Screen */}
            <button
              onClick={() => toggleSplitView(primaryNb.id)}
              className={`flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium ${
                splitNotebookId
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'hover:bg-[var(--bg-muted)]'
              }`}
              title="Duo Split-Screen"
            >
              <Columns2 className="h-4 w-4" />
              <span className="hidden lg:inline">Duo</span>
            </button>

            {/* Audio Recorder */}
            <button
              onClick={() => setAudioOpen((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                audioOpen ? 'bg-red-500/15 text-red-500' : 'hover:bg-[var(--bg-muted)]'
              }`}
              title="Lecture Audio Recorder"
            >
              <Mic className="h-4 w-4" />
            </button>

            {/* Page Sidebar */}
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                sidebarOpen ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--bg-muted)]'
              }`}
              title="Pages, Outline & Bookmarks"
            >
              <PanelRight className="h-4 w-4" />
            </button>

            {/* Export Menu */}
            <div className="relative">
              <button
                disabled={exporting}
                onClick={() => setExportMenuOpen((v) => !v)}
                className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)]"
                title="Export PDF / PNG"
              >
                <Download className="h-4 w-4" />
              </button>
              {exportMenuOpen && (
                <div className="frosted-bar absolute top-full right-0 z-50 mt-1.5 w-48 rounded-xl bg-[var(--bg-surface-solid)] p-1.5 text-xs">
                  <button
                    onClick={handleExportPdf}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                  >
                    <FileText className="h-4 w-4 text-[var(--accent)]" /> Export Notebook PDF
                  </button>
                  <button
                    onClick={handleExportPng}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                  >
                    <FileImage className="h-4 w-4 text-emerald-600" /> Export Page PNG
                  </button>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    onClick={() => {
                      handleBulkTape(false);
                      setExportMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                  >
                    <EyeOff className="h-4 w-4" /> Cover All Study Tape
                  </button>
                  <button
                    onClick={() => {
                      handleBulkTape(true);
                      setExportMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                  >
                    <Eye className="h-4 w-4" /> Reveal All Study Tape
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setFocusMode(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)]"
              title="Focus Mode"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)]"
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Floating Exit Focus Mode button */}
      {focusMode && (
        <button
          onClick={() => setFocusMode(false)}
          className="frosted-bar fixed top-3 right-3 z-50 flex h-9 items-center gap-1.5 rounded-xl bg-[var(--bg-surface-solid)] px-3 text-xs font-semibold shadow-lg"
        >
          <Minimize2 className="h-3.5 w-3.5" /> Exit Focus
        </button>
      )}

      {/* Drawing Toolbar */}
      {!focusMode && focusedNb && (
        <Toolbar
          activeNotebookId={focusedNb.id}
          activePageId={focusedPage?.id ?? null}
          onBulkTape={handleBulkTape}
        />
      )}

      {/* Main Split / Single Workspace */}
      <div ref={containerRef} className="relative flex flex-1 overflow-hidden">
        {/* Primary Pane */}
        <div
          style={{ width: secondaryNb ? `${splitRatio * 100}%` : '100%' }}
          className="h-full overflow-hidden"
        >
          <NotePane
            pane="primary"
            notebook={primaryNb}
            pageIndex={primaryPageIndex}
            onChangePageIndex={(idx) => setPanePageIndex('primary', idx)}
            zoomBoxOpen={zoomBoxOpen && activePane === 'primary'}
            onCloseZoomBox={() => setZoomBoxOpen(false)}
          />
        </div>

        {/* Duo Split Divider + Secondary Pane */}
        {secondaryNb && (
          <>
            <div
              onPointerDown={(e) => {
                draggingSplitRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={handleDividerPointerMove}
              onPointerUp={() => {
                draggingSplitRef.current = false;
              }}
              className="z-20 flex w-2 cursor-col-resize items-center justify-center bg-[var(--border-subtle)] hover:bg-[var(--accent)]"
              title="Drag to resize split"
            >
              <div className="h-8 w-1 rounded-full bg-[var(--text-tertiary)]" />
            </div>

            <div
              style={{ width: `${(1 - splitRatio) * 100}%` }}
              className="flex h-full flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-1.5 text-xs">
                <select
                  value={secondaryNb.id}
                  onChange={(e) => setSplitNotebookId(e.target.value)}
                  className="max-w-[220px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2 py-1 text-xs font-medium"
                >
                  {notebooks
                    .filter((n) => !n.isTrashed)
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title} {n.id === primaryNb.id ? '(Same Note)' : ''}
                      </option>
                    ))}
                </select>
                <button
                  onClick={() => toggleSplitView(null)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  Close Split
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                <NotePane
                  pane="secondary"
                  notebook={secondaryNb}
                  pageIndex={secondaryPageIndex}
                  onChangePageIndex={(idx) => setPanePageIndex('secondary', idx)}
                  zoomBoxOpen={zoomBoxOpen && activePane === 'secondary'}
                  onCloseZoomBox={() => setZoomBoxOpen(false)}
                />
              </div>
            </div>
          </>
        )}

        {/* Right Page / Outline / Bookmarks Sidebar */}
        {sidebarOpen && focusedNb && (
          <PageSidebar
            notebook={focusedNb}
            currentPageIndex={focusedPageIdx}
            onJumpToPage={(idx) =>
              setPanePageIndex(activePane === 'secondary' && secondaryNb ? 'secondary' : 'primary', idx)
            }
            onClose={() => setSidebarOpen(false)}
          />
        )}
      </div>

      {/* Audio Recorder Floating Panel */}
      {audioOpen && focusedNb && focusedPage && (
        <AudioPanel
          notebook={focusedNb}
          currentPageId={focusedPage.id}
          onJumpToPageId={(pid) => {
            const idx = focusedNb.pages.findIndex((p) => p.id === pid);
            if (idx !== -1) {
              setPanePageIndex(activePane === 'secondary' && secondaryNb ? 'secondary' : 'primary', idx);
            }
          }}
          onClose={() => setAudioOpen(false)}
        />
      )}

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
