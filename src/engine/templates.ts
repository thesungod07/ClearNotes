import type { PaperColor, PaperTemplateType, TapePattern } from '../types/models';

export const PAPER_COLOR_PALETTE: Record<
  PaperColor,
  { bg: string; line: string; accent: string; margin: string; label: string; isDark: boolean }
> = {
  white: {
    bg: '#FFFFFF',
    line: '#E2E8F0',
    accent: '#94A3B8',
    margin: '#FDA4AF',
    label: 'Pure White',
    isDark: false,
  },
  cream: {
    bg: '#FAF6EB',
    line: '#E6DEC8',
    accent: '#B5A888',
    margin: '#E5989B',
    label: 'Warm Cream',
    isDark: false,
  },
  yellow: {
    bg: '#FEF9C3',
    line: '#E6D98A',
    accent: '#C4B15C',
    margin: '#F87171',
    label: 'Legal Pad',
    isDark: false,
  },
  dark: {
    bg: '#1F2024',
    line: '#32343A',
    accent: '#52555E',
    margin: '#8B4557',
    label: 'Charcoal',
    isDark: true,
  },
  midnight: {
    bg: '#0F172A',
    line: '#1E293B',
    accent: '#475569',
    margin: '#7F3F57',
    label: 'Midnight',
    isDark: true,
  },
};

export const TEMPLATE_LABELS: { id: PaperTemplateType; label: string }[] = [
  { id: 'blank', label: 'Blank' },
  { id: 'lined', label: 'Lined (College)' },
  { id: 'wide-ruled', label: 'Wide Ruled' },
  { id: 'grid', label: 'Grid / Graph' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'cornell', label: 'Cornell Notes' },
  { id: 'weekly', label: 'Weekly Planner' },
  { id: 'checklist', label: 'To-Do Checklist' },
  { id: 'music', label: 'Music Staff' },
];

