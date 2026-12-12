export type PaperTemplateType =
  | 'blank'
  | 'lined'
  | 'wide-ruled'
  | 'grid'
  | 'dotted'
  | 'cornell'
  | 'weekly'
  | 'checklist'
  | 'music';

export type PaperColor = 'white' | 'cream' | 'yellow' | 'dark' | 'midnight';

export type PaperSize = 'a4' | 'letter' | 'ipad' | 'a5';

export type PaperOrientation = 'portrait' | 'landscape';

export interface NotebookCover {
  styleId: string;
  primaryColor: string;
  accentColor: string;
  customImageBlobId?: string;
  showTitle: boolean;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  icon: string;
  createdAt: number;
  updatedAt: number;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX?: number;
  tiltY?: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PenToolType = 'ballpoint' | 'fountain' | 'brush' | 'pencil' | 'highlighter';

export interface StrokeElement {
  id: string;
  type: 'stroke';
  tool: PenToolType;
  color: string;
  size: number;
  opacity: number;
  points: StrokePoint[];
  straightLine?: boolean;
  bounds: Bounds;
}

export type ShapeKind =
  | 'line'
  | 'arrow'
  | 'rect'
  | 'rounded-rect'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'axes';

export interface ShapeElement {
  id: string;
  type: 'shape';
  shapeKind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  strokeColor: string;
  strokeWidth: number;
  fillColor?: string;
  dashed?: boolean;
  opacity: number;
}

export interface TextElement {
  id: string;
  type: 'text';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
  backgroundColor?: string;
  borderColor?: string;
}

export interface ImageElement {
  id: string;
  type: 'image';
  kind: 'image' | 'sticker' | 'washi';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  blobId?: string;
  stickerSvg?: string;
  washiPattern?: string;
  opacity: number;
}

export type TapePattern = 'pastel' | 'striped' | 'dotted' | 'kraft' | 'mint' | 'lavender';

export interface TapeElement {
  id: string;
  type: 'tape';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  pattern: TapePattern;
  color: string;
  revealed: boolean;
}

export type PageElement =
  | StrokeElement
  | ShapeElement
  | TextElement
  | ImageElement
  | TapeElement;

export interface StickyComment {
  id: string;
  x: number;
  y: number;
  color: string;
  text: string;
  collapsed: boolean;
  createdAt: number;
}

export interface PdfLink {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  targetPageIndex?: number;
  url?: string;
}

export interface PdfOutlineItem {
  title: string;
  pageIndex: number;
  children: PdfOutlineItem[];
}

export interface Page {
  id: string;
  template: PaperTemplateType;
  paperColor: PaperColor;
  spacing: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  pdfPageIndex?: number;
  pdfLinks?: PdfLink[];
  pdfText?: string;
  bookmarked?: boolean;
  bookmarkTitle?: string;
  elements: PageElement[];
  comments: StickyComment[];
}

export interface Notebook {
  id: string;
  title: string;
  folderId: string | null;
  mode: 'paged' | 'infinite';
  cover: NotebookCover;
  defaultTemplate: PaperTemplateType;
  defaultPaperColor: PaperColor;
  defaultPaperSize: PaperSize;
  defaultOrientation: PaperOrientation;
  defaultSpacing: number;
  pages: Page[];
  pdfBlobId?: string;
  pdfOutline?: PdfOutlineItem[];
  audioIds: string[];
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface AudioMarker {
  timeSec: number;
  pageId: string;
  label?: string;
}

export interface AudioRecording {
  id: string;
  notebookId: string;
  title: string;
  blobId: string;
  mimeType: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  markers: AudioMarker[];
  createdAt: number;
}

export interface FavoritePreset {
  id: string;
  tool: PenToolType;
  color: string;
  size: number;
  opacity: number;
  label?: string;
}

export interface CustomSticker {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  palmRejection: boolean;
  holdToSnapShapes: boolean;
  highlighterStraightLine: boolean;
  eraserWholeStroke: boolean;
  eraserHighlighterOnly: boolean;
  favoritesBarPosition: 'left' | 'right' | 'bottom' | 'hidden';
  showGridInInfinite: boolean;
}

export type ActiveTool =
  | 'hand'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'lasso'
  | 'shape'
  | 'tape'
  | 'text'
  | 'comment'
  | 'sticker'
  | 'laser';

export interface SearchHit {
  notebookId: string;
  notebookTitle: string;
  pageId?: string;
  pageNumber?: number;
  source: 'title' | 'folder' | 'text' | 'comment' | 'bookmark' | 'audio' | 'pdf';
  snippet: string;
}

export const PAPER_DIMENSIONS: Record<PaperSize, { width: number; height: number; label: string }> = {
  a4: { width: 794, height: 1123, label: 'A4' },
  letter: { width: 816, height: 1056, label: 'US Letter' },
  ipad: { width: 834, height: 1194, label: 'iPad Full' },
  a5: { width: 559, height: 794, label: 'A5 Compact' },
};

export function getPageDimensions(size: PaperSize, orientation: PaperOrientation): { width: number; height: number } {
  const base = PAPER_DIMENSIONS[size];
  return orientation === 'portrait'
    ? { width: base.width, height: base.height }
    : { width: base.height, height: base.width };
}
