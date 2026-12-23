import * as React from 'react';
import { createPortal } from 'react-dom';
import { useBlocker } from '@tanstack/react-router';
import { CircleCheckIcon, EyeIcon, PencilLineIcon, WifiOffIcon } from 'lucide-react';
import { errorWords, settingsWords, type ErrorCode, type OwnerSettings } from '@smartapp/core';
import { ApiRequestError, errorCodeOf, useOwnerSettings } from '@smartapp/data';
import { ActionBar, ActionBarSelection } from '@smartapp/ui/components/action-bar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@smartapp/ui/components/card';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Switch } from '@smartapp/ui/components/switch';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { PageHead } from '@/app/shell/page-bar';
import { cn } from 'cn';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { useDockClearance } from '@/app/use-dock-clearance';
import { useOnlineStatus } from '@/app/use-online-status';
import { SaveSlot } from './save-slot.js';
import { sectionOf, type SettingsSectionId } from './sections.js';

const W = settingsWords;

/**
 * One settings section: the offline notice, the form, and on wide laptops a "Customers see" preview beside
 * it (decision T64). `aside` holds cards that stand under the preview there and under the form on smaller
 * screens (T204). A page with neither says in one line what lives here.
 */
export function SettingsPage({
  id,
  children,
  preview,
  previewNote,
  aside,
}: {
  id: SettingsSectionId;
  children: React.ReactNode;
  preview?: React.ReactNode;
  // One line under the preview, e.g. "Changes as you pick on the left."
  previewNote?: string | undefined;
  aside?: React.ReactNode;
}) {
  const section = sectionOf(id);
  const online = useOnlineStatus();
  const laptop = useFormFactor() === 'desktop';
  const beside = preview !== undefined || aside !== undefined;
  return (
    <div className="flex min-h-full flex-col pb-32 md:pb-24">
      {laptop ? null : <PageHead title={section.label} />}
      <main
        className={cn(
          'flex w-full flex-1 flex-col gap-4 px-4 pt-3 md:px-6',
          beside ? 'max-w-7xl' : 'max-w-3xl',
        )}
      >
        {beside ? null : <p className="text-sm text-muted-foreground">{section.line}</p>}
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />}>
            {W.offline}
          </Notice>
        ) : null}
        {beside ? (
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:gap-5">
            <div className="flex min-w-0 flex-1 flex-col gap-4">{children}</div>
            <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-3 xl:w-80 xl:shrink-0 2xl:w-88">
              {preview ? (
                <aside aria-label={W.customersSee} className="hidden flex-col gap-2.5 xl:flex">
                  <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                    <EyeIcon className="size-4" aria-hidden />
                    {W.customersSee}
                  </p>
                  {preview}
                  {previewNote ? (
                    <p className="text-sm text-muted-foreground">{previewNote}</p>
                  ) : null}
                </aside>
              ) : null}
              {aside}
            </div>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}

/** A titled group of 5 to 7 fields (docs/ux.md). */
export function SettingsCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('gap-4', className)}>
      <CardHeader>
        <CardTitle className="text-base font-bold">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      {children ? <CardContent className="flex flex-col gap-5">{children}</CardContent> : null}
    </Card>
  );
}

/** A label, a help line and a switch on one row. */
export function SwitchRow({
  id,
  label,
  help,
  checked,
  onCheckedChange,
  disabled,
  icon,
  brandIcon = false,
  action,
}: {
  id: string;
  label: string;
  help?: string | undefined;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean | undefined;
  icon?: React.ReactNode;
  // A brand mark (GCash, Maya: T156) sits on white in both themes, as the brands ask.
  brandIcon?: boolean | undefined;
  // A button before the switch (Payments' Edit, T194).
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      {icon ? (
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4',
            brandIcon
              ? 'bg-brand-chip ring-1 ring-brand-chip-edge'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {icon}
        </span>
      ) : null}
      <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {help ? <span className="text-xs text-muted-foreground">{help}</span> : null}
      </label>
      {action}
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-3 md:px-6" aria-busy>
      <Skeleton className="h-4 w-2/3 max-w-md" />
      <Skeleton className="h-48 w-full max-w-3xl rounded-xl" />
      <Skeleton className="h-36 w-full max-w-3xl rounded-xl" />
    </div>
  );
}

/** Loads the Settings read once; each section renders from it, or shows the skeleton or Try again. */
export function WithSettings({
  children,
}: {
  children: (settings: OwnerSettings) => React.ReactNode;
}) {
  const query = useOwnerSettings();
  if (query.isPending) return <SettingsSkeleton />;
  if (query.isError || !query.data)
    return (
      <PageError
        title={W.errorTitle}
        message={errorWords(errorCodeOf(query.error))}
        retryLabel={W.tryAgain}
        onRetry={() => void query.refetch()}
      />
    );
  return <>{children(query.data)}</>;
}

