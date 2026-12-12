import type { NotebookCover } from '../../types/models';

interface CoverArtProps {
  cover: NotebookCover;
  title: string;
  isPdf?: boolean;
  isInfinite?: boolean;
  className?: string;
}

export function CoverArt({ cover, title, isPdf, isInfinite, className = '' }: CoverArtProps) {
  const isLightCover = cover.styleId === 'linen-cream' || cover.styleId === 'kraft-studio';
  const titleColor = isLightCover ? '#1E293B' : '#FFFFFF';

  return (
    <div
      className={`relative overflow-hidden rounded-r-xl rounded-l-md shadow-md select-none ${className}`}
      style={{
        backgroundColor: cover.primaryColor,
        aspectRatio: '3 / 4',
      }}
    >
      {/* Book spine shading */}
      <div
        className="absolute inset-y-0 left-0 w-3.5 opacity-25"
        style={{
          background: 'linear-gradient(90deg, rgba(0,0,0,0.55) 0%, rgba(255,255,255,0.25) 60%, transparent 100%)',
        }}
      />

      {/* Decorative cover motif */}
      <div
        className="absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-25"
        style={{ backgroundColor: cover.accentColor }}
      />
      <div
        className="absolute bottom-4 right-3 h-2.5 w-14 rounded-full opacity-40"
        style={{ backgroundColor: cover.accentColor }}
      />

      {/* Horizontal accent band */}
      <div
        className="absolute inset-x-0 top-1/4 h-1.5 opacity-60"
        style={{ backgroundColor: cover.accentColor }}
      />

      {/* Title label */}
      {cover.showTitle && (
        <div className="relative z-10 flex h-full flex-col justify-between p-4 pl-5">
          <div className="flex items-center gap-1.5">
            {isPdf && (
              <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                PDF
              </span>
            )}
            {isInfinite && (
              <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                ∞ Canvas
              </span>
            )}
          </div>
          <div
            className="line-clamp-3 rounded-lg bg-black/10 px-2.5 py-2 text-sm font-semibold leading-snug backdrop-blur-[2px]"
            style={{ color: titleColor }}
          >
            {title}
          </div>
          <div className="h-2" />
        </div>
      )}
    </div>
  );
}
