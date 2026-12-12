import { create } from 'zustand';
import {
  DEFAULT_FAVORITES,
  DEFAULT_SETTINGS,
  deleteBlobDB,
  deleteFolderDB,
  deleteNotebookDB,
  deleteRecordingDB,
  deleteStickerDB,
  getBlobDB,
  loadInitialLibrary,
  requestPersistentStorage,
  saveBlobDB,
  saveFolderDB,
  saveMetaDB,
  saveNotebookDB,
  saveRecordingDB,
  saveStickerDB,
} from '../storage/db';
import { parseImportedPdf, clearPdfCache } from '../engine/pdfService';
import {
  getPageDimensions,
  type ActiveTool,
  type AppSettings,
  type AudioRecording,
  type CustomSticker,
  type FavoritePreset,
  type Folder,
  type Notebook,
  type NotebookCover,
  type Page,
  type PageElement,
  type PaperColor,
  type PaperOrientation,
  type PaperSize,
  type PaperTemplateType,
  type PenToolType,
  type ShapeKind,
  type StickyComment,
  type TapePattern,
} from '../types/models';

export interface CreateNotebookInput {
  title: string;
  folderId: string | null;
  mode: 'paged' | 'infinite';
  cover: NotebookCover;
  template: PaperTemplateType;
  paperColor: PaperColor;
  paperSize: PaperSize;
  orientation: PaperOrientation;
  spacing: number;
}

interface HistoryStacks {
  past: Page[][];
  future: Page[][];
}

export type LibraryViewMode = 'all' | 'favorites' | 'recent' | 'trash';
export type SortMode = 'updated' | 'created' | 'title';

interface AppState {
  initialized: boolean;
  folders: Folder[];
  notebooks: Notebook[];
  recordings: AudioRecording[];
  customStickers: CustomSticker[];
  favorites: FavoritePreset[];
  settings: AppSettings;

  // Library UI state
  selectedFolderId: string | null;
  libraryView: LibraryViewMode;
  searchQuery: string;
  sortBy: SortMode;

  // Editor & Split View state
  activeNotebookId: string | null;
  splitNotebookId: string | null;
  activePane: 'primary' | 'secondary';
  splitRatio: number;
  focusMode: boolean;
  primaryPageIndex: number;
  secondaryPageIndex: number;
  saveStatus: 'saved' | 'saving';

  // Tool state
  activeTool: ActiveTool;
  penType: Exclude<PenToolType, 'highlighter'>;
  penColor: string;
  penSize: number;
  penOpacity: number;
  highlighterColor: string;
  highlighterSize: number;
  highlighterOpacity: number;
  highlighterStraight: boolean;
  eraserMode: 'stroke' | 'partial';
  eraserSize: number;
  eraserHighlighterOnly: boolean;
  lassoMode: 'freehand' | 'rect';
  shapeKind: ShapeKind;
  shapeColor: string;
  shapeFill: string;
  shapeWidth: number;
  shapeDashed: boolean;
  tapePattern: TapePattern;
  tapeColor: string;
  laserMode: 'trail' | 'dot';
  laserColor: string;
  selectedStickerSvg: string | null;
  selectedWashiId: string | null;

  // Selection & Clipboard
  selectedElementIds: string[];
  selectedPageId: string | null;
  clipboardElements: PageElement[];

  // History per notebook
  history: Record<string, HistoryStacks>;

  // Actions
  init: () => Promise<void>;
  refreshFromDB: () => Promise<void>;
  setSelectedFolderId: (id: string | null) => void;
  setLibraryView: (view: LibraryViewMode) => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (sort: SortMode) => void;

