import { useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Copy,
  FilePlus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { PAPER_COLOR_PALETTE, TEMPLATE_LABELS } from '../../engine/templates';
import { useAppStore } from '../../store/useAppStore';
import type { Notebook, PaperColor, PaperTemplateType, PdfOutlineItem } from '../../types/models';

interface PageSidebarProps {
  notebook: Notebook;
  currentPageIndex: number;
  onJumpToPage: (index: number) => void;
  onClose: () => void;
}

export function PageSidebar({
  notebook,
  currentPageIndex,
  onJumpToPage,
  onClose,
}: PageSidebarProps) {
  const {
    addPage,
    duplicatePage,
    deletePage,
    movePage,
    rotatePage,
    toggleBookmarkPage,
    updatePageTemplate,
  } = useAppStore();

  const [tab, setTab] = useState<'pages' | 'outline' | 'bookmarks'>('pages');
  const activePage = notebook.pages[currentPageIndex];

  const bookmarkedPages = notebook.pages
    .map((p, idx) => ({ page: p, idx }))
    .filter((entry) => entry.page.bookmarked);

  const renderOutlineTree = (items: PdfOutlineItem[], depth = 0) =>
    items.map((item, idx) => (
      <div key={`${item.title}_${idx}`}>
        <button
          onClick={() => onJumpToPage(item.pageIndex)}
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className="flex w-full items-center justify-between rounded-lg py-2 pr-2 text-left text-xs hover:bg-[var(--bg-muted)]"
        >
          <span className="truncate font-medium">{item.title}</span>
          <span className="ml-2 shrink-0 text-[var(--text-tertiary)]">p.{item.pageIndex + 1}</span>
        </button>
        {item.children.length > 0 && renderOutlineTree(item.children, depth + 1)}
      </div>
    ));

  return (
    <aside className="frosted-bar flex h-full w-72 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="flex gap-1 rounded-xl bg-[var(--bg-app)] p-1 text-xs font-medium">
          <button
            onClick={() => setTab('pages')}
            className={`rounded-lg px-2.5 py-1 ${
              tab === 'pages' ? 'bg-[var(--bg-surface-solid)] shadow-xs' : 'text-[var(--text-secondary)]'
            }`}
          >
            Pages ({notebook.pages.length})
          </button>
          {notebook.pdfOutline && notebook.pdfOutline.length > 0 && (
            <button
              onClick={() => setTab('outline')}
              className={`rounded-lg px-2.5 py-1 ${
                tab === 'outline' ? 'bg-[var(--bg-surface-solid)] shadow-xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              Outline
            </button>
          )}
          <button
            onClick={() => setTab('bookmarks')}
            className={`rounded-lg px-2.5 py-1 ${
              tab === 'bookmarks' ? 'bg-[var(--bg-surface-solid)] shadow-xs' : 'text-[var(--text-secondary)]'
            }`}
          >
            Saved
          </button>
        </div>
        <button onClick={onClose} className="rounded-full p-1 hover:bg-[var(--bg-muted)]">
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === 'pages' && (
        <>
          {/* Current Page Template Bar */}
          {activePage && !notebook.pdfBlobId && (
            <div className="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 text-xs">
              <div className="font-semibold text-[var(--text-secondary)]">
                Page {currentPageIndex + 1} Template
              </div>
              <div className="flex gap-2">
                <select
                  value={activePage.template}
                  onChange={(e) =>
                    updatePageTemplate(
                      notebook.id,
                      currentPageIndex,
                      e.target.value as PaperTemplateType,
                      activePage.paperColor,
                      activePage.spacing,
                    )
                  }
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2 py-1"
                >
                  {TEMPLATE_LABELS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  {(Object.keys(PAPER_COLOR_PALETTE) as PaperColor[]).map((pc) => (
                    <button
                      key={pc}
                      onClick={() =>
                        updatePageTemplate(
                          notebook.id,
                          currentPageIndex,
                          activePage.template,
                          pc,
                          activePage.spacing,
                        )
                      }
                      className={`h-5 w-5 rounded-full border ${
                        activePage.paperColor === pc ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: PAPER_COLOR_PALETTE[pc].bg }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {notebook.pages.map((p, idx) => {
              const active = idx === currentPageIndex;
              const palette = PAPER_COLOR_PALETTE[p.paperColor] ?? PAPER_COLOR_PALETTE.white;
              return (
                <div
                  key={p.id}
                  onClick={() => onJumpToPage(idx)}
                  className={`group flex cursor-pointer items-center gap-3 rounded-xl border p-2 transition ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  <div
                    className="flex h-16 w-12 shrink-0 items-center justify-center rounded-md border border-black/10 text-xs font-semibold shadow-2xs"
                    style={{
                      backgroundColor: palette.bg,
                      color: palette.isDark ? '#E2E8F0' : '#475569',
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span>Page {idx + 1}</span>
                      {p.bookmarked && <Bookmark className="h-3 w-3 fill-amber-400 text-amber-500" />}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {p.elements.length} items • {p.template}
                    </div>
                    <div className="mt-1 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => toggleBookmarkPage(notebook.id, idx)}
                        className="rounded p-1 hover:bg-black/10"
                        title="Bookmark page"
                      >
                        <Bookmark className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => duplicatePage(notebook.id, idx)}
                        className="rounded p-1 hover:bg-black/10"
                        title="Duplicate page"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => rotatePage(notebook.id, idx)}
                        className="rounded p-1 hover:bg-black/10"
                        title="Rotate 90°"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                      {idx > 0 && (
                        <button
                          onClick={() => movePage(notebook.id, idx, idx - 1)}
                          className="rounded p-1 hover:bg-black/10"
                          title="Move up"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                      )}
                      {idx < notebook.pages.length - 1 && (
                        <button
                          onClick={() => movePage(notebook.id, idx, idx + 1)}
                          className="rounded p-1 hover:bg-black/10"
                          title="Move down"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                      )}
                      {notebook.pages.length > 1 && (
                        <button
                          onClick={() => deletePage(notebook.id, idx)}
                          className="rounded p-1 text-red-500 hover:bg-red-500/10"
                          title="Delete page"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[var(--border-subtle)] p-3">
            <button
              onClick={() => addPage(notebook.id, currentPageIndex)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2 text-xs font-semibold text-white"
            >
              <FilePlus className="h-4 w-4" /> Add Page After Current
            </button>
          </div>
        </>
      )}

      {tab === 'outline' && (
        <div className="flex-1 overflow-y-auto p-2">
          {notebook.pdfOutline && notebook.pdfOutline.length > 0 ? (
            renderOutlineTree(notebook.pdfOutline)
          ) : (
            <p className="p-4 text-center text-xs text-[var(--text-secondary)]">
              No PDF table of contents found.
            </p>
          )}
        </div>
      )}

      {tab === 'bookmarks' && (
        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {bookmarkedPages.length === 0 ? (
            <p className="p-4 text-center text-xs text-[var(--text-secondary)]">
              Tap the bookmark icon on any page to save quick links here.
            </p>
          ) : (
            bookmarkedPages.map(({ page, idx }) => (
              <button
                key={page.id}
                onClick={() => onJumpToPage(idx)}
                className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2.5 text-left text-xs hover:bg-[var(--bg-muted)]"
              >
                <span className="font-semibold">{page.bookmarkTitle || `Page ${idx + 1}`}</span>
                <span className="text-[var(--accent)]">p.{idx + 1}</span>
              </button>
            ))
          )}
        </div>
      )}
    </aside>
  );
}
