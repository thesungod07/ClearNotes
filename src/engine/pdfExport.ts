import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Notebook, Page, PageElement } from '../types/models';
import { getStrokeOutlinePolygon, renderStroke } from './ink';
import { renderShape } from './shapes';
import { PAPER_COLOR_PALETTE, renderPaperTemplate, renderTapeToCanvas, renderWashiToCanvas } from './templates';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return { r, g, b };
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 0.1, g: 0.1, b: 0.12 };
}

function drawPageTemplatePdf(pdfPage: ReturnType<PDFDocument['addPage']>, page: Page) {
  const palette = PAPER_COLOR_PALETTE[page.paperColor] ?? PAPER_COLOR_PALETTE.white;
  const bg = hexToRgb(palette.bg);
  const lineRgb = hexToRgb(palette.line);
  const marginRgb = hexToRgb(palette.margin);

  const w = page.width;
  const h = page.height;

  pdfPage.drawRectangle({
    x: 0,
    y: 0,
    width: w,
    height: h,
    color: rgb(bg.r, bg.g, bg.b),
  });

  const s = Math.max(14, page.spacing);
  if (page.template === 'lined' || page.template === 'wide-ruled') {
    const step = page.template === 'wide-ruled' ? s * 1.35 : s;
    for (let y = 86; y < h - 36; y += step) {
      pdfPage.drawLine({
        start: { x: 28, y: h - y },
        end: { x: w - 28, y: h - y },
        thickness: 0.75,
        color: rgb(lineRgb.r, lineRgb.g, lineRgb.b),
      });
    }
    pdfPage.drawLine({
      start: { x: 88, y: 0 },
      end: { x: 88, y: h },
      thickness: 1,
      color: rgb(marginRgb.r, marginRgb.g, marginRgb.b),
    });
  } else if (page.template === 'grid') {
    for (let x = s; x < w; x += s) {
      pdfPage.drawLine({
        start: { x, y: 0 },
        end: { x, y: h },
        thickness: 0.6,
        color: rgb(lineRgb.r, lineRgb.g, lineRgb.b),
      });
    }
    for (let y = s; y < h; y += s) {
      pdfPage.drawLine({
        start: { x: 0, y: h - y },
        end: { x: w, y: h - y },
        thickness: 0.6,
        color: rgb(lineRgb.r, lineRgb.g, lineRgb.b),
      });
    }
  } else if (page.template === 'dotted') {
    const acc = hexToRgb(palette.accent);
    for (let y = s; y < h - 10; y += s) {
      for (let x = s; x < w - 10; x += s) {
        pdfPage.drawCircle({
          x,
          y: h - y,
          size: 1.1,
          color: rgb(acc.r, acc.g, acc.b),
          opacity: 0.55,
        });
      }
    }
  }
}

