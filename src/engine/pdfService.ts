import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Page, PdfLink, PdfOutlineItem } from '../types/models';
import { getBlobDB } from '../storage/db';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const docCache = new Map<string, pdfjsLib.PDFDocumentProxy>();

async function getPdfDocument(pdfBlobId: string): Promise<pdfjsLib.PDFDocumentProxy> {
  const cached = docCache.get(pdfBlobId);
  if (cached) return cached;

  const blob = await getBlobDB(pdfBlobId);
  if (!blob) throw new Error(`Missing PDF blob ${pdfBlobId}`);

  const data = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const doc = await loadingTask.promise;
  docCache.set(pdfBlobId, doc);
  return doc;
}

export function clearPdfCache(pdfBlobId?: string): void {
  if (pdfBlobId) {
    const doc = docCache.get(pdfBlobId);
    doc?.destroy();
    docCache.delete(pdfBlobId);
  } else {
    for (const doc of docCache.values()) {
      doc.destroy();
    }
    docCache.clear();
  }
}

async function resolveDestPageIndex(
  doc: pdfjsLib.PDFDocumentProxy,
  dest: unknown,
): Promise<number | undefined> {
  try {
    let destArray = dest;
    if (typeof dest === 'string') {
      destArray = await doc.getDestination(dest);
    }
    if (Array.isArray(destArray) && destArray.length > 0) {
      const ref = destArray[0];
      if (typeof ref === 'number') return ref;
      if (ref && typeof ref === 'object') {
        const idx = await doc.getPageIndex(ref as Parameters<pdfjsLib.PDFDocumentProxy['getPageIndex']>[0]);
        return idx;
      }
    }
  } catch {
    // Ignore malformed link dest
  }
  return undefined;
}

async function parseOutlineItems(
  doc: pdfjsLib.PDFDocumentProxy,
  items: Awaited<ReturnType<pdfjsLib.PDFDocumentProxy['getOutline']>>,
): Promise<PdfOutlineItem[]> {
  if (!items || items.length === 0) return [];
  const result: PdfOutlineItem[] = [];
  for (const item of items) {
    const pageIndex = (await resolveDestPageIndex(doc, item.dest)) ?? 0;
    const children = item.items ? await parseOutlineItems(doc, item.items) : [];
    result.push({
      title: item.title || 'Section',
      pageIndex,
      children,
    });
  }
  return result;
}

export async function parseImportedPdf(file: File): Promise<{
  title: string;
  pages: Page[];
  outline: PdfOutlineItem[];
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pages: Page[] = [];

  try {
    const rawOutline = await doc.getOutline();
    const outline = await parseOutlineItems(doc, rawOutline);

    for (let i = 1; i <= doc.numPages; i++) {
      const pdfPage = await doc.getPage(i);
      const viewport = pdfPage.getViewport({ scale: 1 });

      // Normalize width near 834px for crisp consistent iPad workspace scale
      const targetScale = viewport.width > 0 ? Math.min(2, Math.max(0.8, 834 / viewport.width)) : 1;
      const scaledViewport = pdfPage.getViewport({ scale: targetScale });

      const annotations = await pdfPage.getAnnotations();
      const pdfLinks: PdfLink[] = [];

      for (let aIdx = 0; aIdx < annotations.length; aIdx++) {
        const ann = annotations[aIdx] as {
          subtype?: string;
          rect?: number[];
          url?: string;
          dest?: unknown;
        };
        if (ann.subtype !== 'Link' || !ann.rect) continue;
        const rect = scaledViewport.convertToViewportRectangle(ann.rect);
        const minX = Math.min(rect[0], rect[2]);
        const minY = Math.min(rect[1], rect[3]);
        const maxX = Math.max(rect[0], rect[2]);
        const maxY = Math.max(rect[1], rect[3]);

        let targetPageIndex: number | undefined;
        if (ann.dest) {
          targetPageIndex = await resolveDestPageIndex(doc, ann.dest);
        }

        if (ann.url || targetPageIndex !== undefined) {
          pdfLinks.push({
            id: `link_${i}_${aIdx}`,
            x: minX,
            y: minY,
            width: Math.max(12, maxX - minX),
            height: Math.max(12, maxY - minY),
            url: ann.url,
            targetPageIndex,
          });
        }
      }

      let pdfText = '';
      try {
        const textContent = await pdfPage.getTextContent();
        pdfText = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
      } catch {
        // Ignore text extraction failure on scanned PDFs
      }

      pages.push({
        id: `pdf_p_${Date.now()}_${i}`,
        template: 'blank',
        paperColor: 'white',
        spacing: 28,
        width: Math.round(scaledViewport.width),
        height: Math.round(scaledViewport.height),
        rotation: 0,
        pdfPageIndex: i - 1,
        pdfLinks,
        pdfText,
        elements: [],
        comments: [],
      });
    }

    const title = file.name.replace(/\.pdf$/i, '') || 'Imported PDF';
    return { title, pages, outline };
  } finally {
    await doc.destroy();
  }
}

export async function renderPdfPageToCanvas(
  pdfBlobId: string,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  dpr = 2,
): Promise<void> {
  const doc = await getPdfDocument(pdfBlobId);
  const page = await doc.getPage(pageIndex + 1);
  const baseViewport = page.getViewport({ scale: 1 });
  const scaleX = (targetWidth * dpr) / Math.max(1, baseViewport.width);
  const scaleY = (targetHeight * dpr) / Math.max(1, baseViewport.height);
  const scale = Math.min(scaleX, scaleY);
  const viewport = page.getViewport({ scale });

  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    canvas,
    viewport,
  }).promise;
}
