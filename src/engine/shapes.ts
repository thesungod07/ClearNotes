import type { ShapeElement, ShapeKind, StrokePoint } from '../types/models';

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function pointToSegmentDist(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function douglasPeucker(points: { x: number; y: number }[], epsilon: number): { x: number; y: number }[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = pointToSegmentDist(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, index + 1), epsilon);
    const right = douglasPeucker(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

export interface RecognizedShapeResult {
  shapeKind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export function recognizeShape(points: StrokePoint[]): RecognizedShapeResult | null {
  if (points.length < 4) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let totalLen = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) totalLen += dist(points[i - 1], p);
  }

  const bboxW = maxX - minX;
  const bboxH = maxY - minY;
  const diag = Math.hypot(bboxW, bboxH);
  if (diag < 18 || totalLen < 20) return null;

  const first = points[0];
  const last = points[points.length - 1];
  const directDist = dist(first, last);

  // 1. Check Straight Line (open stroke with high linearity)
  if (directDist > 0.78 * totalLen && directDist > 20) {
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    // Snap near-horizontal or near-vertical lines cleanly (within 6 degrees)
    let endX = last.x;
    let endY = last.y;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (Math.abs(angleDeg) < 6 || Math.abs(Math.abs(angleDeg) - 180) < 6) {
      endY = first.y;
    } else if (Math.abs(Math.abs(angleDeg) - 90) < 6) {
      endX = first.x;
    }

    return {
      shapeKind: 'line',
      x: first.x,
      y: first.y,
      width: endX - first.x,
      height: endY - first.y,
      rotation: 0,
    };
  }

  // 2. Check Closed Shape (start and end within 32% of diagonal)
  if (directDist <= Math.max(36, diag * 0.34)) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = Math.max(8, bboxW / 2);
    const ry = Math.max(8, bboxH / 2);

    // Measure fit against ellipse vs bounding box
    let ellipseErrSum = 0;
    for (const p of points) {
      const norm = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
      ellipseErrSum += Math.abs(norm - 1);
    }
    const meanEllipseErr = ellipseErrSum / points.length;

    // Simplify polygon to check triangle / rectangle corners
    const simplified = douglasPeucker(points, Math.max(10, diag * 0.085));
    const vertexCount =
      simplified.length > 1 && dist(simplified[0], simplified[simplified.length - 1]) < Math.max(24, diag * 0.22)
        ? simplified.length - 1
        : simplified.length;

    if (vertexCount === 3 && meanEllipseErr > 0.14) {
      return {
        shapeKind: 'triangle',
        x: minX,
        y: minY,
        width: Math.max(16, bboxW),
        height: Math.max(16, bboxH),
        rotation: 0,
      };
    }

    if (meanEllipseErr < 0.17 && vertexCount !== 4) {
      // Snap near-circle to exact circle
      const ratio = bboxW / Math.max(1, bboxH);
      let w = bboxW;
      let h = bboxH;
      let x = minX;
      let y = minY;
      if (ratio > 0.84 && ratio < 1.19) {
        const d = (bboxW + bboxH) / 2;
        x = cx - d / 2;
        y = cy - d / 2;
        w = d;
        h = d;
      }
      return {
        shapeKind: 'ellipse',
        x,
        y,
        width: Math.max(16, w),
        height: Math.max(16, h),
        rotation: 0,
      };
    }

    if (vertexCount >= 4 && vertexCount <= 5) {
      // Check if corners are closer to bounding rect or diamond
      let rectEdgeErr = 0;
      for (const p of points) {
        const dx = Math.min(Math.abs(p.x - minX), Math.abs(p.x - maxX));
        const dy = Math.min(Math.abs(p.y - minY), Math.abs(p.y - maxY));
        rectEdgeErr += Math.min(dx, dy);
      }
      const avgRectErr = rectEdgeErr / points.length / Math.max(1, diag);
      if (avgRectErr < 0.09) {
        return {
          shapeKind: 'rect',
          x: minX,
          y: minY,
          width: Math.max(16, bboxW),
          height: Math.max(16, bboxH),
          rotation: 0,
        };
      }
      return {
        shapeKind: 'diamond',
        x: minX,
        y: minY,
        width: Math.max(16, bboxW),
        height: Math.max(16, bboxH),
        rotation: 0,
      };
    }

    if (meanEllipseErr < 0.25) {
      return {
        shapeKind: 'ellipse',
        x: minX,
        y: minY,
        width: Math.max(16, bboxW),
        height: Math.max(16, bboxH),
        rotation: 0,
      };
    }
  }

  return null;
}

