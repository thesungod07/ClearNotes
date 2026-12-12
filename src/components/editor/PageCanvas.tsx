import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  MessageSquare,
  RotateCw,
  Trash2,
  ClipboardCopy,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import {
  elementInLasso,
  getCombinedBounds,
  hitTestElement,
  splitStrokeByEraser,
  transformElements,
} from '../../engine/geometry';
import { computeStrokeBounds, renderStroke } from '../../engine/ink';
import { renderPdfPageToCanvas } from '../../engine/pdfService';
import { recognizeShape, renderShape } from '../../engine/shapes';
import { renderPaperTemplate, renderTapeToCanvas, renderWashiToCanvas } from '../../engine/templates';
import { getBlobCached, useAppStore } from '../../store/useAppStore';
import type {
  Bounds,
  ImageElement,
  Page,
  PageElement,
  ShapeElement,
  StrokeElement,
  StrokePoint,
  TapeElement,
  TextElement,
} from '../../types/models';
import type { ZoomRect } from './ZoomBox';

const imageElementCache = new Map<string, HTMLImageElement>();

async function loadImageForElement(el: ImageElement): Promise<HTMLImageElement | null> {
  const key = el.stickerSvg ? `svg:${el.stickerSvg.slice(0, 80)}:${el.stickerSvg.length}` : el.blobId;
  if (!key) return null;
  const cached = imageElementCache.get(key);
  if (cached && cached.complete) return cached;

  let src: string | null = null;
  if (el.stickerSvg) {
    src = `data:image/svg+xml;utf8,${encodeURIComponent(el.stickerSvg)}`;
  } else if (el.blobId) {
    const blob = await getBlobCached(el.blobId);
    if (blob) src = URL.createObjectURL(blob);
  }
  if (!src) return null;

  const img = new Image();
  img.src = src;
  await new Promise<void>((res) => {
    img.onload = () => res();
    img.onerror = () => res();
  });
  imageElementCache.set(key, img);
  return img;
}

interface PageCanvasProps {
  notebookId: string;
  pdfBlobId?: string;
  page: Page;
  pageIndex: number;
  zoom: number;
  onJumpToPage: (pageIndex: number) => void;
  zoomBoxRect?: ZoomRect | null;
  onChangeZoomBoxRect?: (rect: ZoomRect) => void;
}

