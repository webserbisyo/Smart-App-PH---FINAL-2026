import { PrinterIcon } from 'lucide-react';
import { settingsWords } from '@smartapp/core';
import { ToggleGroup, ToggleGroupItem } from '@smartapp/ui/components/toggle-group';
import { notify } from '@smartapp/ui/compositions/notify';
import {
  TICKET_PAPERS,
  saveTicketPaper,
  useTicketPaper,
  type TicketPaper,
} from '@/app/orders/ticket-paper';
import { SettingsCard } from './settings-ui.js';

const W = settingsWords.ordering;

/**
 * "Printed tickets" (T131): the paper this laptop or phone prints order tickets on. It saves at once and only
 * on this device (each counter has its own printer), so it sits outside the page's Save bar.
 */
export function TicketPaperCard() {
  const paper = useTicketPaper();

  function choose(next: TicketPaper) {
    if (next === paper) return;
    saveTicketPaper(next);
    notify({ title: W.paperSaved(W.paper[next]), tone: 'success' });
  }

  return (
    <SettingsCard title={W.printCard} description={W.printLine}>
      <div className="flex flex-col gap-2">
        <p id="ticket-paper-label" className="flex items-center gap-2 text-sm font-medium">
          <PrinterIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          {W.paperLabel}
        </p>
        <ToggleGroup
          value={[paper]}
          onValueChange={(value) => {
            const next = TICKET_PAPERS.find((p) => p === value[0]);
            if (next) choose(next);
          }}
          aria-labelledby="ticket-paper-label"
          className="flex-wrap justify-start"
        >
          {TICKET_PAPERS.map((p) => (
            <ToggleGroupItem key={p} value={p} className="h-11 px-4 text-sm font-semibold md:h-9">
              {W.paper[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{W.paperHelp[paper]}</p>
        <p className="text-xs text-muted-foreground">{W.printerNote}</p>
      </div>
    </SettingsCard>
  );
}