export function renderShape(ctx: CanvasRenderingContext2D, shape: ShapeElement): void {
  ctx.save();
  ctx.globalAlpha = shape.opacity ?? 1;
  ctx.strokeStyle = shape.strokeColor;
  ctx.lineWidth = shape.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (shape.dashed) {
    ctx.setLineDash([Math.max(6, shape.strokeWidth * 2.5), Math.max(5, shape.strokeWidth * 2)]);
  }

  if (shape.shapeKind === 'line' || shape.shapeKind === 'arrow') {
    const x1 = shape.x;
    const y1 = shape.y;
    const x2 = shape.x + shape.width;
    const y2 = shape.y + shape.height;

    if (shape.rotation) {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      ctx.translate(cx, cy);
      ctx.rotate(shape.rotation);
      ctx.translate(-cx, -cy);
    }

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (shape.shapeKind === 'arrow') {
      ctx.setLineDash([]);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(12, shape.strokeWidth * 4.2);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  const left = Math.min(shape.x, shape.x + shape.width);
  const top = Math.min(shape.y, shape.y + shape.height);
  const w = Math.abs(shape.width);
  const h = Math.abs(shape.height);
  const cx = left + w / 2;
  const cy = top + h / 2;

  if (shape.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate(shape.rotation);
    ctx.translate(-cx, -cy);
  }

  ctx.beginPath();
  switch (shape.shapeKind) {
    case 'rect':
      ctx.rect(left, top, w, h);
      break;
    case 'rounded-rect': {
      const r = Math.min(18, w * 0.2, h * 0.2);
      ctx.roundRect(left, top, w, h, r);
      break;
    }
    case 'ellipse':
      ctx.ellipse(cx, cy, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(cx, top);
      ctx.lineTo(left + w, top + h);
      ctx.lineTo(left, top + h);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(cx, top);
      ctx.lineTo(left + w, cy);
      ctx.lineTo(cx, top + h);
      ctx.lineTo(left, cy);
      ctx.closePath();
      break;
    case 'star': {
      const spikes = 5;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.44;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (i * Math.PI) / spikes - Math.PI / 2;
        const px = cx + Math.cos(angle) * r * (w / Math.max(1, Math.min(w, h)));
        const py = cy + Math.sin(angle) * r * (h / Math.max(1, Math.min(w, h)));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'axes': {
      // Coordinate axes with arrowheads
      ctx.moveTo(left, cy);
      ctx.lineTo(left + w, cy);
      ctx.moveTo(cx, top + h);
      ctx.lineTo(cx, top);
      // X arrow
      ctx.moveTo(left + w - 10, cy - 6);
      ctx.lineTo(left + w, cy);
      ctx.lineTo(left + w - 10, cy + 6);
      // Y arrow
      ctx.moveTo(cx - 6, top + 10);
      ctx.lineTo(cx, top);
      ctx.lineTo(cx + 6, top + 10);
      break;
    }
  }

  if (shape.fillColor && shape.fillColor !== 'transparent' && shape.shapeKind !== 'axes') {
    ctx.fillStyle = shape.fillColor;
    ctx.fill();
  }
  ctx.stroke();
  ctx.restore();
}
