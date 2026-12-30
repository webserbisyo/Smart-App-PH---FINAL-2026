import * as React from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  ArrowLeftIcon,
  ClockIcon,
  LockIcon,
  PackageIcon,
  SendIcon,
  SmartphoneIcon,
  TriangleAlertIcon,
  UsersIcon,
  WifiOffIcon,
} from 'lucide-react';
import {
  hasBlockedNewsWord,
  newsRemoveWords,
  NEWS_AUDIENCES,
  NEWS_BODY_MAX,
  NEWS_TITLE_MAX,
  NEWS_WEEK_LIMIT,
  actionWords,
  addDays,
  errorWords,
  formatClock,
  formatManila,
  isQuietTime,
  itemPriceLabel,
  manilaDate,
  manilaParts,
  manilaToDate,
  membersWords,
  newsNextFree,
  newsSendBlock,
  newsWords,
  outOfQuiet,
  receiptDate,
  type NewsAudience,
  type NewsLink,
  type NewsLinkKind,
  type NewsOverview,
  type NewsStarter,
  type OwnerItem,
  type OwnerNews,
  type StampCardSettings,
  pointsWords,
} from '@smartapp/core';
import {
  errorCodeOf,
  useNews,
  useNewsOverview,
  useOwnerItems,
  useSaveNews,
  useSendNewsTest,
  useStampCard,
} from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldDescription, FieldLabel, FieldTitle } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import {
  Stepper,
  StepperItem,
  StepperNav,
  StepperTitle,
  StepperTrigger,
} from '@smartapp/ui/components/reui/stepper';
import { Skeleton } from '@smartapp/ui/components/skeleton';
import { Textarea } from '@smartapp/ui/components/textarea';
import { AsyncButton, useAsyncAction } from '@smartapp/ui/compositions/async-button';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { useLeaveGuard } from '@/app/use-leave-guard';
import { ItemPicker } from '@/app/catalog/item-picker';
import { ChoiceChips, type Choice } from '@/app/choice-chips';
import { ImageUploadRow } from '@/app/image-upload-row';
import { Notice } from '@/app/notice';
import { PageError } from '@/app/page-state';
import { PageBar } from '@/app/shell/page-bar';
import { PhoneActions } from '@/app/shell/phone-title';
import { useShop } from '@/app/shop';
import { currentSupport } from '@/app/support';
import { useOnlineStatus } from '@/app/use-online-status';
import { cn } from 'cn';
import { StepCard } from '../card-parts.js';
import { NewsPreview, newsPhotoSrc } from '../news-preview.js';
import { StarterTiles } from '../news-starters.js';
import { useNewsAudience } from '../news-audience.js';

const W = newsWords.compose;
const NW = newsWords;
const LINKS = ['item', 'home', 'rewards'] as const satisfies readonly NewsLinkKind[];
const PICK = 'pick';
const BEST = 'best:';
type StepNo = 1 | 2 | 3;

type When = 'now' | 'pick' | `best:${string}`;

interface Form {
  starter: NewsStarter;
  title: string;
  body: string;
  photo: string | null;
  link: NewsLink;
  audience: NewsAudience;
  when: When;
  day: string;
  time: string;
}

function itemsWithPhotoFirst(items: readonly OwnerItem[]): OwnerItem[] {
  const active = items.filter((i) => i.status === 'active');
  return [
    ...active.filter((i) => i.photos.length > 0),
    ...active.filter((i) => i.photos.length === 0),
  ];
}

