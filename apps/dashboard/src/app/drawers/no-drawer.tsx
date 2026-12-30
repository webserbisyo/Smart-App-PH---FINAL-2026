import { Link } from '@tanstack/react-router';
import { WalletIcon } from 'lucide-react';
import { drawerWords } from '@smartapp/core';
import { useMyDrawer } from '@smartapp/data';
import { useCan } from '../me.js';
import { useSupport } from '../support.js';
import { useIsPro } from '../use-is-pro.js';

/**
 * A quiet line where cash is taken while nobody's drawer is open (T232): the sale goes on, but no count will find this
 * cash. Only in a shop that counts its cash.
 */
export function NoDrawer() {
  const may = useCan('drawer:work');
  const helped = useSupport() !== null;
  const { pro } = useIsPro();
  const drawer = useMyDrawer({ enabled: may && pro && !helped }).data;
  if (!drawer || drawer.open || !drawer.counts) return null;
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <WalletIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        {drawerWords.noDrawer.line}{' '}
        <Link
          to="/drawer"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          {drawerWords.noDrawer.link}
        </Link>
      </span>
    </p>
  );
}
