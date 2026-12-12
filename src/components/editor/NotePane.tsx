import { useEffect, useRef, useState } from 'react';
import { FilePlus, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { Notebook } from '../../types/models';
import { PageCanvas } from './PageCanvas';
import { ZoomBox, type ZoomRect } from './ZoomBox';

interface NotePaneProps {
  pane: 'primary' | 'secondary';
  notebook: Notebook;
  pageIndex: number;
  onChangePageIndex: (idx: number) => void;
  zoomBoxOpen: boolean;
  onCloseZoomBox: () => void;
}

export function NotePane({
  pane,
  notebook,
  pageIndex,
  onChangePageIndex,
  zoomBoxOpen,
  onCloseZoomBox,
}: NotePaneProps) {
  const {
    activePane,
    activeTool,
    settings,
    setActivePane,
    addPage,
    undo,
    redo,
  } = useAppStore();

  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [zoom, setZoom] = useState(notebook.mode === 'infinite' ? 0.8 : 0.85);
  const [pan, setPan] = useState({ x: -300, y: -200 });
  const [zoomBoxRect, setZoomBoxRect] = useState<ZoomRect>({
    x: 48,
    y: 120,
    width: 340,
    height: 110,
  });

  // Multi-touch gesture tracking (pinch zoom + 2-finger tap undo + 3-finger tap redo)
  const touchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number; midX: number; midY: number } | null>(null);
  const multiTapRef = useRef<{ count: number; maxCount: number; startTime: number; moved: boolean } | null>(null);
  const panStartRef = useRef<{ x: number; y: number; origPanX: number; origPanY: number; scrollLeft: number; scrollTop: number } | null>(null);

  // Fit initial zoom nicely to pane width
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || notebook.pages.length === 0) return;
    const availW = el.clientWidth - 48;
    const targetW = notebook.pages[0].width;
    if (availW > 100 && notebook.mode === 'paged') {
      setZoom(Math.min(1.15, Math.max(0.45, availW / targetW)));
    }
  }, [notebook.id, notebook.mode]);

  const jumpToPage = (idx: number) => {
    const clamped = Math.max(0, Math.min(notebook.pages.length - 1, idx));
    onChangePageIndex(clamped);
    const targetEl = pageRefs.current[clamped];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleScroll = () => {
    if (notebook.mode === 'infinite' || !scrollRef.current) return;
    const containerTop = scrollRef.current.scrollTop + scrollRef.current.clientHeight * 0.35;
    for (let i = 0; i < pageRefs.current.length; i++) {
      const node = pageRefs.current[i];
      if (!node) continue;
      if (node.offsetTop + node.offsetHeight >= containerTop) {
        if (i !== pageIndex) onChangePageIndex(i);
        break;
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom((z) => Math.min(3.5, Math.max(0.25, z * factor)));
    } else if (notebook.mode === 'infinite') {
      setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePane !== pane) setActivePane(pane);

    if (e.pointerType === 'touch') {
      touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const count = touchesRef.current.size;

      if (!multiTapRef.current) {
        multiTapRef.current = { count, maxCount: count, startTime: Date.now(), moved: false };
      } else {
        multiTapRef.current.count = count;
        multiTapRef.current.maxCount = Math.max(multiTapRef.current.maxCount, count);
      }

      if (count === 2) {
        const pts = Array.from(touchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStartRef.current = {
          dist,
          zoom,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
        };
        return;
      }
    }

    // Single-pointer panning in Hand mode or finger-touch when Palm Rejection is on
    const canPan =
      activeTool === 'hand' || (settings.palmRejection && e.pointerType === 'touch');
    if (canPan && scrollRef.current) {
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
        scrollLeft: scrollRef.current.scrollLeft,
        scrollTop: scrollRef.current.scrollTop,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && touchesRef.current.has(e.pointerId)) {
      const prev = touchesRef.current.get(e.pointerId)!;
      if (Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 8 && multiTapRef.current) {
        multiTapRef.current.moved = true;
      }
      touchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (touchesRef.current.size === 2 && pinchStartRef.current) {
        const pts = Array.from(touchesRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (pinchStartRef.current.dist > 10) {
          const nextZoom = Math.min(
            3.5,
            Math.max(0.25, pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)),
          );
          setZoom(nextZoom);
        }
        return;
      }
    }

    if (panStartRef.current && scrollRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      if (notebook.mode === 'infinite') {
        setPan({
          x: panStartRef.current.origPanX + dx,
          y: panStartRef.current.origPanY + dy,
        });
      } else {
        scrollRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
        scrollRef.current.scrollTop = panStartRef.current.scrollTop - dy;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      touchesRef.current.delete(e.pointerId);
      if (touchesRef.current.size < 2) {
        pinchStartRef.current = null;
      }
      if (touchesRef.current.size === 0 && multiTapRef.current) {
        const elapsed = Date.now() - multiTapRef.current.startTime;
        if (!multiTapRef.current.moved && elapsed < 320) {
          if (multiTapRef.current.maxCount === 2) undo(notebook.id);
          else if (multiTapRef.current.maxCount >= 3) redo(notebook.id);
        }
        multiTapRef.current = null;
      }
    }
    panStartRef.current = null;
  };

  const activePage = notebook.pages[pageIndex] ?? notebook.pages[0];

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-app)] ${
        activePane === pane ? 'ring-1 ring-inset ring-[var(--accent)]/25' : ''
      }`}
    >
      {/* Scroll / Pan Viewport */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`flex-1 ${
          notebook.mode === 'infinite'
            ? 'canvas-touch-none relative overflow-hidden'
            : 'overflow-auto'
        }`}
      >
        {notebook.mode === 'infinite' ? (
          <div
            className="absolute origin-top-left"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px)`,
            }}
          >
            {activePage && (
              <PageCanvas
                notebookId={notebook.id}
                pdfBlobId={notebook.pdfBlobId}
                page={activePage}
                pageIndex={0}
                zoom={zoom}
                onJumpToPage={jumpToPage}
                zoomBoxRect={zoomBoxOpen ? zoomBoxRect : null}
                onChangeZoomBoxRect={setZoomBoxRect}
              />
            )}
          </div>
        ) : (
          <div className="flex min-w-full flex-col items-center gap-6 px-6 py-6 pb-32">
            {notebook.pages.map((p, idx) => (
              <div
                key={p.id}
                ref={(el) => {
                  pageRefs.current[idx] = el;
                }}
              >
                <PageCanvas
                  notebookId={notebook.id}
                  pdfBlobId={notebook.pdfBlobId}
                  page={p}
                  pageIndex={idx}
                  zoom={zoom}
                  onJumpToPage={jumpToPage}
                  zoomBoxRect={zoomBoxOpen && idx === pageIndex ? zoomBoxRect : null}
                  onChangeZoomBoxRect={setZoomBoxRect}
                />
              </div>
            ))}

            <button
              onClick={() => addPage(notebook.id, notebook.pages.length - 1)}
              className="flex items-center gap-2 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-6 py-3 text-sm font-medium text-[var(--text-secondary)] shadow-2xs hover:bg-[var(--bg-muted)]"
            >
              <FilePlus className="h-4 w-4 text-[var(--accent)]" />
              Add New Page
            </button>
          </div>
        )}
      </div>

      {/* Bottom-Left Zoom Controls Pill */}
      <div className="frosted-bar absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-xl px-2 py-1 text-xs">
        <button
          onClick={() => setZoom((z) => Math.max(0.25, z - 0.15))}
          className="rounded-lg p-1 hover:bg-[var(--bg-muted)]"
          title="Zoom out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => setZoom(notebook.mode === 'infinite' ? 0.8 : 0.85)}
          className="min-w-[42px] text-center font-semibold"
          title="Reset zoom"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={() => setZoom((z) => Math.min(3.5, z + 0.15))}
          className="rounded-lg p-1 hover:bg-[var(--bg-muted)]"
          title="Zoom in"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        {notebook.mode === 'infinite' && (
          <button
            onClick={() => {
              setPan({ x: -250, y: -180 });
              setZoom(0.8);
            }}
            className="ml-1 rounded-lg p-1 hover:bg-[var(--bg-muted)]"
            title="Center canvas"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Close-up Zoom Box */}
      {zoomBoxOpen && activePage && (
        <ZoomBox
          notebookId={notebook.id}
          page={activePage}
          rect={zoomBoxRect}
          onChangeRect={setZoomBoxRect}
          onClose={onCloseZoomBox}
        />
      )}
    </div>
  );
}