export function renderPaperTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: PaperTemplateType,
  paperColor: PaperColor,
  spacing = 28,
): void {
  const palette = PAPER_COLOR_PALETTE[paperColor] ?? PAPER_COLOR_PALETTE.white;
  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const s = Math.max(14, spacing);
  ctx.strokeStyle = palette.line;
  ctx.fillStyle = palette.accent;
  ctx.lineWidth = 1;

  switch (template) {
    case 'blank':
      break;

    case 'lined':
    case 'wide-ruled': {
      const step = template === 'wide-ruled' ? s * 1.35 : s;
      const topMargin = 86;
      const leftMargin = 88;
      ctx.beginPath();
      for (let y = topMargin; y < height - 36; y += step) {
        ctx.moveTo(28, y);
        ctx.lineTo(width - 28, y);
      }
      ctx.stroke();

      // Margin vertical line
      ctx.strokeStyle = palette.margin;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(leftMargin, 0);
      ctx.lineTo(leftMargin, height);
      ctx.stroke();
      break;
    }

    case 'grid': {
      ctx.beginPath();
      for (let x = s; x < width; x += s) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = s; y < height; y += s) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      break;
    }

    case 'dotted': {
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = palette.isDark ? 0.45 : 0.6;
      for (let y = s; y < height - 10; y += s) {
        for (let x = s; x < width - 10; x += s) {
          ctx.beginPath();
          ctx.arc(x, y, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'cornell': {
      const headerY = 104;
      const cueX = Math.round(width * 0.28);
      const summaryY = Math.round(height * 0.8);

      // Lined body
      ctx.beginPath();
      for (let y = headerY + s; y < summaryY; y += s) {
        ctx.moveTo(cueX, y);
        ctx.lineTo(width - 28, y);
      }
      ctx.stroke();

      // Structural lines
      ctx.strokeStyle = palette.margin;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(28, headerY);
      ctx.lineTo(width - 28, headerY);
      ctx.moveTo(cueX, headerY);
      ctx.lineTo(cueX, summaryY);
      ctx.moveTo(28, summaryY);
      ctx.lineTo(width - 28, summaryY);
      ctx.stroke();

      // Subtle section labels
      ctx.fillStyle = palette.accent;
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('CUES / QUESTIONS', 34, headerY + 20);
      ctx.fillText('NOTES', cueX + 14, headerY + 20);
      ctx.fillText('SUMMARY', 34, summaryY + 20);
      break;
    }

    case 'weekly': {
      const margin = 36;
      const headerH = 92;
      const colW = (width - margin * 2) / 2;
      const rowH = (height - headerH - margin) / 4;
      const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY', 'GOALS & NOTES'];

      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.2;
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, sans-serif';
      for (let i = 0; i < 8; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const bx = margin + col * colW + (col === 1 ? 8 : 0);
        const by = headerH + row * rowH + 6;
        const bw = colW - 8;
        const bh = rowH - 12;
        ctx.strokeStyle = palette.line;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = palette.accent;
        ctx.fillText(days[i], bx + 12, by + 20);
        ctx.beginPath();
        ctx.moveTo(bx + 10, by + 28);
        ctx.lineTo(bx + bw - 10, by + 28);
        ctx.stroke();
      }
      break;
    }

    case 'checklist': {
      const startY = 88;
      const boxSize = 15;
      for (let y = startY; y < height - 40; y += s * 1.25) {
        ctx.strokeStyle = palette.accent;
        ctx.strokeRect(46, y - boxSize + 2, boxSize, boxSize);
        ctx.strokeStyle = palette.line;
        ctx.beginPath();
        ctx.moveTo(74, y + 3);
        ctx.lineTo(width - 36, y + 3);
        ctx.stroke();
      }
      break;
    }

    case 'music': {
      const staffGap = 9;
      const groupGap = 96;
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.7;
      for (let baseY = 96; baseY < height - 80; baseY += groupGap) {
        ctx.beginPath();
        for (let line = 0; line < 5; line++) {
          const y = baseY + line * staffGap;
          ctx.moveTo(42, y);
          ctx.lineTo(width - 42, y);
        }
        ctx.stroke();
      }
      break;
    }
  }

  ctx.restore();
}

export interface CoverPreset {
  styleId: string;
  name: string;
  primaryColor: string;
  accentColor: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  { styleId: 'sage-botanical', name: 'Sage Botanical', primaryColor: '#4A6B5D', accentColor: '#A3C1AD' },
  { styleId: 'academic-navy', name: 'Academic Navy', primaryColor: '#1E3A5F', accentColor: '#93C5FD' },
  { styleId: 'terracotta', name: 'Terracotta Arch', primaryColor: '#B85D43', accentColor: '#F3C6B4' },
  { styleId: 'lavender-dot', name: 'Lavender Mist', primaryColor: '#6D597A', accentColor: '#DDD6FE' },
  { styleId: 'midnight-gold', name: 'Midnight Gold', primaryColor: '#18181B', accentColor: '#FBBF24' },
  { styleId: 'linen-cream', name: 'Linen Editorial', primaryColor: '#D6CFC2', accentColor: '#78716C' },
  { styleId: 'ocean-wave', name: 'Ocean Breeze', primaryColor: '#0E7490', accentColor: '#A5F3FC' },
  { styleId: 'blossom-pink', name: 'Blossom Rose', primaryColor: '#BE4B6E', accentColor: '#FBCFE8' },
  { styleId: 'kraft-studio', name: 'Kraft Journal', primaryColor: '#9C7A54', accentColor: '#F5E6CA' },
  { styleId: 'emerald-pro', name: 'Forest Green', primaryColor: '#14532D', accentColor: '#86EFAC' },
];

export interface StickerPreset {
  id: string;
  name: string;
  category: string;
  svg: string;
}

export const BUILTIN_STICKERS: StickerPreset[] = [
  {
    id: 'stk-star',
    name: 'Gold Star',
    category: 'Study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><polygon points="40,6 50,28 74,30 56,46 61,70 40,58 19,70 24,46 6,30 30,28" fill="#FACC15" stroke="#CA8A04" stroke-width="3" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'stk-check',
    name: 'Done Badge',
    category: 'Study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="#22C55E"/><path d="M24 41 L35 52 L57 29" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'stk-important',
    name: 'Important!',
    category: 'Study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 52"><rect x="3" y="3" width="134" height="46" rx="14" fill="#FEE2E2" stroke="#EF4444" stroke-width="3"/><text x="70" y="33" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="18" fill="#B91C1C">IMPORTANT</text></svg>`,
  },
  {
    id: 'stk-exam',
    name: 'Exam Tip',
    category: 'Study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 52"><rect x="3" y="3" width="124" height="46" rx="14" fill="#FEF3C7" stroke="#F59E0B" stroke-width="3"/><text x="65" y="33" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="18" fill="#B45309">EXAM TIP</text></svg>`,
  },
  {
    id: 'stk-question',
    name: 'Question',
    category: 'Study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" fill="#DBEAFE" stroke="#3B82F6" stroke-width="3"/><text x="40" y="54" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="42" fill="#1D4ED8">?</text></svg>`,
  },
  {
    id: 'stk-bulb',
    name: 'Idea Bulb',
    category: 'Study',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="34" r="22" fill="#FEF08A" stroke="#EAB308" stroke-width="3"/><rect x="31" y="54" width="18" height="12" rx="4" fill="#CBD5E1" stroke="#64748B" stroke-width="2"/><path d="M40 22 L40 42 M33 31 L47 31" stroke="#CA8A04" stroke-width="3" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'stk-arrow-curved',
    name: 'Curved Arrow',
    category: 'Callouts',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70"><path d="M12 52 Q 42 10 84 26" fill="none" stroke="#EF4444" stroke-width="5" stroke-linecap="round"/><path d="M72 14 L87 27 L68 34" fill="none" stroke="#EF4444" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'stk-ribbon',
    name: 'Bookmark Flag',
    category: 'Callouts',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 80"><path d="M12 6 H48 V72 L30 56 L12 72 Z" fill="#8B5CF6" stroke="#6D28D9" stroke-width="3" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'stk-sticky-note',
    name: 'Mini Note',
    category: 'Planner',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect x="8" y="10" width="74" height="72" rx="6" fill="#FEF08A" stroke="#EAB308" stroke-width="2"/><rect x="28" y="4" width="34" height="12" rx="3" fill="#93C5FD" opacity="0.85"/></svg>`,
  },
  {
    id: 'stk-heart',
    name: 'Heart',
    category: 'Aesthetic',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><path d="M40 68 C40 68 10 49 10 27 C10 16 19 9 29 9 C35 9 38 13 40 17 C42 13 45 9 51 9 C61 9 70 16 70 27 C70 49 40 68 40 68 Z" fill="#FB7185" stroke="#E11D48" stroke-width="3"/></svg>`,
  },
  {
    id: 'stk-sparkle',
    name: 'Sparkles',
    category: 'Aesthetic',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><path d="M34 10 L40 28 L58 34 L40 40 L34 58 L28 40 L10 34 L28 28 Z" fill="#A78BFA"/><path d="M60 48 L63 56 L71 59 L63 62 L60 70 L57 62 L49 59 L57 56 Z" fill="#F472B6"/></svg>`,
  },
  {
    id: 'stk-clock',
    name: 'Study Timer',
    category: 'Planner',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><circle cx="40" cy="42" r="28" fill="#F1F5F9" stroke="#334155" stroke-width="4"/><path d="M40 42 L40 24 M40 42 L54 42" stroke="#EF4444" stroke-width="4" stroke-linecap="round"/><rect x="33" y="6" width="14" height="6" rx="2" fill="#334155"/></svg>`,
  },
];

export const WASHI_PATTERNS: { id: string; name: string; bg: string; accent: string; style: 'stripes' | 'dots' | 'grid' | 'solid' }[] = [
  { id: 'sage-stripes', name: 'Sage Stripes', bg: '#A3C1AD', accent: '#6B9080', style: 'stripes' },
  { id: 'sky-dots', name: 'Sky Polka', bg: '#BAE6FD', accent: '#38BDF8', style: 'dots' },
  { id: 'blush-grid', name: 'Blush Gingham', bg: '#FBCFE8', accent: '#F472B6', style: 'grid' },
  { id: 'butter-stripes', name: 'Butter Cream', bg: '#FEF08A', accent: '#EAB308', style: 'stripes' },
  { id: 'lavender-dots', name: 'Lavender', bg: '#DDD6FE', accent: '#A78BFA', style: 'dots' },
  { id: 'kraft-tape', name: 'Kraft Paper', bg: '#D6B88D', accent: '#B0895A', style: 'solid' },
];

export function renderWashiToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  patternId = 'sage-stripes',
): void {
  const preset = WASHI_PATTERNS.find((p) => p.id === patternId) ?? WASHI_PATTERNS[0];
  ctx.fillStyle = preset.bg;
  ctx.fillRect(0, 0, w, h);

  if (preset.style === 'stripes') {
    ctx.strokeStyle = preset.accent;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.45;
    for (let x = -h; x < w + h; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.stroke();
    }
  } else if (preset.style === 'dots') {
    ctx.fillStyle = preset.accent;
    ctx.globalAlpha = 0.55;
    for (let x = 10; x < w; x += 16) {
      for (let y = 8; y < h; y += 14) {
        ctx.beginPath();
        ctx.arc(x + (y % 28 === 8 ? 0 : 8), y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (preset.style === 'grid') {
    ctx.strokeStyle = preset.accent;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.35;
    for (let x = 0; x < w; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }
}

export function renderTapeToCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rotation: number,
  pattern: TapePattern,
  color: string,
  revealed: boolean,
): void {
  ctx.save();
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (rotation) {
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.translate(-cx, -cy);
  }

  if (revealed) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
    return;
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();

  ctx.clip();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';

  if (pattern === 'striped') {
    ctx.lineWidth = 5;
    for (let sx = x - h; sx < x + w + h; sx += 16) {
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + h, y + h);
      ctx.stroke();
    }
  } else if (pattern === 'dotted') {
    for (let dx = x + 10; dx < x + w; dx += 16) {
      for (let dy = y + 9; dy < y + h; dy += 14) {
        ctx.beginPath();
        ctx.arc(dx, dy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = 'rgba(15,23,42,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}