/** What a starter fills in, from the shop's own menu and stamp card. */
function fillStarter(
  starter: NewsStarter,
  base: Form,
  items: readonly OwnerItem[],
  card: StampCardSettings | undefined,
  itemId: string | null,
): Form {
  const item = items.find((i) => i.id === itemId) ?? items[0];
  // Reward waiting and 1 stamp to go pick their own group; leaving them goes back to everyone.
  const audience = base.audience === base.starter ? 'everyone' : base.audience;
  const reward = card?.points?.prizes[0]?.title ?? card?.reward.title ?? membersWords.tabs.prizes;
  const goal = card?.rule.stampsNeeded ?? 8;
  const F = W.fill;
  const P = card?.points ? pointsWords.news.fill : null;
  switch (starter) {
    case 'item':
      return {
        ...base,
        starter,
        title: F.itemTitle(item?.name ?? ''),
        body: F.itemBody(item?.name ?? '', (item?.description ?? '').split('.')[0] ?? ''),
        photo: item?.photos[0] ?? null,
        link: { kind: 'item', itemId: item?.id ?? null },
        audience,
      };
    case 'open':
      return {
        ...base,
        starter,
        title: F.openTitle,
        body: F.openBody,
        photo: null,
        link: { kind: 'home', itemId: null },
        audience,
      };
    case 'deal':
      return {
        ...base,
        starter,
        title: F.dealTitle,
        body: F.dealBody,
        photo: null,
        link: { kind: 'home', itemId: null },
        audience,
      };
    case 'ready':
      return {
        ...base,
        starter,
        title: P ? P.readyTitle(reward) : F.readyTitle(reward),
        body: P ? P.readyBody : F.readyBody(goal),
        photo: null,
        link: { kind: 'rewards', itemId: null },
        audience: 'ready',
      };
    case 'almost':
      return {
        ...base,
        starter,
        title: P ? P.almostTitle : F.almostTitle(reward),
        body: P ? P.almostBody(reward) : F.almostBody,
        photo: null,
        link: { kind: 'rewards', itemId: null },
        audience: 'almost',
      };
    case 'own':
      return {
        ...base,
        starter,
        title: '',
        body: '',
        photo: null,
        link: { kind: 'home', itemId: null },
        audience,
      };
  }
}

/** The next time a best-time clock comes round today, or tomorrow when it has passed. */
function bestAt(clock: string, now: Date): Date {
  const today = manilaToDate(manilaDate(now), clock);
  return today.getTime() > now.getTime() + 5 * 60_000
    ? today
    : manilaToDate(addDays(manilaDate(now), 1), clock);
}

function bestTag(clock: string): string {
  const hour = Number(clock.slice(0, 2));
  return hour < 13 ? W.best.lunch : hour < 17 ? W.best.merienda : W.best.dinner;
}

/**
 * Write news (/members/news/new, decisions T106, T200): the message, who gets it and when, with a live
 * Android and iPhone preview. One screen on a laptop, three steps on a phone (Message, Who and when, Check).
 * Opens filled in from the News page (?starter=), Menu (?item=), a member group (?audience=), a draft (?id=)
 * or a copy.
 */
export function NewsComposeScreen() {
  const search: {
    item?: string;
    audience?: NewsAudience;
    starter?: NewsStarter;
    id?: string;
    copy?: string;
  } = useSearch({ strict: false });
  const sourceId = search.id ?? search.copy ?? null;
  const source = useNews(sourceId);
  const overview = useNewsOverview();
  const itemsQuery = useOwnerItems();
  const card = useStampCard();

  if (
    (sourceId && source.isPending) ||
    overview.isPending ||
    itemsQuery.isPending ||
    card.isPending
  ) {
    return (
      <div
        className="mx-auto grid w-full max-w-6xl gap-4 p-4 md:p-6 lg:grid-cols-3"
        aria-hidden="true"
      >
        <div className="flex flex-col gap-3 lg:col-span-2">
          <Skeleton className="h-8 w-48 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
        <Skeleton className="hidden h-80 rounded-4xl lg:block" />
      </div>
    );
  }
  if ((sourceId && source.isError) || overview.isError || !overview.data) {
    return (
      <PageError
        title={NW.empty.errorTitle}
        message={sourceId && source.isError ? W.notFound : errorWords(errorCodeOf(overview.error))}
        retryLabel={membersWords.states.tryAgain}
        onRetry={() => {
          void overview.refetch();
          if (sourceId) void source.refetch();
        }}
      />
    );
  }
  const items = itemsWithPhotoFirst(itemsQuery.data ?? []);
  return (
    <Composer
      key={sourceId ?? 'new'}
      overview={overview.data}
      items={items}
      card={card.data}
      editing={search.id && source.data ? source.data : null}
      copying={search.copy && source.data ? source.data : null}
      startItem={search.item ?? null}
      startAudience={search.audience ?? null}
      starter={search.starter ?? null}
    />
  );
}

