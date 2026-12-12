import type { Bounds, PageElement, ShapeElement, StrokeElement, StrokePoint } from '../types/models';
import { computeStrokeBounds } from './ink';

export function getElementBounds(el: PageElement): Bounds {
  if (el.type === 'stroke') {
    return el.bounds ?? computeStrokeBounds(el.points, el.size / 2 + 4);
  }
  if (el.type === 'shape' && (el.shapeKind === 'line' || el.shapeKind === 'arrow')) {
    const x1 = el.x;
    const y1 = el.y;
    const x2 = el.x + el.width;
    const y2 = el.y + el.height;
    const minX = Math.min(x1, x2) - 6;
    const minY = Math.min(y1, y2) - 6;
    return {
      x: minX,
      y: minY,
      width: Math.abs(x2 - x1) + 12,
      height: Math.abs(y2 - y1) + 12,
    };
  }
  const left = Math.min(el.x, el.x + el.width);
  const top = Math.min(el.y, el.y + el.height);
  return {
    x: left,
    y: top,
    width: Math.abs(el.width),
    height: Math.abs(el.height),
  };
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

export function pointInPolygon(pt: { x: number; y: number }, polygon: { x: number; y: number }[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTestElement(el: PageElement, x: number, y: number, radius = 10): boolean {
  const b = getElementBounds(el);
  if (
    x < b.x - radius ||
    x > b.x + b.width + radius ||
    y < b.y - radius ||
    y > b.y + b.height + radius
  ) {
    return false;
  }

  if (el.type === 'stroke') {
    const pts = el.points;
    if (pts.length === 0) return false;
    const hitR = radius + el.size / 2;
    if (pts.length === 1) {
      return Math.hypot(x - pts[0].x, y - pts[0].y) <= hitR;
    }
    if (el.straightLine) {
      const last = pts[pts.length - 1];
      return distToSegment(x, y, pts[0].x, pts[0].y, last.x, last.y) <= hitR;
    }
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= hitR) {
        return true;
      }
    }
    return false;
  }

  if (el.type === 'shape' && (el.shapeKind === 'line' || el.shapeKind === 'arrow')) {
    return distToSegment(x, y, el.x, el.y, el.x + el.width, el.y + el.height) <= radius + el.strokeWidth / 2;
  }

  return true;
}

export function elementInLasso(
  el: PageElement,
  lassoMode: 'freehand' | 'rect',
  polygon: { x: number; y: number }[],
  rect?: Bounds,
): boolean {
  const b = getElementBounds(el);
  if (lassoMode === 'rect' && rect) {
    return boundsIntersect(b, rect);
  }
  if (polygon.length < 3) return false;

  if (el.type === 'stroke') {
    const step = Math.max(1, Math.floor(el.points.length / 24));
    for (let i = 0; i < el.points.length; i += step) {
      if (pointInPolygon(el.points[i], polygon)) return true;
    }
    return false;
  }

  const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  if (pointInPolygon(center, polygon)) return true;
  const corners = [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
    { x: b.x, y: b.y + b.height },
  ];
  return corners.some((c) => pointInPolygon(c, polygon));
}

export function splitStrokeByEraser(
  stroke: StrokeElement,
  cx: number,
  cy: number,
  radius: number,
): StrokeElement[] {
  const effRadius = radius + stroke.size * 0.35;

  // Expand straight line into dense points before partial erasing
  let pts: StrokePoint[] = stroke.points;
  if (stroke.straightLine && pts.length >= 2) {
    const start = pts[0];
    const end = pts[pts.length - 1];
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    const steps = Math.max(8, Math.ceil(dist / 6));
    pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({
        x: start.x + (end.x - start.x) * t,
        y: start.y + (end.y - start.y) * t,
        pressure: start.pressure,
      });
    }
  }

  const segments: StrokePoint[][] = [];
  let current: StrokePoint[] = [];

  for (const pt of pts) {
    const inside = Math.hypot(pt.x - cx, pt.y - cy) <= effRadius;
    if (inside) {
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }

  if (segments.length === 1 && segments[0].length === pts.length && !stroke.straightLine) {
    return [stroke];
  }

  return segments.map((seg, idx) => ({
    ...stroke,
    id: idx === 0 && segments.length === 1 ? stroke.id : `${stroke.id}_s${idx}_${Math.random().toString(36).slice(2, 6)}`,
    straightLine: false,
    points: seg,
    bounds: computeStrokeBounds(seg, stroke.size / 2 + 6),
  }));
}

export function getCombinedBounds(elements: PageElement[]): Bounds | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const b = getElementBounds(el);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(10, maxX - minX),
    height: Math.max(10, maxY - minY),
  };
}

export function transformElements(
  elements: PageElement[],
  dx: number,
  dy: number,
  scaleX = 1,
  scaleY = 1,
  rotationDelta = 0,
  pivot?: { x: number; y: number },
): PageElement[] {
  const cos = Math.cos(rotationDelta);
  const sin = Math.sin(rotationDelta);
  const px = pivot?.x ?? 0;
  const py = pivot?.y ?? 0;

  const transformPoint = (x: number, y: number) => {
    const sx = px + (x - px) * scaleX;
    const sy = py + (y - py) * scaleY;
    if (rotationDelta === 0) {
      return { x: sx + dx, y: sy + dy };
    }
    const rx = sx - px;
    const ry = sy - py;
    return {
      x: px + rx * cos - ry * sin + dx,
      y: py + rx * sin + ry * cos + dy,
    };
  };

  return elements.map((el) => {
    if (el.type === 'stroke') {
      const nextPoints = el.points.map((pt) => {
        const tp = transformPoint(pt.x, pt.y);
        return { ...pt, x: tp.x, y: tp.y };
      });
      const avgScale = (Math.abs(scaleX) + Math.abs(scaleY)) / 2;
      const nextSize = Math.max(1, el.size * avgScale);
      return {
        ...el,
        size: nextSize,
        points: nextPoints,
        bounds: computeStrokeBounds(nextPoints, nextSize / 2 + 6),
      };
    }

    if (el.type === 'shape' && (el.shapeKind === 'line' || el.shapeKind === 'arrow')) {
      const p1 = transformPoint(el.x, el.y);
      const p2 = transformPoint(el.x + el.width, el.y + el.height);
      const nextShape: ShapeElement = {
        ...el,
        x: p1.x,
        y: p1.y,
        width: p2.x - p1.x,
        height: p2.y - p1.y,
      };
      return nextShape;
    }

    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const nextCenter = transformPoint(cx, cy);
    const nextW = el.width * scaleX;
    const nextH = el.height * scaleY;

    if (el.type === 'text') {
      return {
        ...el,
        x: nextCenter.x - nextW / 2,
        y: nextCenter.y - nextH / 2,
        width: nextW,
        height: nextH,
        fontSize: Math.max(8, el.fontSize * ((Math.abs(scaleX) + Math.abs(scaleY)) / 2)),
        rotation: el.rotation + rotationDelta,
      };
    }

    return {
      ...el,
      x: nextCenter.x - nextW / 2,
      y: nextCenter.y - nextH / 2,
      width: nextW,
      height: nextH,
      rotation: el.rotation + rotationDelta,
    };
  });
}
