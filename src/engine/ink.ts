import getStroke from 'perfect-freehand';
import type { Bounds, PaperColor, PenToolType, StrokeElement, StrokePoint } from '../types/models';

export function computeStrokeBounds(points: StrokePoint[], padding = 8): Bounds {
  if (points.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

export function getStrokeOptions(tool: PenToolType, size: number) {
  switch (tool) {
    case 'ballpoint':
      return {
        size,
        thinning: 0.14,
        smoothing: 0.55,
        streamline: 0.5,
        simulatePressure: false,
        last: true,
      };
    case 'fountain':
      return {
        size: size * 1.15,
        thinning: 0.68,
        smoothing: 0.62,
        streamline: 0.55,
        simulatePressure: false,
        start: { taper: 12 },
        end: { taper: 14 },
        last: true,
      };
    case 'brush':
      return {
        size: size * 1.45,
        thinning: 0.82,
        smoothing: 0.68,
        streamline: 0.62,
        simulatePressure: false,
        start: { taper: 16 },
        end: { taper: 18 },
        last: true,
      };
    case 'pencil':
      return {
        size: size * 0.95,
        thinning: 0.3,
        smoothing: 0.42,
        streamline: 0.38,
        simulatePressure: false,
        last: true,
      };
    case 'highlighter':
      return {
        size,
        thinning: 0,
        smoothing: 0.45,
        streamline: 0.6,
        simulatePressure: false,
        last: true,
      };
  }
}

export function getStrokeOutlinePolygon(stroke: Pick<StrokeElement, 'tool' | 'size' | 'points' | 'straightLine'>): number[][] {
  if (stroke.points.length === 0) return [];
  if (stroke.straightLine && stroke.points.length >= 2) {
    const start = stroke.points[0];
    const end = stroke.points[stroke.points.length - 1];
    const interp: [number, number, number][] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      interp.push([
        start.x + (end.x - start.x) * t,
        start.y + (end.y - start.y) * t,
        0.5,
      ]);
    }
    return getStroke(interp, getStrokeOptions(stroke.tool, stroke.size));
  }

  const input: [number, number, number][] = stroke.points.map((p) => {
    let pressure = p.pressure > 0 ? p.pressure : 0.5;
    if (stroke.tool === 'pencil' && (p.tiltX || p.tiltY)) {
      const tiltMag = Math.min(1, (Math.abs(p.tiltX ?? 0) + Math.abs(p.tiltY ?? 0)) / 90);
      pressure = Math.min(1, pressure + tiltMag * 0.35);
    }
    return [p.x, p.y, pressure];
  });

  return getStroke(input, getStrokeOptions(stroke.tool, stroke.size));
}

export function polygonToPath2D(points: number[][]): Path2D {
  const path = new Path2D();
  if (points.length === 0) return path;
  if (points.length < 3) {
    path.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      path.lineTo(points[i][0], points[i][1]);
    }
    path.closePath();
    return path;
  }

  const avg = (a: number, b: number) => (a + b) / 2;
  let a = points[0];
  let b = points[1];
  path.moveTo(a[0], a[1]);
  for (let i = 1; i < points.length; i++) {
    b = points[i];
    const midX = avg(a[0], b[0]);
    const midY = avg(a[1], b[1]);
    path.quadraticCurveTo(a[0], a[1], midX, midY);
    a = b;
  }
  path.closePath();
  return path;
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeElement,
  paperColor: PaperColor,
): void {
  if (stroke.points.length === 0) return;

  ctx.save();
  if (stroke.tool === 'highlighter') {
    const isDarkPaper = paperColor === 'dark' || paperColor === 'midnight';
    ctx.globalCompositeOperation = isDarkPaper ? 'screen' : 'multiply';
    ctx.globalAlpha = stroke.opacity ?? 0.38;

    if (stroke.straightLine && stroke.points.length >= 2) {
      const p0 = stroke.points[0];
      const p1 = stroke.points[stroke.points.length - 1];
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      const prev = stroke.points[i - 1];
      const curr = stroke.points[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) / 2, (prev.y + curr.y) / 2);
    }
    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const outline = getStrokeOutlinePolygon(stroke);
  if (outline.length === 0) {
    ctx.restore();
    return;
  }

  const path = polygonToPath2D(outline);
  ctx.fillStyle = stroke.color;
  ctx.globalAlpha = stroke.tool === 'pencil' ? (stroke.opacity ?? 1) * 0.78 : (stroke.opacity ?? 1);
  ctx.fill(path);

  if (stroke.tool === 'pencil') {
    // Subtle graphite stipple overlay for pencil feel
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = 0.6;
    ctx.stroke(path);
  }
  ctx.restore();
}