  createFolder: (name: string, parentId: string | null, color?: string) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  createNotebook: (input: CreateNotebookInput) => Promise<Notebook>;
  importPdfNotebook: (file: File, folderId: string | null) => Promise<Notebook>;
  openNotebook: (id: string, pageIndex?: number) => void;
  closeNotebook: () => void;
  toggleSplitView: (targetNotebookId?: string | null) => void;
  setSplitNotebookId: (id: string | null) => void;
  setActivePane: (pane: 'primary' | 'secondary') => void;
  setSplitRatio: (ratio: number) => void;
  setFocusMode: (focus: boolean) => void;
  setPanePageIndex: (pane: 'primary' | 'secondary', index: number) => void;

  renameNotebook: (id: string, title: string) => Promise<void>;
  updateNotebookCover: (id: string, cover: NotebookCover) => Promise<void>;
  toggleFavoriteNotebook: (id: string) => Promise<void>;
  moveNotebookToFolder: (id: string, folderId: string | null) => Promise<void>;
  duplicateNotebook: (id: string) => Promise<Notebook | null>;
  trashNotebook: (id: string) => Promise<void>;
  restoreNotebook: (id: string) => Promise<void>;
  permanentlyDeleteNotebook: (id: string) => Promise<void>;

  // Page & Element mutations (with undo history)
  commitPagesChange: (notebookId: string, updater: (pages: Page[]) => Page[], recordHistory?: boolean) => void;
  addPage: (notebookId: string, afterIndex?: number, template?: PaperTemplateType, paperColor?: PaperColor) => void;
  duplicatePage: (notebookId: string, pageIndex: number) => void;
  deletePage: (notebookId: string, pageIndex: number) => void;
  movePage: (notebookId: string, fromIndex: number, toIndex: number) => void;
  rotatePage: (notebookId: string, pageIndex: number) => void;
  toggleBookmarkPage: (notebookId: string, pageIndex: number, title?: string) => void;
  updatePageTemplate: (
    notebookId: string,
    pageIndex: number,
    template: PaperTemplateType,
    paperColor: PaperColor,
    spacing: number,
  ) => void;

  addElement: (notebookId: string, pageId: string, element: PageElement) => void;
  updateElements: (notebookId: string, pageId: string, updater: (els: PageElement[]) => PageElement[], recordHistory?: boolean) => void;
  addComment: (notebookId: string, pageId: string, comment: StickyComment) => void;
  updateComment: (notebookId: string, pageId: string, commentId: string, patch: Partial<StickyComment>) => void;
  deleteComment: (notebookId: string, pageId: string, commentId: string) => void;

  undo: (notebookId: string) => void;
  redo: (notebookId: string) => void;

  // Tool & Preset controls
  setActiveTool: (tool: ActiveTool) => void;
  setToolProps: (patch: Partial<AppState>) => void;
  applyFavoritePreset: (preset: FavoritePreset) => void;
  addFavoritePreset: (preset: Omit<FavoritePreset, 'id'>) => Promise<void>;
  removeFavoritePreset: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;

  // Selection & Clipboard
  setSelection: (pageId: string | null, ids: string[]) => void;
  copySelectedElements: (notebookId: string) => void;
  pasteClipboardElements: (notebookId: string, pageId: string) => void;

  // Audio & Stickers
  addAudioRecording: (rec: AudioRecording, blob: Blob) => Promise<void>;
  updateAudioRecording: (rec: AudioRecording, newBlob?: Blob) => Promise<void>;
  deleteAudioRecording: (id: string) => Promise<void>;
  addCustomSticker: (name: string, dataUrl: string) => Promise<void>;
  deleteCustomSticker: (id: string) => Promise<void>;
}

const saveTimers = new Map<string, number>();

function scheduleSaveNotebook(notebook: Notebook, set: (partial: Partial<AppState>) => void) {
  set({ saveStatus: 'saving' });
  const existing = saveTimers.get(notebook.id);
  if (existing) window.clearTimeout(existing);
  const timer = window.setTimeout(async () => {
    await saveNotebookDB(notebook);
    saveTimers.delete(notebook.id);
    if (saveTimers.size === 0) {
      set({ saveStatus: 'saved' });
    }
  }, 260);
  saveTimers.set(notebook.id, timer);
}