/** A draft of one section, compared with what was saved. */
export function useDraft<T>(saved: T) {
  const [draft, setDraft] = React.useState<T>(saved);
  const savedKey = JSON.stringify(saved);
  const [base, setBase] = React.useState(savedKey);
  // A new saved value (after Save, or a refetch) starts a fresh draft.
  if (base !== savedKey) {
    setBase(savedKey);
    setDraft(saved);
  }
  const dirty = JSON.stringify(draft) !== savedKey;
  return { draft, setDraft, dirty, reset: () => setDraft(saved) };
}

export interface SectionSave {
  status: ReturnType<typeof useAsyncAction>['status'];
  fieldErrors: Record<string, string[]>;
  errorCode: ErrorCode | null;
  save: (run: () => Promise<unknown>) => Promise<boolean>;
  clear: () => void;
}

/** Runs one Save: the spinner and check, the toast, and the server's field errors. */
export function useSectionSave(sectionLabel: string): SectionSave {
  const action = useAsyncAction();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [errorCode, setErrorCode] = React.useState<ErrorCode | null>(null);
  return {
    status: action.status,
    fieldErrors,
    errorCode,
    clear: () => {
      setFieldErrors({});
      setErrorCode(null);
    },
    save: async (run) => {
      setFieldErrors({});
      setErrorCode(null);
      try {
        await action.run(run);
        notify({ title: W.savedToast(sectionLabel), tone: 'success' });
        return true;
      } catch (err) {
        if (err instanceof ApiRequestError && err.apiError.fieldErrors)
          setFieldErrors(err.apiError.fieldErrors);
        const code = errorCodeOf(err);
        setErrorCode(code);
        notify({ title: errorWords(code), tone: 'error' });
        return false;
      }
    },
  };
}

/**
 * The Save bar (DiceUI Action Bar, like the Stamp card) and the leave guard: it shows while there are
 * changes, sits above the phone dock, and asks before the owner leaves with unsaved changes.
 */
export function SaveBar({
  dirty,
  valid,
  status,
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  valid: boolean;
  status: SectionSave['status'];
  onSave: () => void;
  onDiscard: () => void;
}) {
  const online = useOnlineStatus();
  const dockClearance = useDockClearance();
  // The bar stays up while the check shows after a save.
  const open = dirty || status === 'success' || status === 'loading';
  const slot = React.use(SaveSlot);
  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: () => dirty,
    withResolver: true,
  });

  return (
    <>
      {slot ? createPortal(<SaveState dirty={dirty} />, slot) : null}
      <ActionBar
        open={open}
        onOpenChange={() => undefined}
        side="bottom"
        sideOffset={dockClearance}
        className="w-11/12 max-w-xl items-center gap-2 border-border/80 bg-card px-3 py-2 text-card-foreground shadow-xl"
      >
        <ActionBarSelection className="border-0 px-0 font-semibold whitespace-nowrap">
          {online ? W.unsaved : W.offlineSave}
        </ActionBarSelection>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            className="h-11 md:h-9"
            disabled={!dirty || status === 'loading'}
            onClick={onDiscard}
          >
            {W.discard}
          </Button>
          <AsyncButton
            status={status}
            busyLabel={W.saving}
            doneLabel={W.saved}
            disabled={!dirty || !valid || !online}
            className="h-11 font-semibold md:h-9"
            onClick={onSave}
          >
            {W.save}
          </AsyncButton>
        </div>
      </ActionBar>
      <AlertDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(next) => {
          if (!next && blocker.status === 'blocked') blocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.leaveTitle}</AlertDialogTitle>
            <AlertDialogDescription>{W.leaveBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>{W.keepEditing}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => blocker.proceed?.()}>
              {W.leave}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Beside the section's name on a laptop (T194): what is on the page is saved, or it is not yet. */
function SaveState({ dirty }: { dirty: boolean }) {
  return (
    <p
      className={cn(
        'flex items-center gap-1.5 text-sm font-semibold [&_svg]:size-4',
        dirty ? 'text-warning-text' : 'text-success-text',
      )}
    >
      {dirty ? <PencilLineIcon aria-hidden /> : <CircleCheckIcon aria-hidden />}
      {dirty ? W.unsaved : W.saved}
    </p>
  );
}

/** A field error from the server, worded by the screen (never the message text). */
export function serverError(
  fieldErrors: Record<string, string[]>,
  key: string,
  word: string,
): string | undefined {
  return fieldErrors[key]?.length ? word : undefined;
}
