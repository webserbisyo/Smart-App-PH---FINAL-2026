import * as React from 'react';
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { billingWords, settingsWords, supportWords, type Plan } from '@smartapp/core';
import { useMarkPlanChatSeen, usePlan, useSendPlanNote, useSendPlanPhoto } from '@smartapp/data';
import { Badge } from '@smartapp/ui/components/badge';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import { Drawer, DrawerContent, DrawerTitle } from '@smartapp/ui/components/drawer';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { RootMark } from '@smartapp/ui/hooks/use-root-mark';
import { cssVars } from '@smartapp/ui/lib/css-vars';
import { cn } from 'cn';
import { billingPreview } from '@/app/billing-preview';
import {
  BillingChat,
  BillingComposer,
  rememberBillingPhoto,
  type OutboxLine,
  type SendPhotoInput,
} from '@/app/billing-thread';

const W = billingWords;

function SmartAppLogo({ className }: { className?: string }) {
  return (
    <img
      src="/brand/smartappph-mark-gradient.webp"
      alt=""
      className={cn('size-10 shrink-0 rounded-full bg-muted object-contain p-1.5', className)}
    />
  );
}

/**
 * The Billing chat on the Plan page (T107, T203): beside the plan from top to bottom on a laptop, in a card on a
 * tablet. A phone shows the newest line and opens the chat full screen, because a scroll box inside a scrolling
 * page traps the thumb and the keyboard covers the box.
 */
export function PlanChat({
  plan,
  helping,
  look,
  startOpen = false,
}: {
  plan: Plan;
  helping: boolean;
  look: 'docked' | 'card' | 'row';
  startOpen?: boolean;
}) {
  const [open, setOpen] = React.useState(startOpen);
  const [outbox, setOutbox] = React.useState<OutboxLine[]>([]);
  const sendNote = useSendPlanNote();
  const sendPhoto = useSendPlanPhoto();
  const markSeen = useMarkPlanChatSeen();
  const refetch = usePlan().refetch;
  const seenAsked = React.useRef(false);

  // Ask again shortly after a send, so "Sent" turns into "Seen".
  const waiting = plan.thread.some((m) => m.from === 'owner' && m.seenAt === null);
  React.useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => void refetch(), 9_000);
    return () => clearTimeout(timer);
  }, [waiting, plan.thread, refetch]);

  // One line on its way: shown at once, gone when the server has it, kept with Try again if it fails.
  const track = (
    line: Omit<OutboxLine, 'state' | 'retry' | 'id' | 'at'>,
    run: () => Promise<unknown>,
  ) => {
    const lineId = `out-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const attempt = async (): Promise<void> => {
      setOutbox((list) => list.map((o) => (o.id === lineId ? { ...o, state: 'sending' } : o)));
      try {
        await run();
        setOutbox((list) => list.filter((o) => o.id !== lineId));
      } catch (err) {
        setOutbox((list) => list.map((o) => (o.id === lineId ? { ...o, state: 'failed' } : o)));
        throw err;
      }
    };
    setOutbox((list) => [
      ...list,
      {
        ...line,
        id: lineId,
        at: new Date().toISOString(),
        state: 'sending',
        retry: () => void attempt().catch(() => undefined),
      },
    ]);
    return attempt();
  };

  const onSeen = () => {
    if (seenAsked.current || helping) return;
    seenAsked.current = true;
    markSeen.mutate(undefined, { onSettled: () => (seenAsked.current = false) });
  };
  const chat = (
    <BillingChat
      thread={plan.thread}
      payments={plan.history}
      viewer="owner"
      ownerName={W.you}
      outbox={outbox}
      composer={
        <BillingComposer
          lockedLine={helping ? supportWords.locked : undefined}
          onSend={(text) => track({ kind: 'note', text }, () => sendNote.mutateAsync({ text }))}
          onSendPhoto={({ photoPath, reference, preview }: SendPhotoInput) => {
            rememberBillingPhoto(photoPath, preview);
            return track({ kind: 'photo', preview, reference }, () =>
              sendPhoto.mutateAsync({ photoPath, reference }),
            );
          }}
        />
      }
      onSeen={onSeen}
      className="min-h-0 flex-1 px-3 pb-3"
    />
  );

  if (look !== 'row')
    return (
      <Card
        className={cn('gap-0 py-0', look === 'docked' ? 'min-h-0 flex-1' : 'h-160 max-h-vh-80')}
      >
        <div className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
          <SmartAppLogo />
          <div className="flex min-w-0 flex-col">
            <h3 className="text-base font-extrabold">{W.smartApp}</h3>
            <p className="text-sm text-muted-foreground">{settingsWords.plan.chatLine}</p>
          </div>
        </div>
        {chat}
      </Card>
    );

  const unread = plan.thread.filter(
    (m) => m.from !== 'owner' && m.from !== 'system' && m.seenAt === null,
  ).length;
  const newest = plan.thread[plan.thread.length - 1];
  return (
    <>
      <Card className="shrink-0 py-0">
        <Item
          render={<button type="button" onClick={() => setOpen(true)} />}
          className="min-h-16 flex-nowrap gap-3 px-4 py-3 text-left hover:bg-muted/60"
        >
          <ItemMedia>
            <SmartAppLogo />
          </ItemMedia>
          <ItemContent className="min-w-0 gap-0">
            <ItemTitle className="font-extrabold">{W.smartApp}</ItemTitle>
            <ItemDescription
              className={cn('line-clamp-1', unread > 0 && 'font-semibold text-foreground')}
            >
              {billingPreview(newest, plan.history)}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            {unread > 0 ? (
              <Badge className="bg-primary-soft font-bold text-primary tabular-nums">
                {W.newCount(unread)}
              </Badge>
            ) : null}
            <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          </ItemActions>
        </Item>
      </Card>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent
          className="pt-safe pb-safe"
          style={cssVars({ '--drawer-height': '100dvh', '--drawer-content-max-height': '100dvh' })}
        >
          <RootMark mark="sheet" />
          <div className="flex shrink-0 items-center gap-3 border-b px-2 py-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={W.closeChat}
              onClick={() => setOpen(false)}
            >
              <ChevronDownIcon />
            </Button>
            <SmartAppLogo className="size-8 p-1" />
            <DrawerTitle className="text-base font-semibold">{W.smartApp}</DrawerTitle>
          </div>
          {open ? chat : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}
