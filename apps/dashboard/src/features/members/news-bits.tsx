import { Link } from '@tanstack/react-router';
import {
  AlertCircleIcon,
  BanIcon,
  BellIcon,
  ChartColumnIcon,
  CheckCheckIcon,
  ClockIcon,
  CopyIcon,
  EllipsisIcon,
  PencilIcon,
  SendIcon,
} from 'lucide-react';
import {
  formatManila,
  formatPeso,
  newsWords,
  type NewsStatus,
  type OwnerNews,
} from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@smartapp/ui/components/dropdown-menu';
import { Status } from '@smartapp/ui/components/status';
import { notify } from '@smartapp/ui/compositions/notify';
import { cn } from 'cn';
import { CategoryMark } from '@/app/catalog/category-mark';
import { newsPhotoSrc } from './news-preview.js';
import { useNewsAudience } from './news-audience.js';

const W = newsWords;
const L = newsWords.list;

// Status = icon + word + colour (rule 6).
const LOOK: Record<NewsStatus, { icon: typeof BellIcon; className: string }> = {
  draft: { icon: PencilIcon, className: 'border-border bg-muted text-muted-foreground' },
  scheduled: { icon: ClockIcon, className: 'border-info/30 bg-info-soft text-info-text' },
  sending: { icon: SendIcon, className: 'border-warning/40 bg-warning-soft text-warning-text' },
  sent: { icon: CheckCheckIcon, className: 'border-success/30 bg-success-soft text-success-text' },
  waiting: {
    icon: AlertCircleIcon,
    className: 'border-destructive/30 bg-destructive-soft text-destructive-text',
  },
  canceled: { icon: BanIcon, className: 'border-border bg-muted text-muted-foreground' },
};

export function NewsStatusBadge({ status }: { status: NewsStatus }) {
  const look = LOOK[status];
  const Icon = look.icon;
  return (
    <Status className={cn('shrink-0 gap-1 px-2 py-0.5', look.className)}>
      <Icon aria-hidden="true" className="size-3" />
      {W.status[status]}
    </Status>
  );
}

/** "Sent Sat 15 Nov, 11 AM", "Sends …", "Edited …", "Going out now". */
export function newsWhen(news: OwnerNews): string {
  if (news.status === 'sending') return W.when.sending;
  if (news.status === 'sent' && news.sentAt) return W.when.sent(formatManila(news.sentAt));
  if ((news.status === 'scheduled' || news.status === 'waiting') && news.sendAt)
    return W.when.scheduled(formatManila(news.sendAt));
  return W.when.draft(formatManila(news.updatedAt));
}

export const pct = (n: number, of: number) => (of > 0 ? Math.round((100 * n) / of) : 0);

/**
 * One news in the list (T200): its photo, what it said and, once sent, what it brought in. The whole row
 * opens it; a laptop also has the next step on the row and the rest in the menu.
 */
export function NewsRow({ news }: { news: OwnerNews }) {
  const audience = useNewsAudience();
  const src = newsPhotoSrc(news.imageUrl, 256);
  const r = news.results;
  const editable =
    news.status === 'draft' ||
    news.status === 'scheduled' ||
    news.status === 'waiting' ||
    news.status === 'canceled';
  const step =
    news.status === 'scheduled'
      ? { icon: ClockIcon, word: L.change }
      : news.status === 'waiting'
        ? { icon: PencilIcon, word: W.detail.fix }
        : { icon: PencilIcon, word: L.finish };
  const StepIcon = step.icon;
  const results = r
    ? ([
        [`${pct(r.opened, r.sent)}%`, L.opened],
        [r.ordered.toLocaleString('en-PH'), L.orders],
        [formatPeso(r.sales), L.sales],
      ] as const)
    : [];
  return (
    <li className="relative flex items-start gap-3.5 px-4 py-3.5 transition-colors duration-base hover:bg-muted/40 @2xl:items-center">
      <Link
        to="/members/news/$newsId"
        params={{ newsId: news.id }}
        aria-label={news.title}
        className="absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
      />
      <span className="pointer-events-none flex size-15 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted @2xl:size-18">
        {src ? (
          <img src={src} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <CategoryMark icon="megaphone" size="lg" />
        )}
      </span>
      <span className="pointer-events-none flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start justify-between gap-2 @2xl:items-center @2xl:justify-start">
          <span className="line-clamp-2 min-w-0 text-base leading-snug font-bold @2xl:line-clamp-1">
            {news.title}
          </span>
          <NewsStatusBadge status={news.status} />
        </span>
        <span className="hidden truncate text-sm @2xl:block">{news.body}</span>
        <span className="text-sm text-muted-foreground">
          {[audience.name[news.audience], newsWhen(news)].join(' · ')}
          {news.status === 'sending' && news.progress !== null ? (
            <span className="tabular-nums"> · {L.sending(news.progress, news.phones)}</span>
          ) : null}
        </span>
        {r ? (
          <span className="mt-0.5 flex flex-wrap gap-1.5 @2xl:hidden">
            {[
              L.openedChip(pct(r.opened, r.sent)),
              L.ordersChip(r.ordered),
              formatPeso(r.sales),
            ].map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums"
              >
                {chip}
              </span>
            ))}
          </span>
        ) : null}
      </span>
      {results.length > 0 ? (
        <span className="pointer-events-none hidden shrink-0 text-right tabular-nums @2xl:flex">
          {results.map(([value, word]) => (
            <span key={word} className="flex w-20 flex-col">
              <b className="text-base">{value}</b>
              <span className="text-sm text-muted-foreground">{word}</span>
            </span>
          ))}
        </span>
      ) : null}
      {editable ? (
        <Button
          variant="outline"
          className="relative hidden h-11 gap-2 rounded-xl px-4 font-semibold @2xl:inline-flex"
          nativeButton={false}
          render={<Link to="/members/news/new" search={{ id: news.id }} />}
        >
          <StepIcon aria-hidden="true" />
          {step.word}
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="relative hidden size-11 text-muted-foreground @2xl:inline-flex"
              aria-label={L.menu(news.title)}
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            className="min-h-11 md:min-h-9"
            render={<Link to="/members/news/$newsId" params={{ newsId: news.id }} />}
          >
            {r ? <ChartColumnIcon /> : <BellIcon />}
            {r ? L.results : L.details}
          </DropdownMenuItem>
          {news.status === 'sent' || news.status === 'scheduled' ? (
            <DropdownMenuItem
              className="min-h-11 md:min-h-9"
              render={<Link to="/members/news/new" search={{ copy: news.id }} />}
              onClick={() => notify({ title: W.detail.copied, tone: 'info' })}
            >
              <CopyIcon />
              {W.detail.copy}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
