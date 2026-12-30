import { drawDoc } from '../print/draw-doc.js';
import { PAPER_DOTS } from '../print/print-doc.js';
import { ticketDoc, type TicketFacts } from '../print/ticket-doc.js';
import type { TicketPaper } from './ticket-paper.js';

/**
 * The printed ticket as a picture (T170), for owners whose phone can't reach their printer from the browser
 * (every iPhone): saved to Photos and printed from the printer's own app, which prints a picture dot for dot. As wide
 * as the roll prints: 48 mm on a 58 mm roll, 72 mm on an 80 mm roll and for A4.
 */
export const TICKET_PICTURE_WIDTH: Record<TicketPaper, number> = {
  ...PAPER_DOTS,
  a4: PAPER_DOTS['80'],
};

export interface TicketPictureInput extends TicketFacts {
  paper: TicketPaper;
}

/** The ticket picture as a PNG blob. */
export function drawTicketPicture({ paper, ...facts }: TicketPictureInput): Promise<Blob> {
  return drawDoc(ticketDoc(facts), TICKET_PICTURE_WIDTH[paper]);
}
