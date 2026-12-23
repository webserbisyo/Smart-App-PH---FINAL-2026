import { Link } from '@tanstack/react-router';
import { ArrowUpRightIcon } from 'lucide-react';
import { MEMBERS_PILL_MIN, editorWords } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import { PanelBody } from './panel-body.js';
import type { PanelProps } from '../panel-types.js';

const W = editorWords.owned;

/** Favourites are each customer's own hearts, so there is only the switch on top (rule E9). */
export function FavouritesPanel() {
  return (
    <PanelBody>
      <p className="text-sm text-muted-foreground">{W.favourites}</p>
    </PanelBody>
  );
}

/** The members count comes from Members; below the minimum the shop hides it, so say why (T152). */
export function MembersCountPanel({ shop }: PanelProps) {
  const few = shop !== undefined && shop.storefront.membersCount < MEMBERS_PILL_MIN;
  return (
    <PanelBody>
      <p className="text-sm text-muted-foreground">{W.membersCount}</p>
      {few ? (
        <p className="text-sm font-medium">
          {W.membersCountMin(MEMBERS_PILL_MIN, shop.storefront.membersCount)}
        </p>
      ) : null}
      <Button
        variant="outline"
        className="h-11 self-start rounded-xl md:h-10"
        nativeButton={false}
        render={<Link to="/members" />}
      >
        {W.membersLink}
        <ArrowUpRightIcon aria-hidden />
      </Button>
    </PanelBody>
  );
}
