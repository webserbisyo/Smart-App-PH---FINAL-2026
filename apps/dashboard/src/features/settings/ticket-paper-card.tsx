import * as React from 'react';
import { PrinterIcon } from 'lucide-react';
import { settingsWords } from '@smartapp/core';
import { notify } from '@smartapp/ui/compositions/notify';
import { useFormFactor } from '@smartapp/ui/hooks/use-form-factor';
import { ChoiceChips } from '@/app/choice-chips';
import {
  TICKET_PAPERS,
  saveTicketPaper,
  useTicketPaper,
  type TicketPaper,
} from '@/app/orders/ticket-paper';
import { EditButton, RowsCard, SettingsRow } from './settings-row.js';

const W = settingsWords.ordering;

/**
 * "Order tickets" (T131): the paper this laptop or phone prints order tickets on. It saves at once and only
 * on this device (each counter has its own printer), so it sits outside the page's Save bar.
 */
export function TicketPaperCard() {
  const paper = useTicketPaper();
  const [open, setOpen] = React.useState(false);
  const title = W.paperHere[useFormFactor() === 'phone' ? 'phone' : 'computer'];

  function choose(next: TicketPaper) {
    saveTicketPaper(next);
    notify({ title: W.paperSaved(W.paper[next]), tone: 'success' });
  }

  return (
    <RowsCard title={W.printCard}>
      <SettingsRow
        icon={<PrinterIcon />}
        title={title}
        line={W.paperLine(W.paper[paper], W.paperHelp[paper])}
        action={
          <EditButton
            name={title}
            label={W.changePaper}
            open={open}
            controls="ticket-paper"
            onClick={() => setOpen(!open)}
          />
        }
      >
        {open ? (
          <div id="ticket-paper" className="flex flex-col gap-2.5">
            <ChoiceChips
              label={title}
              choices={TICKET_PAPERS.map((p) => ({ value: p, label: W.paper[p] }))}
              value={paper}
              onChange={choose}
            />
            <p className="text-xs text-muted-foreground">{W.printerNote}</p>
          </div>
        ) : null}
      </SettingsRow>
    </RowsCard>
  );
}
