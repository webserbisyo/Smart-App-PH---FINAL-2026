import { cn } from '@smartapp/ui/lib/utils';
import { mediaUrl } from '../media';

export interface PictureProps {
  /** File name in public/landing, without its ending. */
  file: string;
  alt: string;
  width: number;
  height: number;
  /** How wide it shows, for the wide screens that also come in a 640 px size. */
  sizes?: string;
  /** `first` is the first screen's main picture, `early` its second; everything else loads late. */
  load?: 'first' | 'early' | 'late';
  className?: string;
}

/** A ready-made AVIF with its WebP behind it (`landing:media` makes them); loads late unless it comes first. */
export function Picture({
  file,
  alt,
  width,
  height,
  sizes = '(min-width: 768px) 60vw, 80vw',
  load = 'late',
  className,
}: PictureProps) {
  const url = mediaUrl(file);
  return (
    <picture className="contents">
      {/* Hidden: a <source> would take a place of its own in a flex row or a grid. */}
      <source
        className="hidden"
        type="image/avif"
        srcSet={width >= 1200 ? `${url}-640.avif 640w, ${url}.avif ${width}w` : `${url}.avif`}
        sizes={width >= 1200 ? sizes : undefined}
      />
      <img
        src={`${url}.webp`}
        alt={alt}
        width={width}
        height={height}
        loading={load === 'late' ? 'lazy' : 'eager'}
        fetchPriority={load === 'first' ? 'high' : undefined}
        decoding="async"
        draggable={false}
        className={cn('max-w-full', className)}
      />
    </picture>
  );
}
