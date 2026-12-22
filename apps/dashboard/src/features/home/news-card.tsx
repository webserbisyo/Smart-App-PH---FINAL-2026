import { Link } from '@tanstack/react-router';
import { ChevronRightIcon, MegaphoneIcon } from 'lucide-react';
import { formatPeso, newsWords, type OwnerNews } from '@smartapp/core';
import { useNewsOverview } from '@smartapp/data';
import { IconTile } from '@smartapp/ui/components/reui/icon-tile';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import { HomeCard } from '@/app/home/home-card';

const W = newsWords.entry;
const LAST_HOURS = 48;

/** The news that waits for the owner (T106); Needs you shows it as one of its cards (T194). */
export function waitingNews(news: readonly OwnerNews[]): OwnerNews | null {
  return news.find((n) => n.status === 'waiting') ?? null;
}

/** Push News on Home (T106): the last news's result for 48 hours. Left out when there is none. */
export function NewsHomeCard({ now, className }: { now: Date; className?: string | undefined }) {
  const overview = useNewsOverview().data;
  const news = overview?.news.find(
    (n) =>
      n.status === 'sent' &&
      n.sentAt &&
      now.getTime() - new Date(n.sentAt).getTime() < LAST_HOURS * 60 * 60_000,
  );
  if (!news) return null;
  const r = news.results;
  return (
    <HomeCard id="home-news" title={W.homeLast} className={className}>
      <Item
        variant="outline"
        className="min-h-14"
        render={<Link to="/members/news/$newsId" params={{ newsId: news.id }} />}
      >
        <ItemMedia>
          <IconTile variant="soft" size="sm" className="bg-info-soft text-info-text">
            <MegaphoneIcon aria-hidden="true" />
          </IconTile>
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="font-semibold">{news.title}</ItemTitle>
          <ItemDescription className="truncate">
            {r ? W.homeLastLine(r.opened, r.ordered, formatPeso(r.sales)) : null}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <span className="text-sm font-semibold text-primary">{W.homeLastAction}</span>
          <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
        </ItemActions>
      </Item>
    </HomeCard>
  );
}
