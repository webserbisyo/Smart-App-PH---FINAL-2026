import * as React from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { homeWords, type HomePeriodData } from '@smartapp/core';
import { Button } from '@smartapp/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@smartapp/ui/components/collapsible';
import { cn } from 'cn';
import { SalesCard } from '@/app/home/sales-card';
import { MixCard } from './mix-card.js';
import { WhereCard } from './money-card.js';

const W = homeWords.money;

/**
 * More about these sales (T194): the sales chart, where the money is and where it came from, one tap away
 * so Home opens on what to do. The charts load only when it opens.
 */
export function SalesDetails({
  data,
  periodText,
  live,
  day,
  asOf,
  cardOn,
}: {
  data: HomePeriodData;
  periodText: string;
  live: boolean;
  day: string | null;
  asOf: Date;
  cardOn: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        render={
          <Button
            variant="outline"
            className="h-11 w-full justify-between bg-card text-sm font-bold"
          />
        }
      >
        {open ? W.less : W.more}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            'transition-transform duration-base motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="grid grid-cols-1 gap-3 pt-3 md:gap-4 md:pt-4 lg:grid-cols-2">
        <p className="text-xs text-muted-foreground lg:col-span-2">{W.dayRule}</p>
        <SalesCard
          data={data}
          periodText={periodText}
          live={live}
          asOf={asOf}
          className="lg:col-span-2"
        />
        <WhereCard money={data.money} live={live} day={day} periodText={periodText} />
        <MixCard data={data} periodText={periodText} cardOn={cardOn} />
      </CollapsibleContent>
    </Collapsible>
  );
}
