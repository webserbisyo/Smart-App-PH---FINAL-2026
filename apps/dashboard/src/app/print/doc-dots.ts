import { qrMatrix } from '@smartapp/ui/lib/qr-matrix';
import { type Dots, logoSide, pictureDots, qrDots, stampDots } from './dots.js';
import type { DocDots } from './escpos.js';
import { fitInside, type PrintBlock, type PrintDoc, type RollPaper } from './print-doc.js';

/** The logo as dots; null when it can't load or its address does not let us read it, and the receipt goes on without. */
async function logoDots(src: string, paper: RollPaper): Promise<Dots | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    await img.decode();
    const { width, height } = fitInside(img.naturalWidth, img.naturalHeight, logoSide(paper));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return pictureDots(ctx.getImageData(0, 0, width, height).data, width, height, paper);
  } catch {
    return null;
  }
}

/** Every picture of a paper as dots, ready for the printer. */
export async function docDots(doc: PrintDoc, paper: RollPaper): Promise<DocDots> {
  const found = new Map<PrintBlock, Dots>();
  await Promise.all(
    doc.map(async (block) => {
      if (block.kind === 'qr') found.set(block, qrDots(await qrMatrix(block.value), paper));
      if (block.kind === 'stamps') found.set(block, stampDots(block.have, block.goal, paper));
      if (block.kind === 'logo') {
        const logo = await logoDots(block.src, paper);
        if (logo) found.set(block, logo);
      }
    }),
  );
  return found;
}
