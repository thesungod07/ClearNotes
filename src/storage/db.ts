import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppSettings,
  AudioRecording,
  CustomSticker,
  FavoritePreset,
  Folder,
  Notebook,
  SearchHit,
} from '../types/models';

export interface ClearNotesDB extends DBSchema {
  folders: {
    key: string;
    value: Folder;
  };
  notebooks: {
    key: string;
    value: Notebook;
  };
  blobs: {
    key: string;
    value: { id: string; blob: Blob };
  };
  recordings: {
    key: string;
    value: AudioRecording;
  };
  stickers: {
    key: string;
    value: CustomSticker;
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
}

const DB_NAME = 'clearnotes-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<ClearNotesDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<ClearNotesDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ClearNotesDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('notebooks')) {
          db.createObjectStore('notebooks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('recordings')) {
          db.createObjectStore('recordings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('stickers')) {
          db.createObjectStore('stickers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported browsers
  }
  return false;
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number }> {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
  } catch {
    // Ignore
  }
  return { usedBytes: 0, quotaBytes: 0 };
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  palmRejection: true,
  holdToSnapShapes: true,
  highlighterStraightLine: false,
  eraserWholeStroke: false,
  eraserHighlighterOnly: false,
  favoritesBarPosition: 'left',
  showGridInInfinite: true,
};

export const DEFAULT_FAVORITES: FavoritePreset[] = [
  { id: 'fav-black-pen', tool: 'ballpoint', color: '#1A1A1C', size: 2.5, opacity: 1, label: 'Fine Black' },
  { id: 'fav-blue-fountain', tool: 'fountain', color: '#1D4ED8', size: 3.5, opacity: 1, label: 'Fountain Blue' },
  { id: 'fav-red-pen', tool: 'ballpoint', color: '#DC2626', size: 2.5, opacity: 1, label: 'Red Ink' },
  { id: 'fav-yellow-hl', tool: 'highlighter', color: '#FACC15', size: 18, opacity: 0.38, label: 'Yellow Highlight' },
  { id: 'fav-mint-hl', tool: 'highlighter', color: '#34D399', size: 18, opacity: 0.38, label: 'Mint Highlight' },
];

export function createStarterNotebook(): Notebook {
  const now = Date.now();
  return {
    id: 'nb-welcome',
    title: 'Welcome to ClearNotes',
    folderId: null,
    mode: 'paged',
    cover: {
      styleId: 'sage-botanical',
      primaryColor: '#4A6B5D',
      accentColor: '#A3C1AD',
      showTitle: true,
    },
    defaultTemplate: 'dotted',
    defaultPaperColor: 'cream',
    defaultPaperSize: 'ipad',
    defaultOrientation: 'portrait',
    defaultSpacing: 28,
    audioIds: [],
    isFavorite: true,
    isTrashed: false,
    createdAt: now,
    updatedAt: now,
    pages: [
      {
        id: 'page-welcome-1',
        template: 'dotted',
        paperColor: 'cream',
        spacing: 28,
        width: 834,
        height: 1194,
        rotation: 0,
        bookmarked: true,
        bookmarkTitle: 'Quick Start Guide',
        comments: [
          {
            id: 'comment-welcome-1',
            x: 690,
            y: 190,
            color: '#FEF08A',
            text: 'Tip: Tap any sticky pin to expand or collapse margin notes!',
            collapsed: true,
            createdAt: now,
          },
        ],
        elements: [
          {
            id: 'el-w-title',
            type: 'text',
            x: 64,
            y: 68,
            width: 700,
            height: 64,
            rotation: 0,
            text: 'Welcome to ClearNotes',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 34,
            color: '#1E293B',
            bold: true,
            italic: false,
            underline: false,
            align: 'left',
          },
          {
            id: 'el-w-sub',
            type: 'text',
            x: 64,
            y: 130,
            width: 700,
            height: 70,
            rotation: 0,
            text: '100% free, ad-free, and stored locally on your iPad. No subscriptions, no cloud tracking.',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 17,
            color: '#475569',
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
          },
          {
            id: 'el-w-washi',
            type: 'image',
            kind: 'washi',
            x: 64,
            y: 215,
            width: 240,
            height: 30,
            rotation: -1.5,
            washiPattern: 'sage-stripes',
            opacity: 0.92,
          },
          {
            id: 'el-w-box',
            type: 'shape',
            shapeKind: 'rounded-rect',
            x: 64,
            y: 270,
            width: 706,
            height: 210,
            rotation: 0,
            strokeColor: '#4A6B5D',
            strokeWidth: 2,
            fillColor: 'rgba(163, 193, 173, 0.14)',
            opacity: 1,
          },
          {
            id: 'el-w-tips',
            type: 'text',
            x: 86,
            y: 290,
            width: 660,
            height: 175,
            rotation: 0,
            text: 'Apple Pencil & Gesture Tips:\n• Draw & Hold at the end of a stroke to snap lines, arrows, circles, rectangles & triangles\n• Two-finger tap to Undo  |  Three-finger tap to Redo  |  Pinch to Zoom\n• Palm Rejection lets Apple Pencil write while your fingers pan & zoom\n• Try the Duo Split-Screen button in the top bar to view two notes side-by-side',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 16,
            color: '#1E293B',
            bold: false,
            italic: false,
            underline: false,
            align: 'left',
          },
          {
            id: 'el-w-recall-hdr',
            type: 'text',
            x: 64,
            y: 515,
            width: 700,
            height: 38,
            rotation: 0,
            text: 'Active Recall Study Tape (Tap the tape below to reveal!)',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 20,
            color: '#0F172A',
            bold: true,
            italic: false,
            underline: false,
            align: 'left',
          },
          {
            id: 'el-w-q',
            type: 'text',
            x: 64,
            y: 568,
            width: 310,
            height: 44,
            rotation: 0,
            text: 'Where are your ClearNotes stored?',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 17,
            color: '#334155',
            bold: true,
            italic: false,
            underline: false,
            align: 'left',
          },
          {
            id: 'el-w-a',
            type: 'text',
            x: 390,
            y: 568,
            width: 360,
            height: 44,
            rotation: 0,
            text: '100% locally in IndexedDB on your device!',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 17,
            color: '#1D4ED8',
            bold: true,
            italic: false,
            underline: false,
            align: 'left',
          },
          {
            id: 'el-w-tape',
            type: 'tape',
            x: 382,
            y: 562,
            width: 378,
            height: 46,
            rotation: 0,
            pattern: 'striped',
            color: '#93C5FD',
            revealed: false,
          },
        ],
      },
      {
        id: 'page-welcome-2',
        template: 'cornell',
        paperColor: 'white',
        spacing: 28,
        width: 834,
        height: 1194,
        rotation: 0,
        comments: [],
        elements: [
          {
            id: 'el-w2-t',
            type: 'text',
            x: 64,
            y: 44,
            width: 680,
            height: 46,
            rotation: 0,
            text: 'Cornell Notes Template — Ready for Lectures',
            fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
            fontSize: 22,
            color: '#1E293B',
            bold: true,
            italic: false,
            underline: false,
            align: 'left',
          },
        ],
      },
    ],
  };
}

export async function loadInitialLibrary(): Promise<{
  folders: Folder[];
  notebooks: Notebook[];
  recordings: AudioRecording[];
  stickers: CustomSticker[];
  favorites: FavoritePreset[];
  settings: AppSettings;
}> {
  const db = await getDB();
  const seededMeta = await db.get('meta', 'seeded_v1');

  let folders = await db.getAll('folders');
  let notebooks = await db.getAll('notebooks');
  const recordings = await db.getAll('recordings');
  const stickers = await db.getAll('stickers');
  const favMeta = await db.get('meta', 'favorites');
  const settingsMeta = await db.get('meta', 'settings');

  let favorites = (favMeta?.value as FavoritePreset[] | undefined) ?? DEFAULT_FAVORITES;
  let settings = { ...DEFAULT_SETTINGS, ...((settingsMeta?.value as Partial<AppSettings>) ?? {}) };

  if (!seededMeta && notebooks.length === 0) {
    const starter = createStarterNotebook();
    const defaultFolder: Folder = {
      id: 'folder-study',
      name: 'Study Notes',
      parentId: null,
      color: '#3B82F6',
      icon: 'book',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    starter.folderId = defaultFolder.id;
    await db.put('folders', defaultFolder);
    await db.put('notebooks', starter);
    await db.put('meta', { key: 'favorites', value: DEFAULT_FAVORITES });
    await db.put('meta', { key: 'settings', value: DEFAULT_SETTINGS });
    await db.put('meta', { key: 'seeded_v1', value: true });
    folders = [defaultFolder];
    notebooks = [starter];
    favorites = DEFAULT_FAVORITES;
    settings = DEFAULT_SETTINGS;
  }

  return { folders, notebooks, recordings, stickers, favorites, settings };
}

export async function saveFolderDB(folder: Folder): Promise<void> {
  const db = await getDB();
  await db.put('folders', folder);
}

export async function deleteFolderDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('folders', id);
}

export async function saveNotebookDB(notebook: Notebook): Promise<void> {
  const db = await getDB();
  await db.put('notebooks', notebook);
}

export async function deleteNotebookDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('notebooks', id);
}

