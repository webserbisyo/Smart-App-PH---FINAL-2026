import { cn } from '@smartapp/ui/lib/utils';
import { Picture } from './picture';

const SIZES = {
  'land-laptop': { width: 1280, height: 800 },
  'land-phone': { width: 540, height: 1174 },
} as const;

/** A real screen that stands still, whole, in its device frame. */
export function Screen({
  file,
  alt,
  frame,
  className,
}: {
  file: string;
  alt: string;
  frame: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <figure className={cn('land-device', frame, className)}>
      <div data-frame>
        <div data-screen>
          <Picture file={file} alt={alt} {...SIZES[frame]} />
        </div>
      </div>
    </figure>
  );
}