function Composer({
  overview,
  items,
  card,
  editing,
  copying,
  startItem,
  startAudience,
  starter,
}: {
  overview: NewsOverview;
  items: OwnerItem[];
  card: StampCardSettings | undefined;
  editing: OwnerNews | null;
  copying: OwnerNews | null;
  startItem: string | null;
  startAudience: NewsAudience | null;
  starter: NewsStarter | null;
}) {
  const audience = useNewsAudience();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const helping = currentSupport() !== null;
  const save = useSaveNews();
  const test = useSendNewsTest();
  const saveAction = useAsyncAction();
  const sendAction = useAsyncAction();
  const [now] = React.useState(() => new Date());
  const [step, setStep] = React.useState<StepNo>(1);
  const [picking, setPicking] = React.useState(false);
  const { kind: shopKind } = useShop();
  const formFactor = useFormFactor();
  const desktop = formFactor === 'desktop';
  const isPhone = formFactor === 'phone';
  const [confirming, setConfirming] = React.useState(false);
  const leaving = React.useRef(false);

  const initial = React.useMemo<Form>(() => {
    const from = editing ?? copying;
    const blank: Form = {
      starter: 'own',
      title: '',
      body: '',
      photo: null,
      link: { kind: 'home', itemId: null },
      audience: startAudience ?? 'everyone',
      when: 'now',
      day: addDays(manilaDate(now), 1),
      time: '11:00',
    };
    if (from) {
      const sendAt = editing?.sendAt ? new Date(editing.sendAt) : null;
      return {
        ...blank,
        title: from.title,
        body: from.body,
        photo: from.imageUrl,
        link: from.link,
        audience: from.audience,
        when: sendAt ? 'pick' : 'now',
        day: sendAt ? manilaDate(sendAt) : blank.day,
        time: sendAt ? toClock(sendAt) : blank.time,
      };
    }
    if (startItem) return fillStarter('item', blank, items, card, startItem);
    if (starter) return fillStarter(starter, blank, items, card, null);
    if (startAudience === 'ready') return fillStarter('ready', blank, items, card, null);
    if (startAudience === 'almost') return fillStarter('almost', blank, items, card, null);
    if (startAudience) return blank;
    return fillStarter('item', blank, items, card, null);
  }, [editing, copying, startItem, startAudience, starter, items, card, now]);

  // The page's own scroller goes back to the top with each step.
  const topRef = React.useRef<HTMLDivElement>(null);
  const goTo = (next: StepNo) => {
    setStep(next);
    topRef.current?.scrollIntoView({ block: 'start' });
  };

  const [form, setForm] = React.useState<Form>(initial);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const blocker = useLeaveGuard(() => dirty && !leaving.current);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const phonesFor = (a: NewsAudience) =>
    overview.audiences.find((x) => x.audience === a)?.phones ?? 0;
  const phones = phonesFor(form.audience);
  // Staging runs News with no hours and no limits (T146).
  const mode = overview.mode;
  const testing = mode === 'testing';
  const slots = overview.news
    .filter((n) => n.id !== editing?.id)
    .map((n) => ({ status: n.status, at: n.sentAt ?? n.sendAt }));

  // When it would go, and what stops it.
  const at: Date | null =
    form.when === 'now'
      ? outOfQuiet(now, mode)
      : form.when === PICK
        ? /^\d{4}-\d{2}-\d{2}$/.test(form.day) && /^\d{2}:\d{2}$/.test(form.time)
          ? manilaToDate(form.day, form.time)
          : null
        : bestAt(form.when.slice(5), now);
  const quietNow = form.when === 'now' && isQuietTime(now, mode);
  let whenProblem: string | null = null;
  if (!at) whenProblem = W.pastPicked;
  else if (form.when !== 'now' && at.getTime() < now.getTime()) whenProblem = W.pastPicked;
  else if (form.when !== 'now' && isQuietTime(at, mode)) whenProblem = W.quietPicked;
  else {
    const block = newsSendBlock(slots, at, mode);
    if (block === 'week') {
      const free = newsNextFree(slots, at, mode);
      whenProblem = W.weekFull(free ? formatManila(free, 'date') : '');
    } else if (block === 'day') whenProblem = W.dayFull;
  }
  const later = form.when !== 'now' || quietNow;

  const titleLen = form.title.length;
  const bodyLen = form.body.length;
  // The server refuses the same words (invalid_input on the field, T151); the boxes say it as they type.
  const titleBlocked = hasBlockedNewsWord(form.title);
  const bodyBlocked = hasBlockedNewsWord(form.body);
  const wordsOk = !titleBlocked && !bodyBlocked;
  const linkOk = form.link.kind !== 'item' || items.some((i) => i.id === form.link.itemId);
  // What is still missing, in the order of the page; said beside the button it holds back (T200).
  const M = W.missing;
  const messageStop =
    form.title.trim() === ''
      ? M.title
      : form.body.trim() === ''
        ? M.body
        : !wordsOk
          ? M.blocked
          : titleLen > NEWS_TITLE_MAX || bodyLen > NEWS_BODY_MAX
            ? M.tooLong
            : !linkOk
              ? M.item
              : null;
  const whoStop = phones === 0 ? M.phones : whenProblem;
  const canSend =
    online &&
    !helping &&
    form.title.trim().length > 0 &&
    form.body.trim().length > 0 &&
    titleLen <= NEWS_TITLE_MAX &&
    bodyLen <= NEWS_BODY_MAX &&
    linkOk &&
    phones > 0 &&
    wordsOk &&
    whenProblem === null;
  // A draft keeps the whole words, so it needs both boxes and their limits too (T199).
  const canDraft =
    online &&
    wordsOk &&
    form.title.trim().length > 0 &&
    form.body.trim().length > 0 &&
    titleLen <= NEWS_TITLE_MAX &&
    bodyLen <= NEWS_BODY_MAX;

  // Another item under "New on the menu" takes its words and photo along, unless they were changed by hand.
  const pickItem = (item: OwnerItem) => {
    const filled = fillStarter('item', form, items, card, form.link.itemId);
    const untouched =
      form.starter === 'item' &&
      form.title === filled.title &&
      form.body === filled.body &&
      form.photo === filled.photo;
    if (untouched) setForm(fillStarter('item', form, items, card, item.id));
    else set({ link: { kind: 'item', itemId: item.id } });
  };

  const input = (mode: 'draft' | 'now' | 'later') => ({
    id: editing?.id ?? null,
    title: form.title.trim(),
    body: form.body.trim(),
    imageUrl: form.photo,
    link: form.link.kind === 'item' ? form.link : { kind: form.link.kind, itemId: null },
    audience: form.audience,
    mode,
    sendAt: mode === 'later' && at ? at.toISOString() : null,
    copiedFromId: copying?.id ?? null,
  });

  const onDraft = async () => {
    try {
      leaving.current = true;
      await saveAction.run(() => save.mutateAsync(input('draft')));
      notify({ title: W.saved, tone: 'success' });
      void navigate({ to: '/members/news' });
    } catch (err) {
      leaving.current = false;
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const onSend = async () => {
    try {
      leaving.current = true;
      const saved = await sendAction.run(() => save.mutateAsync(input(later ? 'later' : 'now')));
      setConfirming(false);
      notify({
        title:
          saved.status === 'sending'
            ? W.sentToast(NW.phones(saved.phones))
            : W.scheduledToast(saved.sendAt ? formatManila(saved.sendAt) : ''),
        tone: 'success',
      });
      void navigate({ to: '/members/news/$newsId', params: { newsId: saved.id }, replace: true });
    } catch (err) {
      leaving.current = false;
      setConfirming(false);
      notify({ title: errorWords(errorCodeOf(err)), tone: 'error' });
    }
  };

  const onTest = () => {
    test.mutate(
      { title: form.title.trim() || W.previewTitle, body: form.body.trim(), imageUrl: form.photo },
      {
        onSuccess: () => notify({ title: W.testSent, description: W.testNote, tone: 'success' }),
        onError: (err) => notify({ title: errorWords(errorCodeOf(err)), tone: 'error' }),
      },
    );
  };

  const left = overview.audiences.length > 0 ? Math.max(0, NEWS_WEEK_LIMIT - overview.weekUsed) : 0;
  const sendLabel = later ? W.scheduleFor(NW.phones(phones)) : W.sendNow(NW.phones(phones));
  const linkItem = items.find((i) => i.id === form.link.itemId);

  const weekLine = testing ? NW.stats.weekTestingLine : NW.stats.weekLeft(left);
  const draftButton = (
    <AsyncButton
      variant={isPhone ? 'ghost' : 'outline'}
      className={cn('h-11 px-4 font-semibold', isPhone && 'px-3 text-primary')}
      status={saveAction.status}
      busyLabel={actionWords.saving}
      doneLabel={actionWords.saved}
      disabled={!canDraft}
      onClick={() => void onDraft()}
    >
      {W.save}
    </AsyncButton>
  );
  const sendButton = (
    <Button
      className="h-12 min-w-0 flex-1 gap-2 text-base font-bold"
      disabled={!canSend}
      onClick={() => setConfirming(true)}
    >
      {later ? <ClockIcon aria-hidden="true" /> : <SendIcon aria-hidden="true" />}
      <span className="truncate">{sendLabel}</span>
    </Button>
  );

  const message = (
    <Part step={1} title={W.steps.message} desktop={desktop} hidden={!desktop && step !== 1}>
      <StarterTiles
        kind={shopKind}
        value={form.starter}
        onPick={(picked) => setForm(fillStarter(picked, form, items, card, form.link.itemId))}
      />
      <ImageUploadRow
        id="news-photo"
        kind="news_photo"
        maxSide={1200}
        label={W.photoLabel}
        help={W.photoHelp}
        src={newsPhotoSrc(form.photo, 640)}
        onUploaded={(upload) => set({ photo: upload.sample ? upload.preview : upload.ref })}
        onRemove={() => set({ photo: null })}
        shape="rounded"
        // T156: Android shows a news photo at about 2:1 when pulled down, so crop it to that.
        crop={{ aspect: 2, side: 1200, minSide: 600 }}
        frame={{ shape: 'wide', minSide: 600 }}
        disabled={!online}
        cover
      />

      <Field>
        <FieldLabel htmlFor="news-title">{W.titleLabel}</FieldLabel>
        <Input
          id="news-title"
          value={form.title}
          maxLength={NEWS_TITLE_MAX + 20}
          placeholder={W.titlePlaceholder}
          aria-invalid={titleLen > NEWS_TITLE_MAX || titleBlocked}
          onChange={(e) => set({ title: e.target.value })}
          className="h-11 text-base"
        />
        <FieldDescription className="flex justify-between gap-3">
          {titleBlocked ? (
            <span className="text-destructive-text" role="alert">
              {newsRemoveWords.wordsBlocked}
            </span>
          ) : (
            <span>{W.titleHelp}</span>
          )}
          <span
            className={cn('tabular-nums', titleLen > NEWS_TITLE_MAX && 'text-destructive-text')}
          >
            {W.count(titleLen, NEWS_TITLE_MAX)}
          </span>
        </FieldDescription>
      </Field>

      <Field>
        <FieldLabel htmlFor="news-body">{W.bodyLabel}</FieldLabel>
        <Textarea
          id="news-body"
          value={form.body}
          maxLength={NEWS_BODY_MAX + 40}
          placeholder={W.bodyPlaceholder}
          aria-invalid={bodyLen > NEWS_BODY_MAX || bodyBlocked}
          onChange={(e) => set({ body: e.target.value })}
          className="min-h-24 text-base"
        />
        <FieldDescription className="flex justify-between gap-3">
          {bodyBlocked ? (
            <span className="text-destructive-text" role="alert">
              {newsRemoveWords.wordsBlocked}
            </span>
          ) : (
            <span>{bodyLen > 90 ? W.bodyLong : W.bodyHelp}</span>
          )}
          <span className={cn('tabular-nums', bodyLen > NEWS_BODY_MAX && 'text-destructive-text')}>
            {W.count(bodyLen, NEWS_BODY_MAX)}
          </span>
        </FieldDescription>
      </Field>

      <Field>
        <FieldTitle id="news-link">{W.linkLabel}</FieldTitle>
        <ChoiceChips
          label={W.linkLabel}
          labelledBy="news-link"
          value={form.link.kind}
          onChange={(kind) =>
            set({
              link: {
                kind,
                itemId: kind === 'item' ? (form.link.itemId ?? items[0]?.id ?? null) : null,
              },
            })
          }
          choices={LINKS.map((k) => ({ value: k, label: W.link[k] }))}
        />
        {form.link.kind === 'item' ? (
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-2 pr-2.5">
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
              {linkItem?.photos[0] ? (
                <img
                  src={newsPhotoSrc(linkItem.photos[0], 128) ?? undefined}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <PackageIcon className="size-5" aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{linkItem?.name ?? W.itemNone}</span>
              {linkItem ? (
                <span className="block text-sm text-muted-foreground tabular-nums">
                  {itemPriceLabel(linkItem)}
                </span>
              ) : null}
            </span>
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0 rounded-xl px-4 font-semibold"
              onClick={() => setPicking(true)}
            >
              {W.itemPick}
            </Button>
          </div>
        ) : null}
        {!linkOk ? (
          <FieldDescription className="text-destructive-text">
            {form.link.itemId ? errorWords('news_link_gone') : W.missing.item}
          </FieldDescription>
        ) : null}
      </Field>
    </Part>
  );

  const who = (
    <Part step={2} title={W.audienceLabel} desktop={desktop} hidden={!desktop && step !== 2}>
      <ChoiceChips
        label={W.audienceLabel}
        value={form.audience}
        onChange={(audience) => set({ audience })}
        choices={NEWS_AUDIENCES.map((a) => ({
          value: a,
          label: (
            <span className="flex w-full items-center justify-between gap-2">
              <span className="min-w-0 text-left whitespace-normal">{audience.name[a]}</span>
              <span className="font-bold tabular-nums">{phonesFor(a).toLocaleString('en-PH')}</span>
            </span>
          ),
          className: a === 'everyone' ? 'col-span-2' : undefined,
        }))}
        className="grid grid-cols-2"
        itemClassName="h-12 min-w-0"
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {audience.help[form.audience]}. {W.audienceNote}
      </p>
    </Part>
  );

  const when = (
    <Part
      step={3}
      title={W.whenLabel}
      help={testing ? undefined : W.hours}
      desktop={desktop}
      hidden={!desktop && step !== 2}
    >
      <ChoiceChips
        label={W.whenLabel}
        value={form.when}
        onChange={(next) => set({ when: next })}
        choices={whenChoices(now, overview.bestTimes, quietNow ? outOfQuiet(now, mode) : null)}
        className="grid grid-cols-2"
        itemClassName="h-15 min-w-0 justify-start"
      />
      {form.when === PICK ? (
        <div className="flex flex-wrap gap-2">
          <Field className="w-auto">
            <FieldLabel htmlFor="news-day">{W.day}</FieldLabel>
            <Input
              id="news-day"
              type="date"
              value={form.day}
              min={manilaDate(now)}
              onChange={(e) => set({ day: e.target.value })}
              className="h-11 text-base"
            />
          </Field>
          <Field className="w-auto">
            <FieldLabel htmlFor="news-time">{W.time}</FieldLabel>
            <Input
              id="news-time"
              type="time"
              step={900}
              value={form.time}
              onChange={(e) => set({ time: e.target.value })}
              className="h-11 text-base"
            />
          </Field>
        </div>
      ) : null}
      {quietNow ? (
        <Notice tone="info" icon={<ClockIcon className="size-4" />}>
          {W.quietNow}
        </Notice>
      ) : null}
      {whenProblem ? (
        <Notice tone="warning" icon={<TriangleAlertIcon className="size-4" />}>
          {whenProblem}
        </Notice>
      ) : null}
      <p className="text-sm text-muted-foreground">{testing ? NW.testing : W.bestNote}</p>
    </Part>
  );

  const check = (
    <aside
      className={cn(
        'flex min-w-0 flex-col gap-4 lg:sticky lg:top-4',
        !desktop && step !== 3 && 'hidden',
      )}
      aria-label={W.preview}
    >
      <NewsPreview title={form.title} body={form.body} photo={form.photo} />
      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-center gap-2.5">
          <UsersIcon className="size-4.5 text-muted-foreground" aria-hidden="true" />
          <dt className="font-bold">{audience.name[form.audience]}</dt>
          <dd className="ml-auto text-muted-foreground tabular-nums">{NW.phones(phones)}</dd>
        </div>
        <div className="flex items-center gap-2.5">
          <ClockIcon className="size-4.5 text-muted-foreground" aria-hidden="true" />
          <dt className="sr-only">{W.whenLabel}</dt>
          <dd className="font-bold">
            {later && at ? receiptDate(at, now) : `${W.now}, ${W.nowSub.toLowerCase()}`}
          </dd>
        </div>
      </dl>
      <Button
        variant="outline"
        className="h-11 w-full gap-2 rounded-xl font-semibold"
        disabled={!online || helping || !wordsOk || test.isPending}
        onClick={onTest}
      >
        <SmartphoneIcon aria-hidden="true" />
        {W.test}
      </Button>
      {(messageStop ?? whoStop) ? (
        <p className="text-sm font-semibold text-warning-text" role="status">
          {messageStop ?? whoStop}
        </p>
      ) : null}
      {desktop ? <div className="flex">{sendButton}</div> : null}
    </aside>
  );

  return (
    <div ref={topRef} className="flex min-h-full scroll-mt-20 flex-col">
      <h1 className="sr-only">{editing ? W.editTitle : W.title}</h1>
      {isPhone ? (
        <PhoneActions>{draftButton}</PhoneActions>
      ) : (
        <PageBar>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{weekLine}</span>
            {draftButton}
          </div>
        </PageBar>
      )}

      {desktop ? null : (
        <div className="px-4 pt-4 md:px-6">
          <NewsSteps step={step} onStep={goTo} />
        </div>
      )}

      <div className="mx-auto w-full max-w-screen-2xl flex-1 px-4 pt-4 pb-32 md:px-6 lg:pb-8">
        {helping ? (
          <Notice tone="info" icon={<LockIcon className="size-4" />} className="mb-4">
            {W.helpMode}
          </Notice>
        ) : null}
        {!online ? (
          <Notice tone="warning" icon={<WifiOffIcon className="size-4" />} className="mb-4">
            {W.offline}
          </Notice>
        ) : null}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-5 lg:items-start xl:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-3 xl:contents">
            <div className={cn('min-w-0 xl:col-span-5', !desktop && step !== 1 && 'hidden')}>
              {message}
            </div>
            <div
              className={cn(
                'flex min-w-0 flex-col gap-4 xl:col-span-4',
                !desktop && step !== 2 && 'hidden',
              )}
            >
              {who}
              {when}
            </div>
          </div>
          <div className="min-w-0 lg:col-span-2 xl:col-span-3">{check}</div>
        </div>
      </div>

      {desktop ? null : (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background pb-safe">
          <div className="flex flex-col gap-2 px-4 py-3 md:px-6">
            {step === 1 && messageStop ? (
              <p className="text-sm font-semibold text-warning-text" role="status">
                {messageStop}
              </p>
            ) : null}
            <div className="flex gap-2.5">
              {step > 1 ? (
                <Button
                  variant="outline"
                  size="icon"
                  className="size-12 shrink-0 rounded-xl"
                  aria-label={W.stepBack}
                  onClick={() => goTo(step === 3 ? 2 : 1)}
                >
                  <ArrowLeftIcon />
                </Button>
              ) : null}
              {step < 3 ? (
                <Button
                  className="h-12 min-w-0 flex-1 text-base font-bold"
                  disabled={step === 1 && messageStop !== null}
                  onClick={() => goTo(step === 1 ? 2 : 3)}
                >
                  {W.next}
                </Button>
              ) : (
                sendButton
              )}
            </div>
          </div>
        </div>
      )}

      <ItemPicker
        open={picking}
        onOpenChange={setPicking}
        kind={shopKind}
        title={W.itemPick}
        description={W.itemPickHint}
        itemId={form.link.itemId}
        actionLabel={W.itemUse}
        onUse={pickItem}
      />

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {later && at
                ? W.confirmLaterTitle(formatManila(at))
                : W.confirmNowTitle(NW.phones(phones))}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {later ? W.confirmLaterBody : W.confirmNowBody}{' '}
              {testing ? NW.testing : W.confirmUses(left)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{W.confirmBack}</AlertDialogCancel>
            <AsyncButton
              className="h-11 font-semibold md:h-9"
              status={sendAction.status}
              busyLabel={W.sending}
              doneLabel={later ? NW.status.scheduled : NW.status.sent}
              onClick={() => void onSend()}
            >
              {later ? W.schedule : W.sendNow(NW.phones(phones))}
            </AsyncButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.status === 'blocked') blocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{W.leaveTitle}</AlertDialogTitle>
            <AlertDialogDescription>{W.leaveBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9" onClick={() => blocker.reset?.()}>
              {W.stay}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              className="h-11 md:h-9"
              onClick={() => blocker.proceed?.()}
            >
              {W.leave}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** "HH:MM" in Manila time, for the time field. */
function toClock(at: Date): string {
  const p = manilaParts(at);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** The times a news can go: now, the shop's own busy hours, or any day and time. */
function whenChoices(
  now: Date,
  bestTimes: readonly string[],
  // Quiet hours now: "Now" means this time instead.
  opensAt: Date | null,
): Choice<When>[] {
  const label = (title: string, sub: string) => (
    <span className="flex min-w-0 flex-col text-left leading-tight">
      <span className="truncate font-bold">{title}</span>
      <span className="truncate text-xs font-medium opacity-80">{sub}</span>
    </span>
  );
  const today = manilaDate(now);
  return [
    {
      value: 'now',
      label: opensAt ? label(formatClock(opensAt), W.quietSub) : label(W.now, W.nowSub),
    },
    ...bestTimes.map((clock): Choice<When> => {
      const at = bestAt(clock, now);
      const tag = bestTag(clock);
      return {
        value: `${BEST}${clock}`,
        label: label(formatClock(at), manilaDate(at) === today ? tag : W.tomorrow(tag)),
      };
    }),
    {
      value: PICK,
      label: label(W.pick, W.pickSub),
      // Alone on its row it takes the whole row.
      className: bestTimes.length % 2 === 1 ? 'col-span-2' : undefined,
    },
  ];
}

/** One part of the page: a numbered card on a laptop, plain under the step bar on a phone. */
function Part({
  step,
  title,
  help,
  desktop,
  hidden,
  children,
}: {
  step: number;
  title: string;
  help?: string | undefined;
  desktop: boolean;
  hidden: boolean;
  children: React.ReactNode;
}) {
  if (desktop)
    return (
      <StepCard step={step} title={title} help={help}>
        {children}
      </StepCard>
    );
  // Hidden, not removed: a photo on its way up and the open crop step survive a look at the next step.
  return (
    <section className={cn('flex flex-col gap-4', hidden && 'hidden')} aria-label={title}>
      {step === 1 ? null : (
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          {help ? <span className="text-sm text-muted-foreground">{help}</span> : null}
        </div>
      )}
      {children}
    </section>
  );
}

const STEPS = ['message', 'who', 'check'] as const;

/** The phone's three steps on the installed ReUI Stepper; every one is a button. */
function NewsSteps({ step, onStep }: { step: StepNo; onStep: (step: StepNo) => void }) {
  return (
    <Stepper
      value={step}
      onValueChange={(next) => {
        if (next === 1 || next === 2 || next === 3) onStep(next);
      }}
    >
      <StepperNav aria-label={W.stepsLabel} className="gap-2">
        {STEPS.map((name, i) => (
          <StepperItem key={name} step={i + 1} className="flex-1">
            <StepperTrigger className="min-h-11 w-full flex-col items-stretch gap-2 rounded-md text-left">
              <span
                className={cn('h-1.5 rounded-full', i < step ? 'bg-primary' : 'bg-muted')}
                aria-hidden="true"
              />
              <StepperTitle
                className={cn(
                  'truncate text-sm font-semibold',
                  i + 1 === step ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {W.steps[name]}
              </StepperTitle>
            </StepperTrigger>
          </StepperItem>
        ))}
      </StepperNav>
    </Stepper>
  );
}
