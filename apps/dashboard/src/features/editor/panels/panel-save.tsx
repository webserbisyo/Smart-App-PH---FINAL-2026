import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRightIcon, CircleAlertIcon } from 'lucide-react';
import { editorWords, errorWords, type EditorSection } from '@smartapp/core';
import { ApiRequestError, errorCodeOf } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import {
  AsyncButton,
  useAsyncAction,
  type AsyncStatus,
} from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { useOnlineStatus } from '@/app/use-online-status';
import { PanelBody } from './panel-body.js';

const W = editorWords.save;

/** Saves a part that goes live by itself (T208): one toast either way, and the server's words per box. */
export function usePanelSave(part: EditorSection) {
  const { status, run } = useAsyncAction();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const save = async (task: () => Promise<unknown>): Promise<boolean> => {
    setFieldErrors({});
    try {
      await run(task);
      notify({ title: W.live(editorWords.sections[part]), tone: 'success' });
      return true;
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && err.apiError.fieldErrors)
        setFieldErrors(err.apiError.fieldErrors);
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
      return false;
    }
  };
  return { status, save, fieldErrors };
}

/** The blue button at the bottom of a part with its own Save; alone on a phone it takes the whole width. */
export function PanelSaveButton({
  status,
  disabled,
  wide = false,
  onSave,
  children,
}: {
  status: AsyncStatus;
  disabled: boolean;
  wide?: boolean;
  onSave: () => void;
  children: string;
}) {
  const online = useOnlineStatus();
  return (
    <AsyncButton
      className={cn('ml-auto h-11 rounded-xl px-4 font-semibold', wide && 'h-12 flex-1')}
      status={status}
      busyLabel={W.saving}
      doneLabel={W.saved}
      disabled={disabled || !online}
      onClick={onSave}
    >
      {children}
    </AsyncButton>
  );
}

/** The rest of a part that stays in its own page: a quiet blue link, never the way to do the main thing. */
export function MoreLink({
  to,
  children,
}: {
  to:
    | '/settings/hours'
    | '/settings/shop'
    | '/members/stamp-card'
    | '/catalog/categories'
    | '/catalog';
  children: string;
}) {
  return (
    <Link
      to={to}
      className="-mx-1 inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg px-1 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {children}
      <ArrowUpRightIcon className="size-4 shrink-0" aria-hidden />
    </Link>
  );
}

/** While a part's own saved values load, or when they could not. */
export function PanelWaiting({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <PanelBody>
      {failed ? (
        <Notice tone="error" icon={<CircleAlertIcon className="size-4" />}>
          <span className="flex flex-col items-start gap-2">
            {W.loadError}
            <Button variant="outline" className="h-11 md:h-9" onClick={onRetry}>
              {W.tryAgain}
            </Button>
          </span>
        </Notice>
      ) : (
        <div className="flex flex-col gap-4" aria-hidden>
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      )}
    </PanelBody>
  );
}
