import { Link } from '@tanstack/react-router';
import {
  BellRingIcon,
  CircleCheckBigIcon,
  PlusIcon,
  Share2Icon,
  ShoppingBagIcon,
} from 'lucide-react';
import { startWords, words } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { StartPage } from '@/app/start-page';

const W = startWords.orders;
const ICONS = [ShoppingBagIcon, BellRingIcon, CircleCheckBigIcon] as const;

/** Orders before the first order: how one arrives, and the two ways to get it (share, or make it yourself). */
export function OrdersStart({ onShare }: { onShare: () => void }) {
  return (
    <StartPage
      picture="orders"
      page={words.nav.orders}
      title={W.title}
      body={W.body}
      steps={W.steps}
      icons={ICONS}
      action={
        <>
          <Button className="h-11 gap-2 font-bold" onClick={onShare}>
            <Share2Icon aria-hidden="true" />
            {W.share}
          </Button>
          <Button
            variant="outline"
            className="h-11 gap-2 font-bold"
            nativeButton={false}
            render={<Link to="/orders/new" />}
          >
            <PlusIcon aria-hidden="true" />
            {W.own}
          </Button>
        </>
      }
    />
  );
}
