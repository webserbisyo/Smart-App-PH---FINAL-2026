import * as React from 'react';
import {
  MessageCircleIcon,
  MessageSquareTextIcon,
  QrCodeIcon,
  SendIcon,
  Share2Icon,
  type LucideIcon,
} from 'lucide-react';
import { handOverWords, words } from '@smartapp/core';
import { Bubble, BubbleContent } from '@smartapp/ui/components/bubble';
import { Button } from '@smartapp/ui/components/button';
import { QRCode, QRCodeSvg } from '@smartapp/ui/components/qr-code';
import { Spinner } from '@smartapp/ui/components/spinner';
import { TabBar, TabBarItem, Tabs, TabsContent } from '@smartapp/ui/compositions/tab-bar';
import { CopyButton } from '@smartapp/ui/compositions/copy-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useIsMobile } from '@smartapp/ui/hooks/use-mobile';

const W = handOverWords;

/** The new login on top of the window: whose it is, and the PIN that shows only now. */
export function PinToGive({
  face,
  title,
  pin,
  line,
}: {
  face: React.ReactNode;
  title: string;
  pin: string;
  line: string;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-primary-soft p-4">
      <div className="flex items-center gap-4">
        {face}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-sm font-semibold text-muted-foreground">{title}</p>
          <p
            className="flex gap-1.5 text-2xl font-extrabold tabular-nums"
            data-testid="starter-pin"
            data-pin={pin}
          >
            <span className="sr-only">{pin.split('').join(' ')}</span>
            {pin.split('').map((n, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="flex h-12 w-full max-w-11 items-center justify-center rounded-xl border bg-card"
              >
                {n}
              </span>
            ))}
          </p>
        </div>
      </div>
      <p className="text-sm text-balance text-muted-foreground">{line}</p>
    </section>
  );
}

export interface HandOverWay {
  id: string;
  label: string;
  icon: LucideIcon;
  content: React.ReactNode;
}

/** The ways to give a login, one at a time: send the message, let them scan, or any other. */
export function HandOver({
  message,
  // Words of the message that stand out: the PIN and the member code.
  strong = [],
  to,
  phone = null,
  link,
  name,
  note = null,
  problem = null,
  onWay,
  others = [],
  steps = [W.scanFirst, W.thenPin],
  first = 'send',
  more = null,
}: {
  // Null while the link is being made.
  message: string | null;
  strong?: readonly string[];
  to: string;
  phone?: string | null;
  link: string | null;
  name: string;
  note?: string | null;
  // The link could not be made.
  problem?: string | null;
  // Which way the owner opened.
  onWay?: ((id: string) => void) | undefined;
  others?: readonly HandOverWay[];
  // What the one who scans does.
  steps?: readonly string[];
  first?: string;
  // Another way to send it, under the message.
  more?: React.ReactNode;
}) {
  const wait = problem ? (
    <p role="alert" className="py-8 text-center font-semibold text-destructive-text">
      {problem}
    </p>
  ) : (
    <div className="flex h-64 items-center justify-center">
      <Spinner className="size-6" />
    </div>
  );
  const ways: HandOverWay[] = [
    {
      id: 'send',
      label: W.send,
      icon: SendIcon,
      content:
        message === null ? (
          wait
        ) : (
          <>
            <Send message={message} strong={strong} to={to} phone={phone} note={note} />
            {more}
          </>
        ),
    },
    {
      id: 'scan',
      label: W.scan,
      icon: QrCodeIcon,
      content: link === null ? wait : <Scan link={link} name={name} steps={steps} />,
    },
    ...others,
  ];
  return (
    <Tabs
      defaultValue={first}
      onValueChange={(id: unknown) => {
        if (typeof id === 'string') onWay?.(id);
      }}
      className="gap-4"
    >
      <TabBar aria-label={W.ways} className="grid w-full auto-cols-fr grid-flow-col rounded-xl p-1">
        {ways.map(({ id, label, icon: Icon }) => (
          <TabBarItem key={id} value={id} className="gap-1.5 rounded-lg px-1 font-semibold">
            {/* Four ways don't fit a phone with their icons (T255): the words stay. */}
            <Icon aria-hidden="true" className={ways.length > 3 ? 'max-sm:hidden' : undefined} />
            {label}
          </TabBarItem>
        ))}
      </TabBar>
      {ways.map(({ id, content }) => (
        <TabsContent key={id} value={id}>
          {content}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function Send({
  message,
  strong,
  to,
  phone,
  note,
}: {
  message: string;
  strong: readonly string[];
  to: string;
  phone: string | null;
  note: string | null;
}) {
  // Only a phone sends a text by itself; a computer copies.
  const mobile = useIsMobile();
  const canShare = typeof navigator.share === 'function';
  const text = mobile && phone !== null;
  const share = async () => {
    try {
      await navigator.share({ text: message });
    } catch (error) {
      // Closed by the owner: done.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      notify({ title: words.checkout.copyFailed, tone: 'error' });
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <figure className="flex flex-col gap-2">
        <figcaption className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
          <MessageCircleIcon aria-hidden="true" className="size-4" />
          {W.draftTo(to)}
        </figcaption>
        <Bubble variant="muted" className="w-full max-w-full">
          <BubbleContent className="w-full rounded-2xl rounded-tl-sm p-4 text-base whitespace-pre-line">
            <Marked text={message} strong={strong} />
          </BubbleContent>
        </Bubble>
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      </figure>
      {text ? (
        <Button
          nativeButton={false}
          render={<a href={`sms:${phone}?&body=${encodeURIComponent(message)}`} />}
          className="h-12 gap-2 text-base font-bold"
        >
          <MessageSquareTextIcon aria-hidden="true" />
          {W.text}
        </Button>
      ) : null}
      <div className="flex gap-2">
        {canShare ? (
          <Button
            variant={text ? 'outline' : 'default'}
            className="h-12 flex-1 gap-2 font-bold"
            onClick={() => void share()}
          >
            <Share2Icon aria-hidden="true" />
            {text ? W.shareShort : W.share}
          </Button>
        ) : null}
        <CopyButton
          value={message}
          label={canShare ? undefined : W.copy}
          variant={text || canShare ? 'outline' : 'default'}
          className={canShare && !text ? 'h-12 px-5 font-bold' : 'h-12 flex-1 text-base font-bold'}
        />
      </div>
    </div>
  );
}

/** The message with its PIN and code in bold, so the owner checks them at a glance. */
function Marked({ text, strong }: { text: string; strong: readonly string[] }) {
  const parts = strong.reduce<string[]>(
    (all, word) => all.flatMap((part) => cut(part, word)),
    [text],
  );
  return parts.map((part, i) =>
    strong.includes(part) ? (
      <strong key={i} className="font-mono font-bold">
        {part}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

// Only its last place: the code is in the link too.
function cut(part: string, word: string): string[] {
  const at = part.lastIndexOf(word);
  return at < 0 ? [part] : [part.slice(0, at), word, part.slice(at + word.length)];
}

function Scan({ link, name, steps }: { link: string; name: string; steps: readonly string[] }) {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Black on white, so any phone camera reads it. */}
      <QRCode value={link} size={512}>
        <div className="rounded-2xl bg-paper p-3 ring-1 ring-foreground/8">
          <QRCodeSvg
            role="img"
            aria-label={W.scanAria(name)}
            className="size-48! overflow-hidden rounded-sm *:size-full"
          />
        </div>
      </QRCode>
      <HandOverSteps steps={steps} />
    </div>
  );
}

export function HandOverSteps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="flex flex-col gap-2 text-base">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary"
          >
            {i + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}
