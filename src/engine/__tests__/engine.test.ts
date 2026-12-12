import { describe, expect, it } from 'vitest';
import {
  elementInLasso,
  pointInPolygon,
  splitStrokeByEraser,
  transformElements,
} from '../geometry';
import { computeStrokeBounds } from '../ink';
import { recognizeShape } from '../shapes';
import { exportNotebookToPdf } from '../pdfExport';
import type { Notebook, StrokeElement, StrokePoint } from '../../types/models';

describe('Shape Recognition', () => {
  it('recognizes a straight horizontal line', () => {
    const pts: StrokePoint[] = Array.from({ length: 15 }, (_, i) => ({
      x: 50 + i * 15,
      y: 120 + (i % 2 === 0 ? 1 : -1),
      pressure: 0.5,
    }));
    const res = recognizeShape(pts);
    expect(res).not.toBeNull();
    expect(res?.shapeKind).toBe('line');
    expect(res?.height).toBe(0);
  });

  it('recognizes a circle / ellipse', () => {
    const pts: StrokePoint[] = Array.from({ length: 40 }, (_, i) => {
      const a = (i / 39) * Math.PI * 2;
      return {
        x: 200 + Math.cos(a) * 60,
        y: 200 + Math.sin(a) * 60,
        pressure: 0.5,
      };
    });
    const res = recognizeShape(pts);
    expect(res).not.toBeNull();
    expect(res?.shapeKind).toBe('ellipse');
  });

  it('recognizes a rectangle', () => {
    const pts: StrokePoint[] = [
      // top edge
      ...Array.from({ length: 10 }, (_, i) => ({ x: 100 + i * 12, y: 100, pressure: 0.5 })),
      // right edge
      ...Array.from({ length: 10 }, (_, i) => ({ x: 208, y: 100 + i * 10, pressure: 0.5 })),
      // bottom edge
      ...Array.from({ length: 10 }, (_, i) => ({ x: 208 - i * 12, y: 190, pressure: 0.5 })),
      // left edge
      ...Array.from({ length: 10 }, (_, i) => ({ x: 100, y: 190 - i * 10, pressure: 0.5 })),
    ];
    const res = recognizeShape(pts);
    expect(res).not.toBeNull();
    expect(res?.shapeKind).toBe('rect');
  });

  it('recognizes a triangle', () => {
    const pts: StrokePoint[] = [
      ...Array.from({ length: 10 }, (_, i) => ({ x: 150 + i * 8, y: 80 + i * 12, pressure: 0.5 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 222 - i * 16, y: 188, pressure: 0.5 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 78 + i * 8, y: 188 - i * 12, pressure: 0.5 })),
    ];
    const res = recognizeShape(pts);
    expect(res).not.toBeNull();
    expect(res?.shapeKind).toBe('triangle');
  });
});

describe('Geometry & Eraser Splitting', () => {
  it('checks pointInPolygon accurately', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(pointInPolygon({ x: 50, y: 50 }, square)).toBe(true);
    expect(pointInPolygon({ x: 150, y: 50 }, square)).toBe(false);
  });

  it('splits a stroke into two segments with partial eraser', () => {
    const pts: StrokePoint[] = Array.from({ length: 21 }, (_, i) => ({
      x: i * 10,
      y: 100,
      pressure: 0.5,
    }));
    const stroke: StrokeElement = {
      id: 'st-1',
      type: 'stroke',
      tool: 'ballpoint',
      color: '#000000',
      size: 4,
      opacity: 1,
      points: pts,
      bounds: computeStrokeBounds(pts),
    };

    const result = splitStrokeByEraser(stroke, 100, 100, 15);
    expect(result.length).toBe(2);
    expect(result[0].points.every((p) => p.x < 85)).toBe(true);
    expect(result[1].points.every((p) => p.x > 115)).toBe(true);
  });

  it('selects and translates elements with lasso', () => {
    const pts: StrokePoint[] = [
      { x: 40, y: 40, pressure: 0.5 },
      { x: 60, y: 60, pressure: 0.5 },
    ];
    const stroke: StrokeElement = {
      id: 'st-2',
      type: 'stroke',
      tool: 'ballpoint',
      color: '#111111',
      size: 3,
      opacity: 1,
      points: pts,
      bounds: computeStrokeBounds(pts),
    };
    const poly = [
      { x: 10, y: 10 },
      { x: 90, y: 10 },
      { x: 90, y: 90 },
      { x: 10, y: 90 },
    ];
    expect(elementInLasso(stroke, 'freehand', poly)).toBe(true);

    const moved = transformElements([stroke], 100, 50)[0] as StrokeElement;
    expect(moved.points[0].x).toBe(140);
    expect(moved.points[0].y).toBe(90);
  });
});

describe('PDF Export', () => {
  it('exports a notebook with strokes, shapes, text, and tape to valid PDF bytes', async () => {
    const nb: Notebook = {
      id: 'nb-test',
      title: 'Export Test',
      folderId: null,
      mode: 'paged',
      cover: {
        styleId: 'sage-botanical',
        primaryColor: '#4A6B5D',
        accentColor: '#A3C1AD',
        showTitle: true,
      },
      defaultTemplate: 'lined',
      defaultPaperColor: 'white',
      defaultPaperSize: 'a4',
      defaultOrientation: 'portrait',
      defaultSpacing: 28,
      audioIds: [],
      isFavorite: false,
      isTrashed: false,
      createdAt: 1,
      updatedAt: 1,
      pages: [
        {
          id: 'p1',
          template: 'lined',
          paperColor: 'white',
          spacing: 28,
          width: 794,
          height: 1123,
          rotation: 0,
          comments: [],
          elements: [
            {
              id: 's1',
              type: 'stroke',
              tool: 'ballpoint',
              color: '#1D4ED8',
              size: 3,
              opacity: 1,
              points: [
                { x: 50, y: 50, pressure: 0.5 },
                { x: 120, y: 80, pressure: 0.6 },
                { x: 200, y: 100, pressure: 0.5 },
              ],
              bounds: { x: 45, y: 45, width: 160, height: 60 },
            },
            {
              id: 'sh1',
              type: 'shape',
              shapeKind: 'rect',
              x: 100,
              y: 150,
              width: 180,
              height: 90,
              rotation: 0,
              strokeColor: '#DC2626',
              strokeWidth: 2,
              opacity: 1,
            },
            {
              id: 't1',
              type: 'text',
              x: 100,
              y: 280,
              width: 300,
              height: 40,
              rotation: 0,
              text: 'Hello ClearNotes PDF',
              fontFamily: 'sans-serif',
              fontSize: 18,
              color: '#111111',
              bold: true,
              italic: false,
              underline: false,
              align: 'left',
            },
            {
              id: 'tp1',
              type: 'tape',
              x: 100,
              y: 340,
              width: 140,
              height: 36,
              rotation: 0,
              pattern: 'striped',
              color: '#93C5FD',
              revealed: false,
            },
          ],
        },
      ],
    };

    const bytes = await exportNotebookToPdf(nb);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(500);
  });
});
