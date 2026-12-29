import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { AskFlow, type AskFlowProps } from '@/app/asks/ask-flow';

/** The question about this order in its own window: for a cancel, for change, and one that was closed and opened again. */
export function AskDialog({
  open,
  title,
  askId,
  ...flow
}: Omit<AskFlowProps, 'askId'> & {
  open: boolean;
  title: string;
  // Kept while the window slides away.
  askId: string | null;
}) {
  return (
    <ResponsiveDialog
      open={open && askId !== null}
      onOpenChange={(o) => (o ? undefined : flow.onClose())}
      title={title}
      scroll
    >
      {askId ? <AskFlow key={askId} askId={askId} {...flow} /> : null}
    </ResponsiveDialog>
  );
}
