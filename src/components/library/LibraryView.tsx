import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  FileUp,
  Folder as FolderIcon,
  FolderPlus,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Star,
  Trash2,
  Copy,
  Edit3,
  Download,
  FolderInput,
  Columns2,
} from 'lucide-react';
import { searchLibrary } from '../../storage/db';
import { exportNotebookToPdf } from '../../engine/pdfExport';
import { getBlobCached, useAppStore } from '../../store/useAppStore';
import type { Notebook } from '../../types/models';
import { CoverArt } from './CoverArt';
import { CreateNotebookModal } from './CreateNotebookModal';
import { SettingsModal } from '../editor/SettingsModal';

export function LibraryView() {
  const {
    folders,
    notebooks,
    recordings,
    selectedFolderId,
    libraryView,
    searchQuery,
    sortBy,
    setSelectedFolderId,
    setLibraryView,
    setSearchQuery,
    setSortBy,
    createFolder,
    deleteFolder,
    importPdfNotebook,
    openNotebook,
    toggleSplitView,
    renameNotebook,
    toggleFavoriteNotebook,
    moveNotebookToFolder,
    duplicateNotebook,
    trashNotebook,
    restoreNotebook,
    permanentlyDeleteNotebook,
  } = useAppStore();

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [createOpen, setCreateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuNotebookId, setMenuNotebookId] = useState<string | null>(null);
  const [moveTargetNb, setMoveTargetNb] = useState<Notebook | null>(null);
  const [importingPdf, setImportingPdf] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [addingFolder, setAddingFolder] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const searchHits = useMemo(
    () => searchLibrary(searchQuery, folders, notebooks, recordings),
    [searchQuery, folders, notebooks, recordings],
  );

  const visibleNotebooks = useMemo(() => {
    let list = notebooks.filter((nb) => {
      if (libraryView === 'trash') return nb.isTrashed;
      if (nb.isTrashed) return false;
      if (libraryView === 'favorites') return nb.isFavorite;
      if (libraryView === 'recent') return true;
      if (selectedFolderId !== null) return nb.folderId === selectedFolderId;
      return true;
    });

    if (searchQuery.trim()) {
      const matchedIds = new Set(searchHits.map((h) => h.notebookId));
      list = list.filter((nb) => matchedIds.has(nb.id));
    }

    list = [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return b.createdAt - a.createdAt;
      return b.updatedAt - a.updatedAt;
    });

    if (libraryView === 'recent') {
      list = list.slice(0, 12);
    }
    return list;
  }, [notebooks, libraryView, selectedFolderId, searchQuery, searchHits, sortBy]);

  const handleImportPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingPdf(true);
    try {
      const nb = await importPdfNotebook(file, selectedFolderId);
      openNotebook(nb.id, 0);
    } catch (err) {
      alert(`Failed to import PDF: ${(err as Error).message}`);
    } finally {
      setImportingPdf(false);
      e.target.value = '';
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName.trim(), null);
    setNewFolderName('');
    setAddingFolder(false);
  };

  const handleExportPdf = async (nb: Notebook) => {
    const bytes = await exportNotebookToPdf(nb, getBlobCached);
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${nb.title}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentHeading =
    libraryView === 'favorites'
      ? 'Favorites'
      : libraryView === 'recent'
        ? 'Recent Notes'
        : libraryView === 'trash'
          ? 'Trash'
          : selectedFolderId
            ? folders.find((f) => f.id === selectedFolderId)?.name ?? 'Folder'
            : 'All Notes';

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Left Sidebar */}
      <aside className="safe-top safe-bottom flex w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3.5">
        <div className="mb-5 flex items-center justify-between px-1.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">ClearNotes</h1>
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Free • Local • Ad-Free
              </span>
            </div>
          </div>
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-[var(--bg-muted)]"
            title="Settings & Backup"
          >
            <Settings className="h-4 w-4 text-[var(--text-secondary)]" />
          </button>
        </div>

        {/* Primary Library Nav */}
        <nav className="space-y-1">
          {[
            { id: 'all', label: 'All Notes', icon: BookOpen, active: libraryView === 'all' && !selectedFolderId },
            { id: 'favorites', label: 'Favorites', icon: Star, active: libraryView === 'favorites' },
            { id: 'recent', label: 'Recent', icon: Clock, active: libraryView === 'recent' },
            { id: 'trash', label: 'Trash', icon: Trash2, active: libraryView === 'trash' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setLibraryView(item.id as 'all' | 'favorites' | 'recent' | 'trash')}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  item.active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Folders */}
        <div className="mt-6 flex items-center justify-between px-2">
          <span className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            Folders
          </span>
          <button
            onClick={() => setAddingFolder((v) => !v)}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-muted)]"
            title="New Folder"
          >
            <FolderPlus className="h-4 w-4 text-[var(--text-secondary)]" />
          </button>
        </div>

        {addingFolder && (
          <form onSubmit={handleCreateFolder} className="mt-2 flex gap-1.5 px-1">
            <input
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white"
            >
              Add
            </button>
          </form>
        )}

        <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
          {folders.map((folder) => {
            const active = libraryView === 'all' && selectedFolderId === folder.id;
            const count = notebooks.filter((n) => !n.isTrashed && n.folderId === folder.id).length;
            return (
              <div
                key={folder.id}
                className={`group flex items-center justify-between rounded-xl px-3 py-2 text-sm transition ${
                  active
                    ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                    : 'hover:bg-[var(--bg-muted)]'
                }`}
              >
                <button
                  onClick={() => setSelectedFolderId(folder.id)}
                  className="flex flex-1 items-center gap-2.5 truncate text-left"
                >
                  <FolderIcon className="h-4 w-4 shrink-0" style={{ color: folder.color }} />
                  <span className="truncate">{folder.name}</span>
                </button>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-[var(--text-tertiary)]">{count}</span>
                  <button
                    onClick={() => deleteFolder(folder.id)}
                    className="hidden h-6 w-6 items-center justify-center rounded text-[var(--text-tertiary)] hover:text-red-500 group-hover:flex"
                    title="Delete folder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={() => setSettingsOpen(true)}
          className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
        >
          <div className="font-semibold text-[var(--text-primary)]">Backup &amp; iPad Install</div>
          <div>100% local IndexedDB storage</div>
        </button>
      </aside>

      {/* Main Content */}
      <main className="safe-top safe-bottom flex flex-1 flex-col overflow-hidden">
        {/* Top Action Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{currentHeading}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {visibleNotebooks.length} {visibleNotebooks.length === 1 ? 'notebook' : 'notebooks'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search */}
            <div className="relative w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes, text, PDF..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] py-2 pr-3 pl-9 text-sm outline-none focus:border-[var(--accent)]"
              />
              {searchQuery.trim() && searchHits.length > 0 && (
                <div className="frosted-bar absolute top-full right-0 left-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl bg-[var(--bg-surface-solid)] p-1.5">
                  {searchHits.map((hit, i) => (
                    <button
                      key={`${hit.notebookId}_${i}`}
                      onClick={() => {
                        setSearchQuery('');
                        openNotebook(hit.notebookId, (hit.pageNumber ?? 1) - 1);
                      }}
                      className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-[var(--bg-muted)]"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="truncate">{hit.notebookTitle}</span>
                        {hit.pageNumber && (
                          <span className="text-[var(--accent)]">p.{hit.pageNumber}</span>
                        )}
                      </div>
                      <span className="line-clamp-1 text-xs text-[var(--text-secondary)]">
                        {hit.snippet}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sort & View */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'created' | 'title')}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm outline-none"
            >
              <option value="updated">Recent Edited</option>
              <option value="created">Date Created</option>
              <option value="title">Title (A-Z)</option>
            </select>

            <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`rounded-lg p-1.5 ${viewMode === 'grid' ? 'bg-[var(--bg-muted)]' : ''}`}
                title="Grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`rounded-lg p-1.5 ${viewMode === 'list' ? 'bg-[var(--bg-muted)]' : ''}`}
                title="List view"
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            {/* Import PDF */}
            <button
              disabled={importingPdf}
              onClick={() => pdfInputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--bg-muted)] disabled:opacity-50"
            >
              <FileUp className="h-4 w-4 text-[var(--accent)]" />
              {importingPdf ? 'Importing...' : 'Import PDF'}
            </button>
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleImportPdf}
              className="hidden"
            />

            {/* New Notebook */}
            <button
              onClick={() => setCreateOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              New Note
            </button>
          </div>
        </header>

        {/* Notebook Shelf */}
        <div
          className="flex-1 overflow-y-auto p-6"
          onClick={() => setMenuNotebookId(null)}
        >
          {visibleNotebooks.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--bg-muted)]">
                <BookOpen className="h-8 w-8 text-[var(--text-tertiary)]" />
              </div>
              <h3 className="text-lg font-semibold">No notebooks here yet</h3>
              <p className="mt-1 max-w-sm text-sm text-[var(--text-secondary)]">
                Create a new notebook with Apple Pencil templates or import any PDF to annotate locally.
              </p>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={() => setCreateOpen(true)}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
                >
                  Create Notebook
                </button>
                <button
                  onClick={() => pdfInputRef.current?.click()}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-2 text-sm font-medium"
                >
                  Import PDF
                </button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {visibleNotebooks.map((nb) => (
                <div key={nb.id} className="group relative flex flex-col">
                  <div
                    onClick={() => !nb.isTrashed && openNotebook(nb.id, 0)}
                    className="relative cursor-pointer transition-transform duration-150 hover:-translate-y-1"
                  >
                    <CoverArt
                      cover={nb.cover}
                      title={nb.title}
                      isPdf={Boolean(nb.pdfBlobId)}
                      isInfinite={nb.mode === 'infinite'}
                    />
                    {!nb.isTrashed && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteNotebook(nb.id);
                        }}
                        className={`absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/25 backdrop-blur-xs transition ${
                          nb.isFavorite ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                        title="Favorite"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            nb.isFavorite ? 'fill-yellow-400 text-yellow-400' : 'text-white'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-start justify-between gap-1 px-0.5">
                    <div
                      onClick={() => !nb.isTrashed && openNotebook(nb.id, 0)}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="truncate text-sm font-semibold">{nb.title}</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {nb.mode === 'infinite'
                          ? 'Infinite Canvas'
                          : `${nb.pages.length} ${nb.pages.length === 1 ? 'page' : 'pages'}`}{' '}
                        • {new Date(nb.updatedAt).toLocaleDateString()}
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuNotebookId(menuNotebookId === nb.id ? null : nb.id);
                      }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-muted)]"
                    >
                      <MoreHorizontal className="h-4 w-4 text-[var(--text-secondary)]" />
                    </button>
                  </div>

                  {menuNotebookId === nb.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="frosted-bar absolute right-0 top-full z-30 mt-1 w-48 rounded-xl bg-[var(--bg-surface-solid)] p-1.5 text-sm"
                    >
                      {nb.isTrashed ? (
                        <>
                          <button
                            onClick={() => {
                              restoreNotebook(nb.id);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                          >
                            <RotateCcw className="h-4 w-4" /> Restore
                          </button>
                          <button
                            onClick={() => {
                              permanentlyDeleteNotebook(nb.id);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" /> Delete Forever
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              const next = prompt('Rename notebook', nb.title);
                              if (next !== null) renameNotebook(nb.id, next);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                          >
                            <Edit3 className="h-4 w-4" /> Rename
                          </button>
                          <button
                            onClick={() => {
                              openNotebook(nb.id, 0);
                              toggleSplitView(nb.id);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                          >
                            <Columns2 className="h-4 w-4" /> Open in Duo Split
                          </button>
                          <button
                            onClick={() => {
                              setMoveTargetNb(nb);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                          >
                            <FolderInput className="h-4 w-4" /> Move to Folder
                          </button>
                          <button
                            onClick={() => {
                              duplicateNotebook(nb.id);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                          >
                            <Copy className="h-4 w-4" /> Duplicate
                          </button>
                          <button
                            onClick={() => {
                              handleExportPdf(nb);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-muted)]"
                          >
                            <Download className="h-4 w-4" /> Export PDF
                          </button>
                          <button
                            onClick={() => {
                              trashNotebook(nb.id);
                              setMenuNotebookId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" /> Move to Trash
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]">
              {visibleNotebooks.map((nb) => (
                <div
                  key={nb.id}
                  onClick={() => !nb.isTrashed && openNotebook(nb.id, 0)}
                  className="flex cursor-pointer items-center justify-between px-4 py-3 hover:bg-[var(--bg-muted)]"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className="h-10 w-8 rounded-md shadow-xs"
                      style={{ backgroundColor: nb.cover.primaryColor }}
                    />
                    <div>
                      <div className="text-sm font-semibold">{nb.title}</div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {nb.mode === 'infinite' ? 'Infinite Canvas' : `${nb.pages.length} pages`} • Updated{' '}
                        {new Date(nb.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {!nb.isTrashed ? (
                      <>
                        <button
                          onClick={() => toggleFavoriteNotebook(nb.id)}
                          className="rounded-lg p-2 hover:bg-[var(--bg-app)]"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              nb.isFavorite ? 'fill-yellow-400 text-yellow-400' : 'text-[var(--text-tertiary)]'
                            }`}
                          />
                        </button>
                        <button
                          onClick={() => handleExportPdf(nb)}
                          className="rounded-lg p-2 hover:bg-[var(--bg-app)]"
                          title="Export PDF"
                        >
                          <Download className="h-4 w-4 text-[var(--text-secondary)]" />
                        </button>
                        <button
                          onClick={() => trashNotebook(nb.id)}
                          className="rounded-lg p-2 hover:bg-red-500/10"
                          title="Move to Trash"
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => restoreNotebook(nb.id)}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-app)]"
                        >
                          Restore
                        </button>
                        <button
                          onClick={() => permanentlyDeleteNotebook(nb.id)}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-500 hover:bg-red-500/10"
                        >
                          Delete Forever
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Move to Folder Modal */}
      {moveTargetNb && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="frosted-bar w-full max-w-sm rounded-2xl bg-[var(--bg-surface-solid)] p-5">
            <h3 className="mb-3 text-base font-semibold">Move &ldquo;{moveTargetNb.title}&rdquo;</h3>
            <div className="space-y-1.5">
              <button
                onClick={() => {
                  moveNotebookToFolder(moveTargetNb.id, null);
                  setMoveTargetNb(null);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-muted)]"
              >
                <BookOpen className="h-4 w-4" /> All Notes (Root)
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    moveNotebookToFolder(moveTargetNb.id, f.id);
                    setMoveTargetNb(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-muted)]"
                >
                  <FolderIcon className="h-4 w-4" style={{ color: f.color }} /> {f.name}
                </button>
              ))}
            </div>
            <button
              onClick={() => setMoveTargetNb(null)}
              className="mt-4 w-full rounded-xl bg-[var(--bg-muted)] py-2 text-sm font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <CreateNotebookModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultFolderId={selectedFolderId}
      />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
