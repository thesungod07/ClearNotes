import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, CornerDownLeft, X } from 'lucide-react';
import { computeStrokeBounds, renderStroke } from '../../engine/ink';
import { renderShape } from '../../engine/shapes';
import { renderPaperTemplate, renderTapeToCanvas } from '../../engine/templates';
import { useAppStore } from '../../store/useAppStore';
import type { Page, StrokeElement, StrokePoint } from '../../types/models';

export interface ZoomRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ZoomBoxProps {
  notebookId: string;
  page: Page;
  rect: ZoomRect;
  onChangeRect: (next: ZoomRect) => void;
  onClose: () => void;
}

export function ZoomBox({ notebookId, page, rect, onChangeRect, onClose }: ZoomBoxProps) {
  const {
    activeTool,
    penType,
    penColor,
    penSize,
    penOpacity,
    highlighterColor,
    highlighterSize,
    highlighterOpacity,
    highlighterStraight,
    settings,
    addElement,
  } = useAppStore();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<StrokePoint[] | null>(null);
  const activePointerId = useRef<number | null>(null);
  const autoAdvanceTimer = useRef<number | null>(null);

  const boxW = Math.min(720, typeof window !== 'undefined' ? window.innerWidth - 32 : 680);
  const boxH = 220;
  const zoomScaleX = boxW / Math.max(1, rect.width);
  const zoomScaleY = boxH / Math.max(1, rect.height);
  const scale = Math.min(zoomScaleX, zoomScaleY);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = boxW * dpr;
    canvas.height = boxH * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr * scale, dpr * scale);
    ctx.translate(-rect.x, -rect.y);

    renderPaperTemplate(ctx, page.width, page.height, page.template, page.paperColor, page.spacing);

    for (const el of page.elements) {
      if (el.type === 'stroke' && el.tool === 'highlighter') {
        renderStroke(ctx, el, page.paperColor);
      }
    }
    for (const el of page.elements) {
      if (el.type === 'stroke' && el.tool !== 'highlighter') {
        renderStroke(ctx, el, page.paperColor);
      } else if (el.type === 'shape') {
        renderShape(ctx, el);
      } else if (el.type === 'tape') {
        renderTapeToCanvas(ctx, el.x, el.y, el.width, el.height, el.rotation, el.pattern, el.color, el.revealed);
      }
    }
    ctx.restore();
  }, [page, rect, boxW, boxH, scale]);

  const shiftHorizontal = (dir: -1 | 1) => {
    const step = rect.width * 0.72;
    let nextX = rect.x + dir * step;
    let nextY = rect.y;
    if (nextX + rect.width > page.width) {
      nextX = 32;
      nextY = Math.min(page.height - rect.height, rect.y + page.spacing * 2);
    } else if (nextX < 0) {
      nextX = 0;
    }
    onChangeRect({ ...rect, x: nextX, y: nextY });
  };

  const handleReturnLine = () => {
    onChangeRect({
      ...rect,
      x: 32,
      y: Math.min(page.height - rect.height, rect.y + page.spacing * 2),
    });
  };

  const toPagePoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const bounds = e.currentTarget.getBoundingClientRect();
    const lx = (e.clientX - bounds.left) / scale;
    const ly = (e.clientY - bounds.top) / scale;
    return {
      x: rect.x + lx,
      y: rect.y + ly,
      pressure: e.pressure || 0.5,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (settings.palmRejection && e.pointerType === 'touch') return;
    if (activeTool !== 'pen' && activeTool !== 'highlighter') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current);
    drawingRef.current = [toPagePoint(e)];
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerId.current !== e.pointerId || !drawingRef.current) return;
    const pt = toPagePoint(e);
    drawingRef.current.push(pt);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) {
      const dpr = window.devicePixelRatio || 1;
      ctx.save();
      ctx.scale(dpr * scale, dpr * scale);
      ctx.translate(-rect.x, -rect.y);
      const preview: StrokeElement = {
        id: 'preview',
        type: 'stroke',
        tool: activeTool === 'highlighter' ? 'highlighter' : penType,
        color: activeTool === 'highlighter' ? highlighterColor : penColor,
        size: activeTool === 'highlighter' ? highlighterSize : penSize,
        opacity: activeTool === 'highlighter' ? highlighterOpacity : penOpacity,
        points: drawingRef.current,
        straightLine: activeTool === 'highlighter' ? highlighterStraight : false,
        bounds: computeStrokeBounds(drawingRef.current),
      };
      renderStroke(ctx, preview, page.paperColor);
      ctx.restore();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerId.current !== e.pointerId || !drawingRef.current) return;
    const pts = drawingRef.current;
    drawingRef.current = null;
    activePointerId.current = null;

    if (pts.length >= 1) {
      const isHl = activeTool === 'highlighter';
      const stroke: StrokeElement = {
        id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        type: 'stroke',
        tool: isHl ? 'highlighter' : penType,
        color: isHl ? highlighterColor : penColor,
        size: isHl ? highlighterSize : penSize,
        opacity: isHl ? highlighterOpacity : penOpacity,
        points: pts,
        straightLine: isHl ? highlighterStraight : false,
        bounds: computeStrokeBounds(pts, (isHl ? highlighterSize : penSize) / 2 + 6),
      };
      addElement(notebookId, page.id, stroke);

      // Auto-advance if stroke ended in the right 22% green zone
      const last = pts[pts.length - 1];
      if (last.x > rect.x + rect.width * 0.78) {
        autoAdvanceTimer.current = window.setTimeout(() => {
          shiftHorizontal(1);
        }, 550);
      }
    }
  };

  return (
    <div className="frosted-bar safe-bottom fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col overflow-hidden rounded-2xl bg-[var(--bg-surface-solid)] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-xs">
        <span className="font-semibold text-[var(--text-secondary)]">
          Close-Up Zoom Writing Box
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => shiftHorizontal(-1)}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
            title="Move left"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={handleReturnLine}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
            title="Next line (Return)"
          >
            <CornerDownLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => shiftHorizontal(1)}
            className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
            title="Advance right"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            onClick={onClose}
            className="ml-1 rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
            title="Close Zoom Box"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative" style={{ width: boxW, height: boxH }}>
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="canvas-touch-none block h-full w-full cursor-crosshair"
        />
        {/* Green auto-advance strip on right edge */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 flex w-[18%] items-center justify-center border-l border-emerald-500/30 bg-emerald-500/10 text-[10px] font-semibold text-emerald-700"
        >
          Auto →
        </div>
      </div>
    </div>
  );
}