function clonePages(pages: Page[]): Page[] {
  return structuredClone(pages);
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  folders: [],
  notebooks: [],
  recordings: [],
  customStickers: [],
  favorites: DEFAULT_FAVORITES,
  settings: DEFAULT_SETTINGS,

  selectedFolderId: null,
  libraryView: 'all',
  searchQuery: '',
  sortBy: 'updated',

  activeNotebookId: null,
  splitNotebookId: null,
  activePane: 'primary',
  splitRatio: 0.5,
  focusMode: false,
  primaryPageIndex: 0,
  secondaryPageIndex: 0,
  saveStatus: 'saved',

  activeTool: 'pen',
  penType: 'ballpoint',
  penColor: '#1A1A1C',
  penSize: 3,
  penOpacity: 1,
  highlighterColor: '#FACC15',
  highlighterSize: 18,
  highlighterOpacity: 0.38,
  highlighterStraight: false,
  eraserMode: 'partial',
  eraserSize: 18,
  eraserHighlighterOnly: false,
  lassoMode: 'freehand',
  shapeKind: 'rect',
  shapeColor: '#1D4ED8',
  shapeFill: 'transparent',
  shapeWidth: 2.5,
  shapeDashed: false,
  tapePattern: 'striped',
  tapeColor: '#93C5FD',
  laserMode: 'trail',
  laserColor: '#EF4444',
  selectedStickerSvg: null,
  selectedWashiId: null,

  selectedElementIds: [],
  selectedPageId: null,
  clipboardElements: [],
  history: {},

  init: async () => {
    await requestPersistentStorage();
    const data = await loadInitialLibrary();
    set({
      initialized: true,
      folders: data.folders,
      notebooks: data.notebooks,
      recordings: data.recordings,
      customStickers: data.stickers,
      favorites: data.favorites,
      settings: data.settings,
      highlighterStraight: data.settings.highlighterStraightLine,
      eraserMode: data.settings.eraserWholeStroke ? 'stroke' : 'partial',
      eraserHighlighterOnly: data.settings.eraserHighlighterOnly,
    });
  },

  refreshFromDB: async () => {
    clearPdfCache();
    const data = await loadInitialLibrary();
    set({
      folders: data.folders,
      notebooks: data.notebooks,
      recordings: data.recordings,
      customStickers: data.stickers,
      favorites: data.favorites,
      settings: data.settings,
      activeNotebookId: null,
      splitNotebookId: null,
    });
  },

  setSelectedFolderId: (id) => set({ selectedFolderId: id, libraryView: 'all' }),
  setLibraryView: (view) => set({ libraryView: view, selectedFolderId: null }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setSortBy: (sort) => set({ sortBy: sort }),

  createFolder: async (name, parentId, color = '#3B82F6') => {
    const now = Date.now();
    const folder: Folder = {
      id: `folder_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || 'Untitled Folder',
      parentId,
      color,
      icon: 'folder',
      createdAt: now,
      updatedAt: now,
    };
    await saveFolderDB(folder);
    set((s) => ({ folders: [...s.folders, folder] }));
    return folder;
  },

  renameFolder: async (id, name) => {
    const target = get().folders.find((f) => f.id === id);
    if (!target) return;
    const updated = { ...target, name: name.trim() || target.name, updatedAt: Date.now() };
    await saveFolderDB(updated);
    set((s) => ({ folders: s.folders.map((f) => (f.id === id ? updated : f)) }));
  },

  deleteFolder: async (id) => {
    const folders = get().folders;
    const notebooks = get().notebooks;
    // Move child folders & notebooks up to parent
    const target = folders.find((f) => f.id === id);
    const parentId = target?.parentId ?? null;

    for (const f of folders) {
      if (f.parentId === id) {
        const uf = { ...f, parentId, updatedAt: Date.now() };
        await saveFolderDB(uf);
      }
    }
    for (const nb of notebooks) {
      if (nb.folderId === id) {
        const unb = { ...nb, folderId: parentId, updatedAt: Date.now() };
        await saveNotebookDB(unb);
      }
    }
    await deleteFolderDB(id);
    set((s) => ({
      folders: s.folders
        .filter((f) => f.id !== id)
        .map((f) => (f.parentId === id ? { ...f, parentId } : f)),
      notebooks: s.notebooks.map((n) => (n.folderId === id ? { ...n, folderId: parentId } : n)),
      selectedFolderId: s.selectedFolderId === id ? parentId : s.selectedFolderId,
    }));
  },

  createNotebook: async (input) => {
    const now = Date.now();
    const dims =
      input.mode === 'infinite'
        ? { width: 3200, height: 2400 }
        : getPageDimensions(input.paperSize, input.orientation);

    const firstPage: Page = {
      id: `page_${now}_1`,
      template: input.template,
      paperColor: input.paperColor,
      spacing: input.spacing,
      width: dims.width,
      height: dims.height,
      rotation: 0,
      elements: [],
      comments: [],
    };

    const notebook: Notebook = {
      id: `nb_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: input.title.trim() || 'Untitled Note',
      folderId: input.folderId,
      mode: input.mode,
      cover: input.cover,
      defaultTemplate: input.template,
      defaultPaperColor: input.paperColor,
      defaultPaperSize: input.paperSize,
      defaultOrientation: input.orientation,
      defaultSpacing: input.spacing,
      pages: [firstPage],
      audioIds: [],
      isFavorite: false,
      isTrashed: false,
      createdAt: now,
      updatedAt: now,
    };

    await saveNotebookDB(notebook);
    set((s) => ({ notebooks: [notebook, ...s.notebooks] }));
    return notebook;
  },

  importPdfNotebook: async (file, folderId) => {
    const now = Date.now();
    const pdfBlobId = `pdf_blob_${now}_${Math.random().toString(36).slice(2, 6)}`;
    await saveBlobDB(pdfBlobId, file);
    const { title, pages, outline } = await parseImportedPdf(file);

    const notebook: Notebook = {
      id: `nb_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      folderId,
      mode: 'paged',
      cover: {
        styleId: 'academic-navy',
        primaryColor: '#1E3A5F',
        accentColor: '#93C5FD',
        showTitle: true,
      },
      defaultTemplate: 'blank',
      defaultPaperColor: 'white',
      defaultPaperSize: 'ipad',
      defaultOrientation: 'portrait',
      defaultSpacing: 28,
      pages,
      pdfBlobId,
      pdfOutline: outline,
      audioIds: [],
      isFavorite: false,
      isTrashed: false,
      createdAt: now,
      updatedAt: now,
    };

    await saveNotebookDB(notebook);
    set((s) => ({ notebooks: [notebook, ...s.notebooks] }));
    return notebook;
  },

  openNotebook: (id, pageIndex = 0) => {
    set({
      activeNotebookId: id,
      primaryPageIndex: pageIndex,
      activePane: 'primary',
      selectedElementIds: [],
      selectedPageId: null,
    });
  },

  closeNotebook: () => {
    set({
      activeNotebookId: null,
      splitNotebookId: null,
      focusMode: false,
      selectedElementIds: [],
      selectedPageId: null,
    });
  },

  toggleSplitView: (targetNotebookId) => {
    const s = get();
    if (s.splitNotebookId) {
      set({ splitNotebookId: null, activePane: 'primary' });
    } else {
      const fallback = targetNotebookId ?? s.activeNotebookId;
      set({
        splitNotebookId: fallback,
        secondaryPageIndex: 0,
      });
    }
  },

  setSplitNotebookId: (id) => set({ splitNotebookId: id, secondaryPageIndex: 0 }),
  setActivePane: (pane) => set({ activePane: pane }),
  setSplitRatio: (ratio) => set({ splitRatio: Math.max(0.25, Math.min(0.75, ratio)) }),
  setFocusMode: (focus) => set({ focusMode: focus }),
  setPanePageIndex: (pane, index) =>
    set(pane === 'primary' ? { primaryPageIndex: index } : { secondaryPageIndex: index }),

  renameNotebook: async (id, title) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    const updated = { ...nb, title: title.trim() || nb.title, updatedAt: Date.now() };
    await saveNotebookDB(updated);
    set((s) => ({ notebooks: s.notebooks.map((n) => (n.id === id ? updated : n)) }));
  },

  updateNotebookCover: async (id, cover) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    const updated = { ...nb, cover, updatedAt: Date.now() };
    await saveNotebookDB(updated);
    set((s) => ({ notebooks: s.notebooks.map((n) => (n.id === id ? updated : n)) }));
  },

  toggleFavoriteNotebook: async (id) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    const updated = { ...nb, isFavorite: !nb.isFavorite, updatedAt: Date.now() };
    await saveNotebookDB(updated);
    set((s) => ({ notebooks: s.notebooks.map((n) => (n.id === id ? updated : n)) }));
  },

  moveNotebookToFolder: async (id, folderId) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    const updated = { ...nb, folderId, updatedAt: Date.now() };
    await saveNotebookDB(updated);
    set((s) => ({ notebooks: s.notebooks.map((n) => (n.id === id ? updated : n)) }));
  },

  duplicateNotebook: async (id) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return null;
    const now = Date.now();
    const copy: Notebook = {
      ...structuredClone(nb),
      id: `nb_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${nb.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await saveNotebookDB(copy);
    set((s) => ({ notebooks: [copy, ...s.notebooks] }));
    return copy;
  },

  trashNotebook: async (id) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    const updated = { ...nb, isTrashed: true, trashedAt: Date.now(), updatedAt: Date.now() };
    await saveNotebookDB(updated);
    set((s) => ({
      notebooks: s.notebooks.map((n) => (n.id === id ? updated : n)),
      activeNotebookId: s.activeNotebookId === id ? null : s.activeNotebookId,
      splitNotebookId: s.splitNotebookId === id ? null : s.splitNotebookId,
    }));
  },

  restoreNotebook: async (id) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    const updated = { ...nb, isTrashed: false, trashedAt: undefined, updatedAt: Date.now() };
    await saveNotebookDB(updated);
    set((s) => ({ notebooks: s.notebooks.map((n) => (n.id === id ? updated : n)) }));
  },

  permanentlyDeleteNotebook: async (id) => {
    const nb = get().notebooks.find((n) => n.id === id);
    if (!nb) return;
    if (nb.pdfBlobId) {
      clearPdfCache(nb.pdfBlobId);
      await deleteBlobDB(nb.pdfBlobId);
    }
    for (const audioId of nb.audioIds) {
      const rec = get().recordings.find((r) => r.id === audioId);
      if (rec) {
        await deleteBlobDB(rec.blobId);
        await deleteRecordingDB(rec.id);
      }
    }
    await deleteNotebookDB(id);
    set((s) => ({
      notebooks: s.notebooks.filter((n) => n.id !== id),
      recordings: s.recordings.filter((r) => r.notebookId !== id),
    }));
  },

  commitPagesChange: (notebookId, updater, recordHistory = true) => {
    const nb = get().notebooks.find((n) => n.id === notebookId);
    if (!nb) return;

    const prevPages = nb.pages;
    const nextPages = updater(clonePages(prevPages));
    const updatedNb: Notebook = {
      ...nb,
      pages: nextPages,
      updatedAt: Date.now(),
    };

    set((s) => {
      const prevHist = s.history[notebookId] ?? { past: [], future: [] };
      const nextHistory = recordHistory
        ? {
            past: [...prevHist.past.slice(-59), clonePages(prevPages)],
            future: [],
          }
        : prevHist;

      return {
        notebooks: s.notebooks.map((n) => (n.id === notebookId ? updatedNb : n)),
        history: {
          ...s.history,
          [notebookId]: nextHistory,
        },
      };
    });

    scheduleSaveNotebook(updatedNb, set);
  },

  addPage: (notebookId, afterIndex, template, paperColor) => {
    const nb = get().notebooks.find((n) => n.id === notebookId);
    if (!nb) return;
    const dims = getPageDimensions(nb.defaultPaperSize, nb.defaultOrientation);
    const newPage: Page = {
      id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      template: template ?? nb.defaultTemplate,
      paperColor: paperColor ?? nb.defaultPaperColor,
      spacing: nb.defaultSpacing,
      width: dims.width,
      height: dims.height,
      rotation: 0,
      elements: [],
      comments: [],
    };
    get().commitPagesChange(notebookId, (pages) => {
      const idx = afterIndex !== undefined ? Math.min(pages.length, afterIndex + 1) : pages.length;
      pages.splice(idx, 0, newPage);
      return pages;
    });
  },

  duplicatePage: (notebookId, pageIndex) => {
    get().commitPagesChange(notebookId, (pages) => {
      const src = pages[pageIndex];
      if (!src) return pages;
      const copy: Page = {
        ...clonePages([src])[0],
        id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      pages.splice(pageIndex + 1, 0, copy);
      return pages;
    });
  },

  deletePage: (notebookId, pageIndex) => {
    get().commitPagesChange(notebookId, (pages) => {
      if (pages.length <= 1) return pages;
      pages.splice(pageIndex, 1);
      return pages;
    });
  },

  movePage: (notebookId, fromIndex, toIndex) => {
    get().commitPagesChange(notebookId, (pages) => {
      if (fromIndex < 0 || fromIndex >= pages.length || toIndex < 0 || toIndex >= pages.length) return pages;
      const [moved] = pages.splice(fromIndex, 1);
      pages.splice(toIndex, 0, moved);
      return pages;
    });
  },

  rotatePage: (notebookId, pageIndex) => {
    get().commitPagesChange(notebookId, (pages) => {
      const p = pages[pageIndex];
      if (!p) return pages;
      const nextW = p.height;
      const nextH = p.width;
      pages[pageIndex] = {
        ...p,
        width: nextW,
        height: nextH,
        rotation: (((p.rotation + 90) % 360) as 0 | 90 | 180 | 270),
      };
      return pages;
    });
  },

  toggleBookmarkPage: (notebookId, pageIndex, title) => {
    get().commitPagesChange(notebookId, (pages) => {
      const p = pages[pageIndex];
      if (!p) return pages;
      const next = !p.bookmarked;
      pages[pageIndex] = {
        ...p,
        bookmarked: next,
        bookmarkTitle: next ? title ?? p.bookmarkTitle ?? `Page ${pageIndex + 1}` : undefined,
      };
      return pages;
    });
  },

  updatePageTemplate: (notebookId, pageIndex, template, paperColor, spacing) => {
    get().commitPagesChange(notebookId, (pages) => {
      const p = pages[pageIndex];
      if (!p) return pages;
      pages[pageIndex] = { ...p, template, paperColor, spacing };
      return pages;
    });
  },

  addElement: (notebookId, pageId, element) => {
    get().commitPagesChange(notebookId, (pages) => {
      const page = pages.find((p) => p.id === pageId);
      if (page) page.elements.push(element);
      return pages;
    });
  },

  updateElements: (notebookId, pageId, updater, recordHistory = true) => {
    get().commitPagesChange(
      notebookId,
      (pages) => {
        const page = pages.find((p) => p.id === pageId);
        if (page) page.elements = updater(page.elements);
        return pages;
      },
      recordHistory,
    );
  },

  addComment: (notebookId, pageId, comment) => {
    get().commitPagesChange(notebookId, (pages) => {
      const page = pages.find((p) => p.id === pageId);
      if (page) page.comments.push(comment);
      return pages;
    });
  },

  updateComment: (notebookId, pageId, commentId, patch) => {
    get().commitPagesChange(notebookId, (pages) => {
      const page = pages.find((p) => p.id === pageId);
      if (page) {
        page.comments = page.comments.map((c) => (c.id === commentId ? { ...c, ...patch } : c));
      }
      return pages;
    });
  },

  deleteComment: (notebookId, pageId, commentId) => {
    get().commitPagesChange(notebookId, (pages) => {
      const page = pages.find((p) => p.id === pageId);
      if (page) {
        page.comments = page.comments.filter((c) => c.id !== commentId);
      }
      return pages;
    });
  },

  undo: (notebookId) => {
    const s = get();
    const nb = s.notebooks.find((n) => n.id === notebookId);
    const hist = s.history[notebookId];
    if (!nb || !hist || hist.past.length === 0) return;

    const previous = hist.past[hist.past.length - 1];
    const nextPast = hist.past.slice(0, -1);
    const nextFuture = [clonePages(nb.pages), ...hist.future].slice(0, 60);

    const updatedNb: Notebook = {
      ...nb,
      pages: clonePages(previous),
      updatedAt: Date.now(),
    };

    set({
      notebooks: s.notebooks.map((n) => (n.id === notebookId ? updatedNb : n)),
      selectedElementIds: [],
      history: {
        ...s.history,
        [notebookId]: { past: nextPast, future: nextFuture },
      },
    });
    scheduleSaveNotebook(updatedNb, set);
  },

  redo: (notebookId) => {
    const s = get();
    const nb = s.notebooks.find((n) => n.id === notebookId);
    const hist = s.history[notebookId];
    if (!nb || !hist || hist.future.length === 0) return;

    const next = hist.future[0];
    const nextFuture = hist.future.slice(1);
    const nextPast = [...hist.past, clonePages(nb.pages)].slice(-60);

    const updatedNb: Notebook = {
      ...nb,
      pages: clonePages(next),
      updatedAt: Date.now(),
    };

    set({
      notebooks: s.notebooks.map((n) => (n.id === notebookId ? updatedNb : n)),
      selectedElementIds: [],
      history: {
        ...s.history,
        [notebookId]: { past: nextPast, future: nextFuture },
      },
    });
    scheduleSaveNotebook(updatedNb, set);
  },

  setActiveTool: (tool) => set({ activeTool: tool, selectedElementIds: [] }),
  setToolProps: (patch) => set(patch),

  applyFavoritePreset: (preset) => {
    if (preset.tool === 'highlighter') {
      set({
        activeTool: 'highlighter',
        highlighterColor: preset.color,
        highlighterSize: preset.size,
        highlighterOpacity: preset.opacity,
      });
    } else {
      set({
        activeTool: 'pen',
        penType: preset.tool,
        penColor: preset.color,
        penSize: preset.size,
        penOpacity: preset.opacity,
      });
    }
  },

  addFavoritePreset: async (preset) => {
    const item: FavoritePreset = {
      ...preset,
      id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    };
    const next = [...get().favorites, item];
    await saveMetaDB('favorites', next);
    set({ favorites: next });
  },

  removeFavoritePreset: async (id) => {
    const next = get().favorites.filter((f) => f.id !== id);
    await saveMetaDB('favorites', next);
    set({ favorites: next });
  },

  updateSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    await saveMetaDB('settings', next);
    set({
      settings: next,
      highlighterStraight: next.highlighterStraightLine,
      eraserMode: next.eraserWholeStroke ? 'stroke' : 'partial',
      eraserHighlighterOnly: next.eraserHighlighterOnly,
    });
  },

  setSelection: (pageId, ids) => set({ selectedPageId: pageId, selectedElementIds: ids }),

  copySelectedElements: (notebookId) => {
    const s = get();
    const nb = s.notebooks.find((n) => n.id === notebookId);
    const page = nb?.pages.find((p) => p.id === s.selectedPageId);
    if (!page || s.selectedElementIds.length === 0) return;
    const copied = structuredClone(
      page.elements.filter((el) => s.selectedElementIds.includes(el.id)),
    );
    set({ clipboardElements: copied });
  },

  pasteClipboardElements: (notebookId, pageId) => {
    const clip = get().clipboardElements;
    if (clip.length === 0) return;
    const pasted = clip.map((el) => {
      const clone = structuredClone(el);
      clone.id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (clone.type === 'stroke') {
        clone.points = clone.points.map((p) => ({ ...p, x: p.x + 24, y: p.y + 24 }));
        clone.bounds = {
          ...clone.bounds,
          x: clone.bounds.x + 24,
          y: clone.bounds.y + 24,
        };
      } else {
        clone.x += 24;
        clone.y += 24;
      }
      return clone;
    });

    get().commitPagesChange(notebookId, (pages) => {
      const page = pages.find((p) => p.id === pageId);
      if (page) page.elements.push(...pasted);
      return pages;
    });
    set({
      selectedPageId: pageId,
      selectedElementIds: pasted.map((e) => e.id),
    });
  },

  addAudioRecording: async (rec, blob) => {
    await saveBlobDB(rec.blobId, blob);
    await saveRecordingDB(rec);
    const nb = get().notebooks.find((n) => n.id === rec.notebookId);
    if (nb) {
      const updatedNb = { ...nb, audioIds: [...nb.audioIds, rec.id], updatedAt: Date.now() };
      await saveNotebookDB(updatedNb);
      set((s) => ({
        recordings: [...s.recordings, rec],
        notebooks: s.notebooks.map((n) => (n.id === nb.id ? updatedNb : n)),
      }));
    } else {
      set((s) => ({ recordings: [...s.recordings, rec] }));
    }
  },

  updateAudioRecording: async (rec, newBlob) => {
    if (newBlob) {
      await saveBlobDB(rec.blobId, newBlob);
    }
    await saveRecordingDB(rec);
    set((s) => ({
      recordings: s.recordings.map((r) => (r.id === rec.id ? rec : r)),
    }));
  },

  deleteAudioRecording: async (id) => {
    const rec = get().recordings.find((r) => r.id === id);
    if (!rec) return;
    await deleteBlobDB(rec.blobId);
    await deleteRecordingDB(id);
    const nb = get().notebooks.find((n) => n.id === rec.notebookId);
    if (nb) {
      const updatedNb = {
        ...nb,
        audioIds: nb.audioIds.filter((aid) => aid !== id),
        updatedAt: Date.now(),
      };
      await saveNotebookDB(updatedNb);
      set((s) => ({
        recordings: s.recordings.filter((r) => r.id !== id),
        notebooks: s.notebooks.map((n) => (n.id === nb.id ? updatedNb : n)),
      }));
    } else {
      set((s) => ({ recordings: s.recordings.filter((r) => r.id !== id) }));
    }
  },

  addCustomSticker: async (name, dataUrl) => {
    const sticker: CustomSticker = {
      id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      dataUrl,
      createdAt: Date.now(),
    };
    await saveStickerDB(sticker);
    set((s) => ({ customStickers: [...s.customStickers, sticker] }));
  },

  deleteCustomSticker: async (id) => {
    await deleteStickerDB(id);
    set((s) => ({ customStickers: s.customStickers.filter((st) => st.id !== id) }));
  },
}));

export async function getBlobCached(id: string): Promise<Blob | undefined> {
  return getBlobDB(id);
}
