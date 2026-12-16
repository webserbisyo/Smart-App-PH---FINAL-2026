import type { FormEvent, ReactNode } from 'react';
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
}

/**
 * The pinned bottom row of a scrolling ResponsiveDialog (Save), inside the form it submits. The body drops
 * its bottom padding when it holds one, so the row sits flush on the sheet's edge with nothing showing
 * under it; the sheet itself keeps the phone's safe area.
 */
export function ResponsiveDialogFooter({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="responsive-dialog-footer"
      className="sticky bottom-0 z-10 -mx-4 mt-6 border-t bg-popover px-4 py-3 sm:-mx-6 sm:px-6"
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
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  scroll = false,
}: ResponsiveDialogProps) {
  const formFactor = useFormFactor();

  if (scroll) {
    // A thin scrollbar for a mouse (T77). No fade here: the sticky footer sits inside the scroll.
    const body = (
      <div
        onSubmit={keepSubmitInside}
        className="scrollbar-fine min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-6 has-data-[slot=responsive-dialog-footer]:pb-0 sm:px-6"
      >
        {children}
      </div>
    );
    if (formFactor === 'phone') {
      return (
        <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
          <DrawerContent className="max-h-vh-92 overflow-hidden pb-safe">
            <RootMark mark="sheet" />
            <DrawerHeader className="pb-3">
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
        <DialogContent className="flex max-h-vh-85 flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b px-6 pt-5 pb-4">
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
        <DrawerContent className="max-h-vh-85 overflow-y-auto pb-safe">
          <RootMark mark="sheet" />
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            {description ? <DrawerDescription>{description}</DrawerDescription> : null}
          </DrawerHeader>
          <div onSubmit={keepSubmitInside} className="px-4 pb-4">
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