export async function saveBlobDB(id: string, blob: Blob): Promise<void> {
  const db = await getDB();
  await db.put('blobs', { id, blob });
}

export async function getBlobDB(id: string): Promise<Blob | undefined> {
  const db = await getDB();
  const row = await db.get('blobs', id);
  return row?.blob;
}

export async function deleteBlobDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('blobs', id);
}

export async function saveRecordingDB(rec: AudioRecording): Promise<void> {
  const db = await getDB();
  await db.put('recordings', rec);
}

export async function deleteRecordingDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('recordings', id);
}

export async function saveStickerDB(sticker: CustomSticker): Promise<void> {
  const db = await getDB();
  await db.put('stickers', sticker);
}

export async function deleteStickerDB(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('stickers', id);
}

export async function saveMetaDB(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key, value });
}

function makeSnippet(text: string, q: string): string {
  const idx = text.toLowerCase().indexOf(q);
  if (idx === -1) return text.slice(0, 72);
  const start = Math.max(0, idx - 24);
  const end = Math.min(text.length, idx + q.length + 40);
  return (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : '');
}

export function searchLibrary(
  query: string,
  folders: Folder[],
  notebooks: Notebook[],
  recordings: AudioRecording[],
): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const hits: SearchHit[] = [];
  const folderMap = new Map(folders.map((f) => [f.id, f]));

  for (const nb of notebooks) {
    if (nb.isTrashed) continue;

    if (nb.title.toLowerCase().includes(q)) {
      hits.push({
        notebookId: nb.id,
        notebookTitle: nb.title,
        source: 'title',
        snippet: nb.title,
      });
    }

    if (nb.folderId) {
      const f = folderMap.get(nb.folderId);
      if (f && f.name.toLowerCase().includes(q)) {
        hits.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          source: 'folder',
          snippet: `Folder: ${f.name}`,
        });
      }
    }

    nb.pages.forEach((page, idx) => {
      const pageNumber = idx + 1;

      if (page.bookmarked && page.bookmarkTitle?.toLowerCase().includes(q)) {
        hits.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          pageId: page.id,
          pageNumber,
          source: 'bookmark',
          snippet: page.bookmarkTitle,
        });
      }

      for (const el of page.elements) {
        if (el.type === 'text' && el.text.toLowerCase().includes(q)) {
          hits.push({
            notebookId: nb.id,
            notebookTitle: nb.title,
            pageId: page.id,
            pageNumber,
            source: 'text',
            snippet: makeSnippet(el.text, q),
          });
        }
      }

      for (const c of page.comments) {
        if (c.text.toLowerCase().includes(q)) {
          hits.push({
            notebookId: nb.id,
            notebookTitle: nb.title,
            pageId: page.id,
            pageNumber,
            source: 'comment',
            snippet: makeSnippet(c.text, q),
          });
        }
      }

      if (page.pdfText && page.pdfText.toLowerCase().includes(q)) {
        hits.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          pageId: page.id,
          pageNumber,
          source: 'pdf',
          snippet: makeSnippet(page.pdfText, q),
        });
      }
    });
  }

  for (const rec of recordings) {
    if (rec.title.toLowerCase().includes(q)) {
      const nb = notebooks.find((n) => n.id === rec.notebookId && !n.isTrashed);
      if (nb) {
        hits.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          source: 'audio',
          snippet: `Audio: ${rec.title}`,
        });
      }
    }
  }

  return hits.slice(0, 60);
}
