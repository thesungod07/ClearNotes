import { useRef, useState } from 'react';
import {
  Eraser,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Lasso,
  MessageSquarePlus,
  PenTool,
  Plus,
  Shapes,
  Sparkles,
  Sticker,
  Type,
  EyeOff,
  X,
} from 'lucide-react';
import { BUILTIN_STICKERS, WASHI_PATTERNS } from '../../engine/templates';
import { saveBlobDB } from '../../storage/db';
import { useAppStore } from '../../store/useAppStore';
import type { ActiveTool, PenToolType, ShapeKind, TapePattern } from '../../types/models';

const PEN_COLORS = ['#1A1A1C', '#1D4ED8', '#DC2626', '#16A34A', '#9333EA', '#EA580C', '#FFFFFF'];
const HIGHLIGHTER_COLORS = ['#FACC15', '#34D399', '#60A5FA', '#F472B6', '#FB923C', '#C084FC'];
const TAPE_COLORS = ['#93C5FD', '#FCA5A5', '#86EFAC', '#FDE047', '#D8B4FE', '#D6B88D'];

interface ToolbarProps {
  activeNotebookId: string;
  activePageId: string | null;
  onBulkTape?: (revealed: boolean) => void;
}

export function Toolbar({ activeNotebookId, activePageId, onBulkTape }: ToolbarProps) {
  const {
    activeTool,
    penType,
    penColor,
    penSize,
    penOpacity,
    highlighterColor,
    highlighterSize,
    highlighterStraight,
    eraserMode,
    eraserSize,
    eraserHighlighterOnly,
    lassoMode,
    shapeKind,
    shapeColor,
    shapeFill,
    shapeWidth,
    shapeDashed,
    tapePattern,
    tapeColor,
    laserMode,
    laserColor,
    favorites,
    customStickers,
    settings,
    setActiveTool,
    setToolProps,
    applyFavoritePreset,
    addFavoritePreset,
    removeFavoritePreset,
    addElement,
    addCustomSticker,
  } = useAppStore();

  const [openPopover, setOpenPopover] = useState<ActiveTool | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const stickerInputRef = useRef<HTMLInputElement>(null);

  const handleSelectTool = (tool: ActiveTool) => {
    if (activeTool === tool) {
      setOpenPopover((p) => (p === tool ? null : tool));
    } else {
      setActiveTool(tool);
      if (['pen', 'highlighter', 'eraser', 'lasso', 'shape', 'tape', 'sticker', 'laser'].includes(tool)) {
        setOpenPopover(tool);
      } else {
        setOpenPopover(null);
      }
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activePageId) return;
    const blobId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await saveBlobDB(blobId, file);

    // Measure image dimensions cleanly
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await new Promise((res) => {
      img.onload = res;
      img.onerror = res;
    });
    const ratio = img.width > 0 && img.height > 0 ? img.height / img.width : 0.75;
    URL.revokeObjectURL(url);

    const w = 260;
    const h = Math.round(w * ratio);
    addElement(activeNotebookId, activePageId, {
      id: `el_${Date.now()}`,
      type: 'image',
      kind: 'image',
      x: 180,
      y: 220,
      width: w,
      height: h,
      rotation: 0,
      blobId,
      opacity: 1,
    });
    setOpenPopover(null);
    e.target.value = '';
  };

  const handleCustomStickerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await addCustomSticker(file.name.replace(/\.[^.]+$/, ''), reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const insertSticker = (svg: string) => {
    if (!activePageId) return;
    addElement(activeNotebookId, activePageId, {
      id: `el_${Date.now()}`,
      type: 'image',
      kind: 'sticker',
      x: 240,
      y: 260,
      width: 110,
      height: 110,
      rotation: 0,
      stickerSvg: svg,
      opacity: 1,
    });
    setOpenPopover(null);
  };

  const insertWashi = (washiId: string) => {
    if (!activePageId) return;
    addElement(activeNotebookId, activePageId, {
      id: `el_${Date.now()}`,
      type: 'image',
      kind: 'washi',
      x: 200,
      y: 240,
      width: 240,
      height: 32,
      rotation: 0,
      washiPattern: washiId,
      opacity: 0.92,
    });
    setOpenPopover(null);
  };

  const tools: { id: ActiveTool; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'hand', label: 'Read / Pan', icon: Hand },
    { id: 'pen', label: 'Pen', icon: PenTool },
    { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
    { id: 'eraser', label: 'Eraser', icon: Eraser },
    { id: 'lasso', label: 'Lasso', icon: Lasso },
    { id: 'shape', label: 'Shapes', icon: Shapes },
    { id: 'tape', label: 'Study Tape', icon: EyeOff },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'comment', label: 'Comment', icon: MessageSquarePlus },
    { id: 'sticker', label: 'Stickers & Media', icon: Sticker },
    { id: 'laser', label: 'Laser', icon: Sparkles },
  ];

  const favPos = settings.favoritesBarPosition;

  return (
    <>
      {/* Main Centered Tool Bar */}
      <div className="relative z-30 flex justify-center px-3 pt-2">
        <div className="frosted-bar flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl px-2 py-1.5">
          {tools.map((t) => {
            const Icon = t.icon;
            const isActive = activeTool === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleSelectTool(t.id)}
                title={t.label}
                className={`flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t.id === 'pen' && (
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/60"
                    style={{ backgroundColor: penColor }}
                  />
                )}
                {t.id === 'highlighter' && (
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                    style={{ backgroundColor: highlighterColor }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tool Popover */}
        {openPopover && (
          <div className="frosted-bar absolute top-full z-40 mt-2 w-80 max-w-[92vw] rounded-2xl bg-[var(--bg-surface-solid)] p-3.5 text-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                {tools.find((t) => t.id === openPopover)?.label} Options
              </span>
              <button
                onClick={() => setOpenPopover(null)}
                className="rounded-full p-1 hover:bg-[var(--bg-muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {openPopover === 'pen' && (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {(['ballpoint', 'fountain', 'brush', 'pencil'] as Exclude<PenToolType, 'highlighter'>[]).map(
                    (pt) => (
                      <button
                        key={pt}
                        onClick={() => setToolProps({ penType: pt })}
                        className={`rounded-lg py-1.5 text-xs font-medium capitalize ${
                          penType === pt
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-app)]'
                        }`}
                      >
                        {pt}
                      </button>
                    ),
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setToolProps({ penColor: c })}
                      className={`h-7 w-7 rounded-full border-2 ${
                        penColor === c ? 'scale-110 border-[var(--accent)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={penColor}
                    onChange={(e) => setToolProps({ penColor: e.target.value })}
                    className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
                    title="Custom color"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Stroke Size</span>
                    <span>{penSize.toFixed(1)}px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={18}
                    step={0.5}
                    value={penSize}
                    onChange={(e) => setToolProps({ penSize: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <button
                  onClick={() =>
                    addFavoritePreset({
                      tool: penType,
                      color: penColor,
                      size: penSize,
                      opacity: penOpacity,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-app)] py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Pin to Favorites Bar
                </button>
              </div>
            )}

            {openPopover === 'highlighter' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {HIGHLIGHTER_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setToolProps({ highlighterColor: c })}
                      className={`h-7 w-7 rounded-full border-2 ${
                        highlighterColor === c ? 'scale-110 border-[var(--accent)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={highlighterColor}
                    onChange={(e) => setToolProps({ highlighterColor: e.target.value })}
                    className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Width</span>
                    <span>{highlighterSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={44}
                    step={2}
                    value={highlighterSize}
                    onChange={(e) => setToolProps({ highlighterSize: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <span>Auto Straight Line</span>
                  <input
                    type="checkbox"
                    checked={highlighterStraight}
                    onChange={(e) => setToolProps({ highlighterStraight: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>
                <button
                  onClick={() =>
                    addFavoritePreset({
                      tool: 'highlighter',
                      color: highlighterColor,
                      size: highlighterSize,
                      opacity: 0.38,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-app)] py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Pin to Favorites Bar
                </button>
              </div>
            )}

            {openPopover === 'eraser' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setToolProps({ eraserMode: 'partial' })}
                    className={`rounded-xl py-2 text-xs font-medium ${
                      eraserMode === 'partial'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-app)]'
                    }`}
                  >
                    Precision Eraser
                  </button>
                  <button
                    onClick={() => setToolProps({ eraserMode: 'stroke' })}
                    className={`rounded-xl py-2 text-xs font-medium ${
                      eraserMode === 'stroke'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-app)]'
                    }`}
                  >
                    Whole Stroke
                  </button>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Eraser Size</span>
                    <span>{eraserSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={48}
                    step={2}
                    value={eraserSize}
                    onChange={(e) => setToolProps({ eraserSize: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <span>Erase Highlighter Only</span>
                  <input
                    type="checkbox"
                    checked={eraserHighlighterOnly}
                    onChange={(e) => setToolProps({ eraserHighlighterOnly: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>
              </div>
            )}

            {openPopover === 'lasso' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setToolProps({ lassoMode: 'freehand' })}
                    className={`rounded-xl py-2 text-xs font-medium ${
                      lassoMode === 'freehand'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-app)]'
                    }`}
                  >
                    Freehand Loop
                  </button>
                  <button
                    onClick={() => setToolProps({ lassoMode: 'rect' })}
                    className={`rounded-xl py-2 text-xs font-medium ${
                      lassoMode === 'rect'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-app)]'
                    }`}
                  >
                    Rectangle Box
                  </button>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Circle strokes, shapes, text, images, or tape to move, resize, recolor, or copy.
                </p>
              </div>
            )}

            {openPopover === 'shape' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['line', 'Line'],
                      ['arrow', 'Arrow'],
                      ['rect', 'Rect'],
                      ['rounded-rect', 'Rounded'],
                      ['ellipse', 'Circle'],
                      ['triangle', 'Triangle'],
                      ['diamond', 'Diamond'],
                      ['star', 'Star'],
                      ['axes', 'Axes'],
                    ] as [ShapeKind, string][]
                  ).map(([kind, lbl]) => (
                    <button
                      key={kind}
                      onClick={() => setToolProps({ shapeKind: kind })}
                      className={`rounded-lg py-1.5 text-xs font-medium ${
                        shapeKind === kind
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'bg-[var(--bg-app)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {PEN_COLORS.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      onClick={() => setToolProps({ shapeColor: c })}
                      className={`h-6 w-6 rounded-full border-2 ${
                        shapeColor === c ? 'scale-110 border-[var(--accent)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>Fill Shape</span>
                  <select
                    value={shapeFill}
                    onChange={(e) => setToolProps({ shapeFill: e.target.value })}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1"
                  >
                    <option value="transparent">No Fill</option>
                    <option value="rgba(59, 130, 246, 0.14)">Soft Blue</option>
                    <option value="rgba(250, 204, 21, 0.2)">Soft Yellow</option>
                    <option value="rgba(34, 197, 94, 0.15)">Soft Green</option>
                    <option value="rgba(239, 68, 68, 0.14)">Soft Red</option>
                  </select>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>Dashed Border</span>
                  <input
                    type="checkbox"
                    checked={shapeDashed}
                    onChange={(e) => setToolProps({ shapeDashed: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>Border Width</span>
                    <span>{shapeWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={shapeWidth}
                    onChange={(e) => setToolProps({ shapeWidth: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>
            )}

            {openPopover === 'tape' && (
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-secondary)]">
                  Drag across answers to mask them. Tap any tape in Read/Tape mode to reveal!
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['striped', 'dotted', 'pastel'] as TapePattern[]).map((pat) => (
                    <button
                      key={pat}
                      onClick={() => setToolProps({ tapePattern: pat })}
                      className={`rounded-lg py-1.5 text-xs font-medium capitalize ${
                        tapePattern === pat
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'bg-[var(--bg-app)]'
                      }`}
                    >
                      {pat}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {TAPE_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setToolProps({ tapeColor: c })}
                      className={`h-7 w-7 rounded-full border-2 ${
                        tapeColor === c ? 'scale-110 border-[var(--accent)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                {onBulkTape && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      onClick={() => onBulkTape(false)}
                      className="rounded-xl bg-[var(--bg-app)] py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                    >
                      Cover All
                    </button>
                    <button
                      onClick={() => onBulkTape(true)}
                      className="rounded-xl bg-[var(--bg-app)] py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                    >
                      Reveal All
                    </button>
                  </div>
                )}
              </div>
            )}

            {openPopover === 'sticker' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <button
                    onClick={() => imgInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2 text-xs font-semibold text-white"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Insert Photo
                  </button>
                  <button
                    onClick={() => stickerInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-app)] py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Sticker
                  </button>
                </div>
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <input
                  ref={stickerInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCustomStickerUpload}
                  className="hidden"
                />

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    Washi Tape Strips
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {WASHI_PATTERNS.map((w) => (
                      <button
                        key={w.id}
                        onClick={() => insertWashi(w.id)}
                        className="h-6 rounded-md border border-black/10 text-[10px] font-semibold text-slate-800"
                        style={{ backgroundColor: w.bg }}
                        title={w.name}
                      >
                        {w.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    Stickers
                  </div>
                  <div className="grid max-h-40 grid-cols-4 gap-2 overflow-y-auto">
                    {BUILTIN_STICKERS.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => insertSticker(s.svg)}
                        className="flex h-12 items-center justify-center rounded-xl bg-[var(--bg-app)] p-1.5 hover:bg-[var(--bg-muted)]"
                        title={s.name}
                        dangerouslySetInnerHTML={{ __html: s.svg }}
                      />
                    ))}
                    {customStickers.map((cs) => (
                      <button
                        key={cs.id}
                        onClick={() => {
                          if (!activePageId) return;
                          addElement(activeNotebookId, activePageId, {
                            id: `el_${Date.now()}`,
                            type: 'image',
                            kind: 'sticker',
                            x: 240,
                            y: 260,
                            width: 110,
                            height: 110,
                            rotation: 0,
                            stickerSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="${cs.dataUrl}" width="100" height="100" /></svg>`,
                            opacity: 1,
                          });
                          setOpenPopover(null);
                        }}
                        className="flex h-12 items-center justify-center rounded-xl bg-[var(--bg-app)] p-1 hover:bg-[var(--bg-muted)]"
                      >
                        <img src={cs.dataUrl} alt={cs.name} className="max-h-full max-w-full object-contain" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {openPopover === 'laser' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setToolProps({ laserMode: 'trail' })}
                    className={`rounded-xl py-2 text-xs font-medium ${
                      laserMode === 'trail'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-app)]'
                    }`}
                  >
                    Fading Trail
                  </button>
                  <button
                    onClick={() => setToolProps({ laserMode: 'dot' })}
                    className={`rounded-xl py-2 text-xs font-medium ${
                      laserMode === 'dot'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-app)]'
                    }`}
                  >
                    Laser Dot
                  </button>
                </div>
                <div className="flex gap-2">
                  {['#EF4444', '#3B82F6', '#22C55E', '#A855F7'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setToolProps({ laserColor: c })}
                      className={`h-7 w-7 rounded-full border-2 ${
                        laserColor === c ? 'scale-110 border-[var(--accent)]' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Favorites Bar */}
      {favPos !== 'hidden' && favorites.length > 0 && (
        <div
          className={`frosted-bar fixed z-20 flex gap-1.5 rounded-2xl p-1.5 ${
            favPos === 'left'
              ? 'top-1/2 left-3 -translate-y-1/2 flex-col'
              : favPos === 'right'
                ? 'top-1/2 right-3 -translate-y-1/2 flex-col'
                : 'bottom-4 left-1/2 -translate-x-1/2 flex-row'
          }`}
        >
          {favorites.map((fav) => {
            const isSelected =
              (fav.tool === 'highlighter' &&
                activeTool === 'highlighter' &&
                highlighterColor === fav.color) ||
              (fav.tool !== 'highlighter' &&
                activeTool === 'pen' &&
                penType === fav.tool &&
                penColor === fav.color &&
                penSize === fav.size);
            return (
              <div key={fav.id} className="group relative">
                <button
                  onClick={() => applyFavoritePreset(fav)}
                  title={`${fav.tool} (${fav.size}px)`}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    isSelected ? 'bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]' : 'hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  <span
                    className="rounded-full border border-black/15 shadow-xs"
                    style={{
                      backgroundColor: fav.color,
                      width: fav.tool === 'highlighter' ? 18 : Math.min(18, Math.max(8, fav.size * 1.4)),
                      height: fav.tool === 'highlighter' ? 10 : Math.min(18, Math.max(8, fav.size * 1.4)),
                      opacity: fav.tool === 'highlighter' ? 0.75 : 1,
                    }}
                  />
                </button>
                <button
                  onClick={() => removeFavoritePreset(fav.id)}
                  className="absolute -top-1 -right-1 hidden h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] text-white group-hover:flex"
                  title="Remove favorite"
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
