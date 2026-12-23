'use client';

import type { ReactNode } from 'react';
import { PencilIcon } from 'lucide-react';
import { editorPreviewWords, type EditorSection } from '@smartapp/core';
import { useCoverDrag } from '@smartapp/ui/hooks/use-cover-drag';
import { cn } from '@smartapp/ui/lib/utils';

/**
 * One part of the shop in the Editor's preview: a blue outline when the owner points at it or edits it, its
 * name in a tag with a pencil, and a small Example tag while it shows example content (T166). A tap is caught
 * by the preview page, which tells the Editor (decision T72). The cover fills its frame to the edge, so its
 * outline and tags sit inside it.
 */
export function PreviewPart({
  section,
  selected,
  hovered,
  example,
  cover = null,
  onCover,
  children,
}: {
  section: EditorSection;
  selected: boolean;
  hovered: boolean;
  example: boolean;
  /** Where the cover photo sits while the owner can drag it, else null. */
  cover?: number | null | undefined;
  onCover: (y: number) => void;
  children: ReactNode;
}) {
  const inside = section === 'cover';
  const { handlers } = useCoverDrag({ y: cover ?? 0, onMove: onCover });
  return (
    <div
      {...(cover === null ? {} : handlers)}
      data-editor-section={section}
      data-selected={selected ? '' : undefined}
      data-hovered={hovered ? '' : undefined}
      className={cn(
        'group/part relative cursor-pointer outline-3 outline-transparent transition-colors duration-base data-hovered:outline-info/50 data-selected:outline-info motion-reduce:transition-none hover-hover:hover:outline-info/50',
        inside ? '-outline-offset-3' : 'scroll-mt-20 rounded-2xl outline-offset-4',
        cover !== null && 'cursor-grab touch-none',
      )}
    >
      {children}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute z-20 hidden items-center gap-1 rounded-full bg-info px-2.5 py-1 text-xs font-semibold text-info-foreground shadow-sm group-data-hovered/part:flex group-data-selected/part:flex',
          inside ? 'top-3 left-3' : '-top-4 left-3',
        )}
      >
        <PencilIcon className="size-3" />
        {editorPreviewWords.sections[section]}
      </span>
      {example ? (
        <span className="pointer-events-none absolute -top-2 right-3 z-20 rounded-full bg-foreground/85 px-2 py-0.5 text-xs font-medium text-background shadow-sm">
          {editorPreviewWords.example}
        </span>
      ) : null}
    </div>
  );
}