export async function exportNotebookToPdf(
  notebook: Notebook,
  getBlob?: (id: string) => Promise<Blob | undefined>,
): Promise<Uint8Array> {
  let sourcePdf: PDFDocument | null = null;
  if (notebook.pdfBlobId && getBlob) {
    const pdfBlob = await getBlob(notebook.pdfBlobId);
    if (pdfBlob) {
      sourcePdf = await PDFDocument.load(await pdfBlob.arrayBuffer());
    }
  }

  const outPdf = await PDFDocument.create();
  const fontRegular = await outPdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await outPdf.embedFont(StandardFonts.HelveticaBold);

  for (const page of notebook.pages) {
    let pdfPage: ReturnType<PDFDocument['addPage']>;
    let scaleX = 1;
    let scaleY = 1;

    if (sourcePdf && page.pdfPageIndex !== undefined && page.pdfPageIndex < sourcePdf.getPageCount()) {
      const [copied] = await outPdf.copyPages(sourcePdf, [page.pdfPageIndex]);
      pdfPage = outPdf.addPage(copied);
      const size = pdfPage.getSize();
      scaleX = size.width / Math.max(1, page.width);
      scaleY = size.height / Math.max(1, page.height);
    } else {
      pdfPage = outPdf.addPage([page.width, page.height]);
      drawPageTemplatePdf(pdfPage, page);
    }

    const pdfH = pdfPage.getSize().height;
    const toX = (x: number) => x * scaleX;
    const toY = (y: number) => pdfH - y * scaleY;

    // Layer order: images -> highlighters -> strokes/shapes -> text -> tape
    const sorted: PageElement[] = [
      ...page.elements.filter((e) => e.type === 'image'),
      ...page.elements.filter((e) => e.type === 'stroke' && e.tool === 'highlighter'),
      ...page.elements.filter((e) => (e.type === 'stroke' && e.tool !== 'highlighter') || e.type === 'shape'),
      ...page.elements.filter((e) => e.type === 'text'),
      ...page.elements.filter((e) => e.type === 'tape'),
    ];

    for (const el of sorted) {
      if (el.type === 'stroke') {
        const c = hexToRgb(el.color);
        if (el.tool === 'highlighter') {
          for (let i = 1; i < el.points.length; i++) {
            pdfPage.drawLine({
              start: { x: toX(el.points[i - 1].x), y: toY(el.points[i - 1].y) },
              end: { x: toX(el.points[i].x), y: toY(el.points[i].y) },
              thickness: el.size * scaleX,
              color: rgb(c.r, c.g, c.b),
              opacity: el.opacity ?? 0.35,
            });
          }
          continue;
        }

        const poly = getStrokeOutlinePolygon(el);
        if (poly.length >= 3) {
          const svgPath =
            poly.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p[0]).toFixed(2)} ${(p[1] * scaleY).toFixed(2)}`).join(' ') +
            ' Z';
          // Note: pdf-lib drawSvgPath flips Y internally relative to top-left if positioned at (0, pdfH)
          pdfPage.drawSvgPath(svgPath, {
            x: 0,
            y: pdfH,
            color: rgb(c.r, c.g, c.b),
            opacity: el.tool === 'pencil' ? (el.opacity ?? 1) * 0.78 : (el.opacity ?? 1),
          });
        }
      } else if (el.type === 'shape') {
        const sc = hexToRgb(el.strokeColor);
        const fc = el.fillColor && el.fillColor !== 'transparent' ? hexToRgb(el.fillColor) : null;
        if (el.shapeKind === 'line' || el.shapeKind === 'arrow') {
          pdfPage.drawLine({
            start: { x: toX(el.x), y: toY(el.y) },
            end: { x: toX(el.x + el.width), y: toY(el.y + el.height) },
            thickness: el.strokeWidth * scaleX,
            color: rgb(sc.r, sc.g, sc.b),
          });
        } else if (el.shapeKind === 'ellipse') {
          pdfPage.drawEllipse({
            x: toX(el.x + el.width / 2),
            y: toY(el.y + el.height / 2),
            xScale: Math.abs(el.width * scaleX) / 2,
            yScale: Math.abs(el.height * scaleY) / 2,
            borderColor: rgb(sc.r, sc.g, sc.b),
            borderWidth: el.strokeWidth * scaleX,
            color: fc ? rgb(fc.r, fc.g, fc.b) : undefined,
          });
        } else {
          pdfPage.drawRectangle({
            x: toX(el.x),
            y: toY(el.y + el.height),
            width: el.width * scaleX,
            height: el.height * scaleY,
            borderColor: rgb(sc.r, sc.g, sc.b),
            borderWidth: el.strokeWidth * scaleX,
            color: fc ? rgb(fc.r, fc.g, fc.b) : undefined,
          });
        }
      } else if (el.type === 'text') {
        const tc = hexToRgb(el.color);
        const fSize = el.fontSize * scaleY;
        const lines = el.text.split('\n');
        lines.forEach((line, idx) => {
          pdfPage.drawText(line, {
            x: toX(el.x),
            y: toY(el.y + fSize * 1.1 + idx * fSize * 1.35),
            size: fSize,
            font: el.bold ? fontBold : fontRegular,
            color: rgb(tc.r, tc.g, tc.b),
          });
        });
      } else if (el.type === 'tape' && !el.revealed) {
        const c = hexToRgb(el.color);
        pdfPage.drawRectangle({
          x: toX(el.x),
          y: toY(el.y + el.height),
          width: el.width * scaleX,
          height: el.height * scaleY,
          color: rgb(c.r, c.g, c.b),
        });
      } else if (el.type === 'image' && el.blobId && getBlob) {
        const imgBlob = await getBlob(el.blobId);
        if (imgBlob) {
          try {
            const bytes = new Uint8Array(await imgBlob.arrayBuffer());
            const embedded =
              imgBlob.type.includes('png')
                ? await outPdf.embedPng(bytes)
                : await outPdf.embedJpg(bytes);
            pdfPage.drawImage(embedded, {
              x: toX(el.x),
              y: toY(el.y + el.height),
              width: el.width * scaleX,
              height: el.height * scaleY,
              opacity: el.opacity ?? 1,
            });
          } catch {
            // Skip unsupported image format in PDF embed
          }
        }
      }
    }
  }

  return await outPdf.save();
}

export async function exportPageToPng(
  page: Page,
  notebook: Notebook,
  getBlob: (id: string) => Promise<Blob | undefined>,
): Promise<Blob> {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = page.width * scale;
  canvas.height = page.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  if (notebook.pdfBlobId && page.pdfPageIndex !== undefined) {
    const { renderPdfPageToCanvas } = await import('./pdfService');
    const bgCanvas = document.createElement('canvas');
    await renderPdfPageToCanvas(notebook.pdfBlobId, page.pdfPageIndex, bgCanvas, page.width, page.height, scale);
    ctx.drawImage(bgCanvas, 0, 0);
  } else {
    ctx.save();
    ctx.scale(scale, scale);
    renderPaperTemplate(ctx, page.width, page.height, page.template, page.paperColor, page.spacing);
    ctx.restore();
  }

  ctx.save();
  ctx.scale(scale, scale);

  // Images/stickers/washi
  for (const el of page.elements) {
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
    } else if (el.stickerSvg) {
      const img = new Image();
      img.src = `data:image/svg+xml;utf8,${encodeURIComponent(el.stickerSvg)}`;
      await new Promise((res) => {
        img.onload = res;
        img.onerror = res;
      });
      ctx.drawImage(img, el.x, el.y, el.width, el.height);
    } else if (el.blobId) {
      const blob = await getBlob(el.blobId);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.src = url;
        await new Promise((res) => {
          img.onload = res;
          img.onerror = res;
        });
        ctx.drawImage(img, el.x, el.y, el.width, el.height);
        URL.revokeObjectURL(url);
      }
    }
    ctx.restore();
  }

  // Highlighters
  for (const el of page.elements) {
    if (el.type === 'stroke' && el.tool === 'highlighter') {
      renderStroke(ctx, el, page.paperColor);
    }
  }
  // Ink & shapes
  for (const el of page.elements) {
    if (el.type === 'stroke' && el.tool !== 'highlighter') {
      renderStroke(ctx, el, page.paperColor);
    } else if (el.type === 'shape') {
      renderShape(ctx, el);
    }
  }
  // Text
  for (const el of page.elements) {
    if (el.type !== 'text') continue;
    ctx.save();
    ctx.fillStyle = el.color;
    ctx.font = `${el.italic ? 'italic ' : ''}${el.bold ? 'bold ' : ''}${el.fontSize}px ${el.fontFamily}`;
    el.text.split('\n').forEach((line, idx) => {
      ctx.fillText(line, el.x, el.y + el.fontSize + idx * el.fontSize * 1.3);
    });
    ctx.restore();
  }
  // Tape
  for (const el of page.elements) {
    if (el.type === 'tape') {
      renderTapeToCanvas(ctx, el.x, el.y, el.width, el.height, el.rotation, el.pattern, el.color, el.revealed);
    }
  }

  ctx.restore();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
  });
}
