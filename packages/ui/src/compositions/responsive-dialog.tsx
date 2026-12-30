import type { FormEvent, ReactNode } from 'react';
import { cn } from 'cn';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@smartapp/ui/components/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@smartapp/ui/components/drawer';
import { useFormFactor } from '../hooks/use-form-factor';
import { RootMark } from '../hooks/use-root-mark';

export interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | undefined;
  children: ReactNode;
  // The body scrolls inside the sheet, so the corners stay round; end it with ResponsiveDialogFooter.
  scroll?: boolean | undefined;
  // With `scroll`: the content runs edge to edge under no title bar (a photo on top, T206). The title is only
  // read out, and the content brings its own close button.
  bleed?: boolean | undefined;
  // With `scroll`, on phones: the sheet covers the screen, for a very short one (the Editor's preview, T206).
  full?: boolean | undefined;
}

/**
 * The pinned bottom row of a scrolling ResponsiveDialog (Save), inside the form it submits. The body drops
 * its bottom padding when it holds one, so the row sits flush on the sheet's edge with nothing showing
 * under it; the sheet itself keeps the phone's safe area. What scrolls under it fades out just above it, so
 * it always shows when more is below. At the end the fade covers only the empty gap over the row.
 */
export function ResponsiveDialogFooter({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="responsive-dialog-footer"
      className="pointer-events-auto sticky bottom-0 z-10 -mx-4 mt-6 bg-popover px-4 pt-1 pb-3 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-linear-to-t before:from-popover before:to-transparent sm:-mx-6 sm:px-6"
    >
      {children}
    </div>
  );
}

// A sheet opened from inside another form (a variant sheet in the item editor) renders in a portal, but
// React still sends its submit event up to that outer form. Stopping it here means a sheet's Save only
// ever saves the sheet.
function keepSubmitInside(event: FormEvent) {
  event.stopPropagation();
}

// Overlays: Dialog on tablet and desktop, bottom Drawer on phone, same content.
// On phones only the body scrolls, and the sheet itself is clipped, never hidden: the installed drawer paints a
// spare strip under its edge, and a box that can scroll would let a finger or the keyboard move up to it, an
// empty band under the last button (T230).
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  scroll = false,
  bleed = false,
  full = false,
}: ResponsiveDialogProps) {
  const formFactor = useFormFactor();

  if (scroll) {
    // The sticky footer sits inside the scroll and brings its own fade.
    const body = (
      <div
        onSubmit={keepSubmitInside}
        className={cn(
          'scrollbar-fine min-h-0 flex-1 overflow-y-auto overscroll-contain',
          !bleed && 'px-4 pt-4 pb-6 has-data-[slot=responsive-dialog-footer]:pb-0 sm:px-6',
        )}
      >
        {children}
      </div>
    );
    if (formFactor === 'phone') {
      return (
        <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle={!full}>
          <DrawerContent
            className={cn(
              'overflow-clip pb-safe',
              full ? 'h-dvh max-h-dvh rounded-none' : 'max-h-vh-92',
              // The drag handle sits on the photo instead of above it.
              bleed &&
                '*:data-[slot=drawer-swipe-handle]:absolute *:data-[slot=drawer-swipe-handle]:inset-x-0 *:data-[slot=drawer-swipe-handle]:z-20 *:data-[slot=drawer-swipe-handle]:after:bg-on-scrim/80',
            )}
          >
            <RootMark mark="sheet" />
            <DrawerHeader className={cn(bleed ? 'sr-only' : 'pb-3')}>
              <DrawerTitle>{title}</DrawerTitle>
              {description ? <DrawerDescription>{description}</DrawerDescription> : null}
            </DrawerHeader>
            {body}
          </DrawerContent>
        </Drawer>
      );
    }
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={!bleed}
          className="flex max-h-vh-85 flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-lg"
        >
          <DialogHeader className={cn(bleed ? 'sr-only' : 'shrink-0 border-b px-6 pt-5 pb-4')}>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {body}
        </DialogContent>
      </Dialog>
    );
  }

  if (formFactor === 'phone') {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent className="max-h-vh-85 overflow-clip pb-safe">
          <RootMark mark="sheet" />
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            {description ? <DrawerDescription>{description}</DrawerDescription> : null}
          </DrawerHeader>
          <div
            onSubmit={keepSubmitInside}
            className="-mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4"
          >
            {children}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-vh-85 overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <div onSubmit={keepSubmitInside} className="contents">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