export function PageCanvas({
  notebookId,
  pdfBlobId,
  page,
  pageIndex,
  zoom,
  onJumpToPage,
  zoomBoxRect,
  onChangeZoomBoxRect,
}: PageCanvasProps) {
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
    eraserMode,
    eraserSize,
    eraserHighlighterOnly,
    lassoMode,
    shapeKind,
    shapeColor,
    shapeFill,
    shapeWidth,
    shapeDashed,
    tapePattern,
    tapeColor,
    laserMode,
    laserColor,
    settings,
    selectedElementIds,
    selectedPageId,
    clipboardElements,
    addElement,
    updateElements,
    addComment,
    updateComment,
    deleteComment,
    setSelection,
    copySelectedElements,
    pasteClipboardElements,
    addCustomSticker,
  } = useAppStore();

  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);

  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [snapToast, setSnapToast] = useState<string | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  // Active gesture refs
  const pointerIdRef = useRef<number | null>(null);
  const strokePtsRef = useRef<StrokePoint[]>([]);
  const snappedShapeRef = useRef<ShapeElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null);
  const shapeCurrRef = useRef<{ x: number; y: number } | null>(null);
  const lassoPtsRef = useRef<{ x: number; y: number }[]>([]);
  const eraserDirtyRef = useRef(false);
  const workingElementsRef = useRef<PageElement[]>(page.elements);
  const laserTrailRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const laserRafRef = useRef<number | null>(null);

  // Selection transform drag state
  const dragActionRef = useRef<{
    kind: 'move' | 'resize' | 'rotate';
    startX: number;
    startY: number;
    origBounds: Bounds;
    origElements: PageElement[];
  } | null>(null);
  const [previewElements, setPreviewElements] = useState<PageElement[] | null>(null);

  useEffect(() => {
    workingElementsRef.current = page.elements;
  }, [page.elements]);

  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

  // 1. Background Canvas (PDF or Paper Template)
  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    if (pdfBlobId && page.pdfPageIndex !== undefined) {
      renderPdfPageToCanvas(pdfBlobId, page.pdfPageIndex, canvas, page.width, page.height, dpr).catch(
        () => {
          if (cancelled) return;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            canvas.width = page.width * dpr;
            canvas.height = page.height * dpr;
            ctx.scale(dpr, dpr);
            renderPaperTemplate(ctx, page.width, page.height, page.template, page.paperColor, page.spacing);
          }
        },
      );
    } else {
      canvas.width = Math.round(page.width * dpr);
      canvas.height = Math.round(page.height * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);
        renderPaperTemplate(ctx, page.width, page.height, page.template, page.paperColor, page.spacing);
        ctx.restore();
      }
    }

    return () => {
      cancelled = true;
    };
  }, [pdfBlobId, page.pdfPageIndex, page.width, page.height, page.template, page.paperColor, page.spacing, dpr]);

  // 2. Static Elements Canvas
  const displayedElements = previewElements ?? page.elements;

  useEffect(() => {
    const canvas = staticCanvasRef.current;
    if (!canvas) return;
    canvas.width = Math.round(page.width * dpr);
    canvas.height = Math.round(page.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const drawAll = async () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(dpr, dpr);

      // Layer 1: Images, Stickers, Washi
      for (const el of displayedElements) {
        if (el.type !== 'image') continue;
        ctx.save();
        ctx.globalAlpha = el.opacity ?? 1;
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        if (el.rotation) {
          ctx.translate(cx, cy);
          ctx.rotate(el.rotation);
          ctx.translate(-cx, -cy);
        }
        if (el.kind === 'washi') {
          ctx.translate(el.x, el.y);
          renderWashiToCanvas(ctx, el.width, el.height, el.washiPattern);
        } else {
          const img = await loadImageForElement(el);
          if (cancelled) {
            ctx.restore();
            return;
          }
          if (img) {
            ctx.drawImage(img, el.x, el.y, el.width, el.height);
          }
        }
        ctx.restore();
      }

      // Layer 2: Highlighters (under ink!)
      for (const el of displayedElements) {
        if (el.type === 'stroke' && el.tool === 'highlighter') {
          renderStroke(ctx, el, page.paperColor);
        }
      }

      // Layer 3: Ink Strokes & Shapes
      for (const el of displayedElements) {
        if (el.type === 'stroke' && el.tool !== 'highlighter') {
          renderStroke(ctx, el, page.paperColor);
        } else if (el.type === 'shape') {
          renderShape(ctx, el);
        }
      }

      // Layer 4: Active Recall Tape
      for (const el of displayedElements) {
        if (el.type === 'tape') {
          renderTapeToCanvas(
            ctx,
            el.x,
            el.y,
            el.width,
            el.height,
            el.rotation,
            el.pattern,
            el.color,
            el.revealed,
          );
        }
      }

      ctx.restore();
    };

    drawAll();
    return () => {
      cancelled = true;
    };
  }, [displayedElements, page.width, page.height, page.paperColor, dpr, renderTick]);

  // Trigger image reload check once when elements mount
  useEffect(() => {
    const imgs = page.elements.filter((e): e is ImageElement => e.type === 'image' && e.kind !== 'washi');
    if (imgs.length === 0) return;
    Promise.all(imgs.map(loadImageForElement)).then(() => setRenderTick((t) => t + 1));
  }, [page.id]);

  // 3. Live Canvas helpers
  const clearLiveCanvas = () => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    canvas.width = Math.round(page.width * dpr);
    canvas.height = Math.round(page.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const drawLiveStroke = () => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== Math.round(page.width * dpr)) {
      canvas.width = Math.round(page.width * dpr);
      canvas.height = Math.round(page.height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);

    if (snappedShapeRef.current) {
      renderShape(ctx, snappedShapeRef.current);
    } else if (strokePtsRef.current.length > 0) {
      const isHl = activeTool === 'highlighter';
      const preview: StrokeElement = {
        id: 'live',
        type: 'stroke',
        tool: isHl ? 'highlighter' : penType,
        color: isHl ? highlighterColor : penColor,
        size: isHl ? highlighterSize : penSize,
        opacity: isHl ? highlighterOpacity : penOpacity,
        points: strokePtsRef.current,
        straightLine: isHl ? highlighterStraight : false,
        bounds: computeStrokeBounds(strokePtsRef.current),
      };
      renderStroke(ctx, preview, page.paperColor);
    }
    ctx.restore();
  };

  const drawLaserLoop = () => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== Math.round(page.width * dpr)) {
      canvas.width = Math.round(page.width * dpr);
      canvas.height = Math.round(page.height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const now = performance.now();
    laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.t < 750);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);

    const pts = laserTrailRef.current;
    if (pts.length > 0) {
      if (laserMode === 'dot') {
        const last = pts[pts.length - 1];
        ctx.fillStyle = laserColor;
        ctx.shadowColor = laserColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(last.x, last.y, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let i = 1; i < pts.length; i++) {
          const age = (now - pts[i].t) / 750;
          ctx.strokeStyle = laserColor;
          ctx.globalAlpha = Math.max(0, 1 - age);
          ctx.lineWidth = Math.max(2, 7 * (1 - age));
          ctx.lineCap = 'round';
          ctx.shadowColor = laserColor;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    if (pts.length > 0) {
      laserRafRef.current = requestAnimationFrame(drawLaserLoop);
    } else {
      laserRafRef.current = null;
    }
  };

  const toPageCoords = (clientX: number, clientY: number) => {
    const rect = liveCanvasRef.current!.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
  };

  const scheduleShapeHoldSnap = () => {
    if (!settings.holdToSnapShapes || activeTool !== 'pen') return;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      const rec = recognizeShape(strokePtsRef.current);
      if (rec) {
        snappedShapeRef.current = {
          id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'shape',
          shapeKind: rec.shapeKind,
          x: rec.x,
          y: rec.y,
          width: rec.width,
          height: rec.height,
          rotation: rec.rotation,
          strokeColor: penColor,
          strokeWidth: Math.max(1.5, penSize),
          fillColor: 'transparent',
          opacity: penOpacity,
        };
        drawLiveStroke();
        setSnapToast(`Snapped to ${rec.shapeKind}`);
        window.setTimeout(() => setSnapToast(null), 1200);
      }
    }, 450);
  };

  const eraseAtPoint = (x: number, y: number) => {
    const current = workingElementsRef.current;
    let changed = false;
    const next: PageElement[] = [];

    for (const el of current) {
      if (eraserHighlighterOnly && !(el.type === 'stroke' && el.tool === 'highlighter')) {
        next.push(el);
        continue;
      }
      if (!hitTestElement(el, x, y, eraserSize)) {
        next.push(el);
        continue;
      }

      changed = true;
      if (eraserMode === 'partial' && el.type === 'stroke') {
        const split = splitStrokeByEraser(el, x, y, eraserSize);
        next.push(...split);
      }
    }

    if (changed) {
      eraserDirtyRef.current = true;
      workingElementsRef.current = next;
      setPreviewElements(next);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Allow finger panning & tapping links/tape when Palm Rejection is enabled
    if (settings.palmRejection && e.pointerType === 'touch' && activeTool !== 'hand') {
      return;
    }
    if (activeTool === 'hand') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const pt = toPageCoords(e.clientX, e.clientY);

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      snappedShapeRef.current = null;
      strokePtsRef.current = [
        {
          x: pt.x,
          y: pt.y,
          pressure: e.pressure > 0 ? e.pressure : 0.5,
          tiltX: e.tiltX,
          tiltY: e.tiltY,
        },
      ];
      drawLiveStroke();
      scheduleShapeHoldSnap();
      return;
    }

    if (activeTool === 'eraser') {
      eraserDirtyRef.current = false;
      workingElementsRef.current = page.elements;
      eraseAtPoint(pt.x, pt.y);
      return;
    }

    if (activeTool === 'shape' || activeTool === 'tape') {
      shapeStartRef.current = pt;
      shapeCurrRef.current = pt;
      return;
    }

    if (activeTool === 'lasso') {
      setSelection(null, []);
      lassoPtsRef.current = [pt];
      return;
    }

    if (activeTool === 'text') {
      const existing = [...page.elements]
        .reverse()
        .find((el): el is TextElement => el.type === 'text' && hitTestElement(el, pt.x, pt.y, 4));
      if (existing) {
        setEditingTextId(existing.id);
        return;
      }
      const newText: TextElement = {
        id: `txt_${Date.now()}`,
        type: 'text',
        x: Math.max(16, Math.min(page.width - 240, pt.x)),
        y: Math.max(16, Math.min(page.height - 80, pt.y)),
        width: 240,
        height: 48,
        rotation: 0,
        text: 'Type here...',
        fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: 18,
        color: page.paperColor === 'dark' || page.paperColor === 'midnight' ? '#F8FAFC' : '#1E293B',
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
      };
      addElement(notebookId, page.id, newText);
      setEditingTextId(newText.id);
      return;
    }

    if (activeTool === 'comment') {
      addComment(notebookId, page.id, {
        id: `cmt_${Date.now()}`,
        x: pt.x,
        y: pt.y,
        color: '#FEF08A',
        text: '',
        collapsed: false,
        createdAt: Date.now(),
      });
      return;
    }

    if (activeTool === 'laser') {
      laserTrailRef.current.push({ x: pt.x, y: pt.y, t: performance.now() });
      if (!laserRafRef.current) drawLaserLoop();
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();

    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const events = coalesced.length > 0 ? coalesced : [native];

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      if (snappedShapeRef.current) return;
      for (const ev of events) {
        const pt = toPageCoords(ev.clientX, ev.clientY);
        const last = strokePtsRef.current[strokePtsRef.current.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.2) {
          strokePtsRef.current.push({
            x: pt.x,
            y: pt.y,
            pressure: ev.pressure > 0 ? ev.pressure : 0.5,
            tiltX: ev.tiltX,
            tiltY: ev.tiltY,
          });
        }
      }
      drawLiveStroke();
      scheduleShapeHoldSnap();
      return;
    }

    const pt = toPageCoords(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      for (const ev of events) {
        const ep = toPageCoords(ev.clientX, ev.clientY);
        eraseAtPoint(ep.x, ep.y);
      }
      return;
    }

    if ((activeTool === 'shape' || activeTool === 'tape') && shapeStartRef.current) {
      shapeCurrRef.current = pt;
      const canvas = liveCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        canvas.width = Math.round(page.width * dpr);
        canvas.height = Math.round(page.height * dpr);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        const s = shapeStartRef.current;
        if (activeTool === 'shape') {
          renderShape(ctx, {
            id: 'preview',
            type: 'shape',
            shapeKind,
            x: s.x,
            y: s.y,
            width: pt.x - s.x,
            height: pt.y - s.y,
            rotation: 0,
            strokeColor: shapeColor,
            strokeWidth: shapeWidth,
            fillColor: shapeFill,
            dashed: shapeDashed,
            opacity: 1,
          });
        } else {
          const x = Math.min(s.x, pt.x);
          const y = Math.min(s.y, pt.y);
          const w = Math.max(20, Math.abs(pt.x - s.x));
          const h = Math.max(22, Math.abs(pt.y - s.y));
          renderTapeToCanvas(ctx, x, y, w, h, 0, tapePattern, tapeColor, false);
        }
        ctx.restore();
      }
      return;
    }

    if (activeTool === 'lasso') {
      lassoPtsRef.current.push(pt);
      const canvas = liveCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        canvas.width = Math.round(page.width * dpr);
        canvas.height = Math.round(page.height * dpr);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        const pts = lassoPtsRef.current;
        if (lassoMode === 'rect' && pts.length >= 2) {
          const s = pts[0];
          ctx.strokeRect(
            Math.min(s.x, pt.x),
            Math.min(s.y, pt.y),
            Math.abs(pt.x - s.x),
            Math.abs(pt.y - s.y),
          );
        } else if (pts.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }
      return;
    }

    if (activeTool === 'laser') {
      laserTrailRef.current.push({ x: pt.x, y: pt.y, t: performance.now() });
      if (!laserRafRef.current) drawLaserLoop();
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      if (snappedShapeRef.current) {
        addElement(notebookId, page.id, snappedShapeRef.current);
        snappedShapeRef.current = null;
      } else if (strokePtsRef.current.length > 0) {
        const pts = strokePtsRef.current;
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
      }
      strokePtsRef.current = [];
      clearLiveCanvas();
      return;
    }

    if (activeTool === 'eraser') {
      if (eraserDirtyRef.current) {
        const finalEls = workingElementsRef.current;
        setPreviewElements(null);
        updateElements(notebookId, page.id, () => finalEls, true);
      }
      return;
    }

    if (activeTool === 'shape' && shapeStartRef.current && shapeCurrRef.current) {
      const s = shapeStartRef.current;
      const c = shapeCurrRef.current;
      if (Math.hypot(c.x - s.x, c.y - s.y) > 8) {
        const shape: ShapeElement = {
          id: `shp_${Date.now()}`,
          type: 'shape',
          shapeKind,
          x: s.x,
          y: s.y,
          width: c.x - s.x,
          height: c.y - s.y,
          rotation: 0,
          strokeColor: shapeColor,
          strokeWidth: shapeWidth,
          fillColor: shapeFill,
          dashed: shapeDashed,
          opacity: 1,
        };
        addElement(notebookId, page.id, shape);
      }
      shapeStartRef.current = null;
      shapeCurrRef.current = null;
      clearLiveCanvas();
      return;
    }

    if (activeTool === 'tape' && shapeStartRef.current && shapeCurrRef.current) {
      const s = shapeStartRef.current;
      const c = shapeCurrRef.current;
      const x = Math.min(s.x, c.x);
      const y = Math.min(s.y, c.y);
      const w = Math.max(48, Math.abs(c.x - s.x));
      const h = Math.max(26, Math.abs(c.y - s.y));
      const tape: TapeElement = {
        id: `tape_${Date.now()}`,
        type: 'tape',
        x,
        y,
        width: w,
        height: h,
        rotation: 0,
        pattern: tapePattern,
        color: tapeColor,
        revealed: false,
      };
      addElement(notebookId, page.id, tape);
      shapeStartRef.current = null;
      shapeCurrRef.current = null;
      clearLiveCanvas();
      return;
    }

    if (activeTool === 'lasso') {
      const pts = lassoPtsRef.current;
      lassoPtsRef.current = [];
      clearLiveCanvas();

      if (pts.length >= 2) {
        let rect: Bounds | undefined;
        if (lassoMode === 'rect') {
          const s = pts[0];
          const end = pts[pts.length - 1];
          rect = {
            x: Math.min(s.x, end.x),
            y: Math.min(s.y, end.y),
            width: Math.abs(end.x - s.x),
            height: Math.abs(end.y - s.y),
          };
        }
        const matched = page.elements
          .filter((el) => elementInLasso(el, lassoMode, pts, rect))
          .map((el) => el.id);

        if (matched.length === 0) {
          // Fallback: tap-select single element
          const last = pts[pts.length - 1];
          const tapped = [...page.elements].reverse().find((el) => hitTestElement(el, last.x, last.y, 12));
          if (tapped) {
            setSelection(page.id, [tapped.id]);
            return;
          }
        }
        setSelection(matched.length > 0 ? page.id : null, matched);
      }
    }
  };

  // Selection box bounds
  const selectedElements = useMemo(() => {
    if (selectedPageId !== page.id || selectedElementIds.length === 0) return [];
    return displayedElements.filter((el) => selectedElementIds.includes(el.id));
  }, [displayedElements, selectedElementIds, selectedPageId, page.id]);

  const selectionBounds = useMemo(() => getCombinedBounds(selectedElements), [selectedElements]);

  const startSelectionDrag = (
    kind: 'move' | 'resize' | 'rotate',
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!selectionBounds) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toPageCoords(e.clientX, e.clientY);
    dragActionRef.current = {
      kind,
      startX: pt.x,
      startY: pt.y,
      origBounds: selectionBounds,
      origElements: structuredClone(page.elements),
    };
  };

  const moveSelectionDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragActionRef.current;
    if (!drag) return;
    e.stopPropagation();
    const pt = toPageCoords(e.clientX, e.clientY);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    const b = drag.origBounds;
    const pivot = { x: b.x + b.width / 2, y: b.y + b.height / 2 };

    const updated = drag.origElements.map((el) => {
      if (!selectedElementIds.includes(el.id)) return el;
      if (drag.kind === 'move') {
        return transformElements([el], dx, dy, 1, 1, 0, pivot)[0];
      }
      if (drag.kind === 'resize') {
        const sx = Math.max(0.2, (b.width + dx) / Math.max(10, b.width));
        const sy = Math.max(0.2, (b.height + dy) / Math.max(10, b.height));
        return transformElements([el], 0, 0, sx, sy, 0, { x: b.x, y: b.y })[0];
      }
      // rotate
      const a0 = Math.atan2(drag.startY - pivot.y, drag.startX - pivot.x);
      const a1 = Math.atan2(pt.y - pivot.y, pt.x - pivot.x);
      return transformElements([el], 0, 0, 1, 1, a1 - a0, pivot)[0];
    });
    setPreviewElements(updated);
  };

  const endSelectionDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragActionRef.current;
    if (!drag) return;
    e.stopPropagation();
    dragActionRef.current = null;
    if (previewElements) {
      const committed = previewElements;
      setPreviewElements(null);
      updateElements(notebookId, page.id, () => committed, true);
    }
  };

  const toggleTapeRevealed = (tapeId: string) => {
    updateElements(
      notebookId,
      page.id,
      (els) => els.map((el) => (el.id === tapeId && el.type === 'tape' ? { ...el, revealed: !el.revealed } : el)),
      true,
    );
  };

  const textElements = page.elements.filter((e): e is TextElement => e.type === 'text');
  const tapeElements = page.elements.filter((e): e is TapeElement => e.type === 'tape');

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-black/10"
      style={{
        width: page.width * zoom,
        height: page.height * zoom,
      }}
    >
      {/* Background Canvas */}
      <canvas
        ref={bgCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Static Elements Canvas */}
      <canvas
        ref={staticCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Live Drawing Canvas */}
      <canvas
        ref={liveCanvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className="canvas-touch-none absolute inset-0 h-full w-full"
        style={{
          cursor:
            activeTool === 'hand'
              ? 'grab'
              : activeTool === 'text'
                ? 'text'
                : 'crosshair',
        }}
      />

      {/* Page-Space Scaled Interactive Overlay */}
      <div
        className="pointer-events-none absolute top-0 left-0 origin-top-left"
        style={{
          width: page.width,
          height: page.height,
          transform: `scale(${zoom})`,
        }}
      >
        {/* PDF Hyperlinks */}
        {page.pdfLinks?.map((link) => (
          <button
            key={link.id}
            onClick={(e) => {
              e.stopPropagation();
              if (link.targetPageIndex !== undefined) {
                onJumpToPage(link.targetPageIndex);
              } else if (link.url) {
                window.open(link.url, '_blank', 'noopener,noreferrer');
              }
            }}
            style={{
              left: link.x,
              top: link.y,
              width: link.width,
              height: link.height,
            }}
            title={link.targetPageIndex !== undefined ? `Go to page ${link.targetPageIndex + 1}` : link.url}
            className={`group absolute rounded transition ${
              activeTool === 'hand'
                ? 'pointer-events-auto border border-blue-500/35 bg-blue-500/10 hover:bg-blue-500/20'
                : 'pointer-events-none'
            }`}
          >
            {link.url && activeTool === 'hand' && (
              <ExternalLink className="absolute -top-2 -right-2 hidden h-3.5 w-3.5 text-blue-600 group-hover:block" />
            )}
          </button>
        ))}

        {/* Tappable Active Recall Tape Overlay (active in hand, tape, or finger touch with palm rejection) */}
        {tapeElements.map((tape) => (
          <div
            key={tape.id}
            onClick={(e) => {
              if (activeTool === 'hand' || activeTool === 'tape' || settings.palmRejection) {
                e.stopPropagation();
                toggleTapeRevealed(tape.id);
              }
            }}
            style={{
              left: tape.x,
              top: tape.y,
              width: tape.width,
              height: tape.height,
              transform: tape.rotation ? `rotate(${tape.rotation}rad)` : undefined,
            }}
            title="Tap to reveal or cover"
            className={`absolute cursor-pointer ${
              activeTool === 'hand' || activeTool === 'tape'
                ? 'pointer-events-auto'
                : 'pointer-events-none'
            }`}
          />
        ))}

        {/* Text Boxes */}
        {textElements.map((txt) => {
          const isEditing = editingTextId === txt.id;
          return (
            <div
              key={txt.id}
              style={{
                left: txt.x,
                top: txt.y,
                width: txt.width,
                minHeight: txt.height,
                transform: txt.rotation ? `rotate(${txt.rotation}rad)` : undefined,
              }}
              onClick={(e) => {
                if (activeTool === 'text' || activeTool === 'hand') {
                  e.stopPropagation();
                  setEditingTextId(txt.id);
                }
              }}
              className={`absolute ${
                activeTool === 'text' || isEditing ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              {isEditing ? (
                <div className="relative rounded-lg border-2 border-[var(--accent)] bg-white/95 p-1.5 shadow-lg">
                  {/* Quick rich text formatting bar */}
                  <div className="mb-1 flex flex-wrap items-center gap-1 border-b border-slate-200 pb-1 text-xs text-slate-700">
                    <button
                      onClick={() =>
                        updateElements(notebookId, page.id, (els) =>
                          els.map((e) => (e.id === txt.id && e.type === 'text' ? { ...e, bold: !e.bold } : e)),
                        )
                      }
                      className={`rounded px-1.5 py-0.5 font-bold ${txt.bold ? 'bg-blue-100 text-blue-700' : ''}`}
                    >
                      B
                    </button>
                    <button
                      onClick={() =>
                        updateElements(notebookId, page.id, (els) =>
                          els.map((e) => (e.id === txt.id && e.type === 'text' ? { ...e, italic: !e.italic } : e)),
                        )
                      }
                      className={`rounded px-1.5 py-0.5 italic ${txt.italic ? 'bg-blue-100 text-blue-700' : ''}`}
                    >
                      I
                    </button>
                    <input
                      type="number"
                      min={10}
                      max={72}
                      value={txt.fontSize}
                      onChange={(e) =>
                        updateElements(notebookId, page.id, (els) =>
                          els.map((el) =>
                            el.id === txt.id && el.type === 'text'
                              ? { ...el, fontSize: Number(e.target.value) || 16 }
                              : el,
                          ),
                        )
                      }
                      className="w-12 rounded border border-slate-200 px-1 py-0.5 text-xs"
                    />
                    <input
                      type="color"
                      value={txt.color}
                      onChange={(e) =>
                        updateElements(notebookId, page.id, (els) =>
                          els.map((el) =>
                            el.id === txt.id && el.type === 'text' ? { ...el, color: e.target.value } : el,
                          ),
                        )
                      }
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <button
                      onClick={() => {
                        updateElements(notebookId, page.id, (els) => els.filter((el) => el.id !== txt.id));
                        setEditingTextId(null);
                      }}
                      className="ml-auto rounded p-0.5 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => setEditingTextId(null)}
                      className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                    >
                      Done
                    </button>
                  </div>
                  <textarea
                    autoFocus
                    value={txt.text}
                    onChange={(e) =>
                      updateElements(
                        notebookId,
                        page.id,
                        (els) =>
                          els.map((el) =>
                            el.id === txt.id && el.type === 'text' ? { ...el, text: e.target.value } : el,
                          ),
                        false,
                      )
                    }
                    rows={Math.max(2, txt.text.split('\n').length)}
                    style={{
                      fontSize: txt.fontSize,
                      color: txt.color,
                      fontWeight: txt.bold ? 700 : 400,
                      fontStyle: txt.italic ? 'italic' : 'normal',
                    }}
                    className="w-full resize-none bg-transparent outline-none"
                  />
                </div>
              ) : (
                <div
                  style={{
                    fontSize: txt.fontSize,
                    color: txt.color,
                    fontFamily: txt.fontFamily,
                    fontWeight: txt.bold ? 700 : 400,
                    fontStyle: txt.italic ? 'italic' : 'normal',
                    textDecoration: txt.underline ? 'underline' : 'none',
                    textAlign: txt.align,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.35,
                  }}
                >
                  {txt.text}
                </div>
              )}
            </div>
          );
        })}

        {/* Sticky Comments */}
        {page.comments.map((cmt) => (
          <div
            key={cmt.id}
            style={{ left: cmt.x, top: cmt.y }}
            className="pointer-events-auto absolute z-20"
            onClick={(e) => e.stopPropagation()}
          >
            {cmt.collapsed ? (
              <button
                onClick={() => updateComment(notebookId, page.id, cmt.id, { collapsed: false })}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-500/50 bg-amber-200 text-amber-900 shadow-md transition hover:scale-110"
                title={cmt.text || 'Sticky comment'}
              >
                <MessageSquare className="h-4 w-4" />
              </button>
            ) : (
              <div
                className="w-56 rounded-xl border border-amber-400/60 p-2.5 text-slate-900 shadow-xl"
                style={{ backgroundColor: cmt.color || '#FEF08A' }}
              >
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-amber-900">
                  <span>Note Comment</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => updateComment(notebookId, page.id, cmt.id, { collapsed: true })}
                      className="rounded px-1.5 py-0.5 hover:bg-black/10"
                    >
                      Minimize
                    </button>
                    <button
                      onClick={() => deleteComment(notebookId, page.id, cmt.id)}
                      className="rounded p-0.5 text-red-700 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  value={cmt.text}
                  onChange={(e) => updateComment(notebookId, page.id, cmt.id, { text: e.target.value })}
                  placeholder="Write margin note..."
                  rows={3}
                  className="w-full resize-none bg-transparent text-xs outline-none"
                />
              </div>
            )}
          </div>
        ))}

        {/* Zoom Box Target Frame Indicator */}
        {zoomBoxRect && onChangeZoomBoxRect && (
          <div
            style={{
              left: zoomBoxRect.x,
              top: zoomBoxRect.y,
              width: zoomBoxRect.width,
              height: zoomBoxRect.height,
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="pointer-events-none absolute border-2 border-blue-500/70 bg-blue-500/5"
          />
        )}

        {/* Lasso Selection Transform Box */}
        {selectionBounds && (
          <div
            style={{
              left: selectionBounds.x,
              top: selectionBounds.y,
              width: selectionBounds.width,
              height: selectionBounds.height,
            }}
            onPointerDown={(e) => startSelectionDrag('move', e)}
            onPointerMove={moveSelectionDrag}
            onPointerUp={endSelectionDrag}
            onPointerCancel={endSelectionDrag}
            className="pointer-events-auto absolute cursor-move border-2 border-dashed border-blue-600 bg-blue-500/5"
          >
            {/* Rotate Handle */}
            <div
              onPointerDown={(e) => startSelectionDrag('rotate', e)}
              onPointerMove={moveSelectionDrag}
              onPointerUp={endSelectionDrag}
              className="absolute -top-8 left-1/2 flex h-6 w-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full bg-blue-600 text-white shadow"
              title="Rotate"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </div>

            {/* Bottom-Right Resize Handle */}
            <div
              onPointerDown={(e) => startSelectionDrag('resize', e)}
              onPointerMove={moveSelectionDrag}
              onPointerUp={endSelectionDrag}
              className="absolute -right-2.5 -bottom-2.5 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-white bg-blue-600 shadow"
              title="Resize"
            />

            {/* Floating Selection Action Bar */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="frosted-bar absolute -top-12 right-0 z-30 flex items-center gap-1 rounded-xl bg-[var(--bg-surface-solid)] px-2 py-1 text-xs shadow-lg"
            >
              <button
                onClick={() => copySelectedElements(notebookId)}
                className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
                title="Copy"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => {
                  const clones = selectedElements.map((el) => {
                    const c = structuredClone(el);
                    c.id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
                    return transformElements([c], 22, 22)[0];
                  });
                  updateElements(notebookId, page.id, (els) => [...els, ...clones]);
                  setSelection(page.id, clones.map((c) => c.id));
                }}
                className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
                title="Duplicate"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
              </button>
              <input
                type="color"
                title="Recolor selected strokes/shapes"
                onChange={(e) => {
                  const color = e.target.value;
                  updateElements(notebookId, page.id, (els) =>
                    els.map((el) => {
                      if (!selectedElementIds.includes(el.id)) return el;
                      if (el.type === 'stroke') return { ...el, color };
                      if (el.type === 'shape') return { ...el, strokeColor: color };
                      if (el.type === 'text') return { ...el, color };
                      return el;
                    }),
                  );
                }}
                className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              />
              {selectedElements.length === 1 && selectedElements[0].type === 'image' && selectedElements[0].stickerSvg && (
                <button
                  onClick={() => {
                    const img = selectedElements[0] as ImageElement;
                    if (img.stickerSvg) {
                      addCustomSticker('Saved Sticker', `data:image/svg+xml;utf8,${encodeURIComponent(img.stickerSvg)}`);
                    }
                  }}
                  className="rounded-lg p-1.5 hover:bg-[var(--bg-muted)]"
                  title="Save as sticker"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                onClick={() => {
                  updateElements(notebookId, page.id, (els) =>
                    els.filter((el) => !selectedElementIds.includes(el.id)),
                  );
                  setSelection(null, []);
                }}
                className="rounded-lg p-1.5 text-red-500 hover:bg-red-500/10"
                title="Delete selected"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Paste shortcut when clipboard has items */}
      {clipboardElements.length > 0 && activeTool === 'lasso' && selectedElementIds.length === 0 && (
        <button
          onClick={() => pasteClipboardElements(notebookId, page.id)}
          className="frosted-bar absolute top-3 right-3 z-20 rounded-xl bg-[var(--bg-surface-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] shadow"
        >
          Paste ({clipboardElements.length})
        </button>
      )}

      {/* Shape Snap Feedback Toast */}
      {snapToast && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-30 -translate-x-1/2 rounded-full bg-slate-900/85 px-3 py-1 text-xs font-medium text-white shadow">
          {snapToast}
        </div>
      )}

      {/* Page Footer Pill */}
      <div className="pointer-events-none absolute right-3 bottom-2 rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
        {pageIndex + 1}
      </div>
    </div>
  );
}
