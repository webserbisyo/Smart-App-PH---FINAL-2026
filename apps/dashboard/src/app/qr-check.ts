// The payment QR check (T156): before a QR photo is saved, read the code in it on this device, so a
// wrong photo (a selfie, a screenshot of the whole app with a tiny code) is caught before a customer
// tries to pay. jsQR (Apache-2.0) is loaded only here, when an owner or the founder uploads a QR.

export type QrCheck =
  | { found: true; qrPh: boolean }
  // `unread` when this device could not open the photo at all; the upload step then says why.
  | { found: false; unread?: boolean };

// Big enough for a phone screenshot's code, small enough to read in well under a second.
const MAX_SIDE = 1200;

/** QR Ph (and other EMVCo payment QRs) start "000201" and carry a CRC at "6304". */
export function isQrPhPayload(text: string): boolean {
  return /^000201/.test(text) && /6304[0-9A-Fa-f]{4}$/.test(text);
}

async function pixels(file: Blob): Promise<ImageData | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return ctx.getImageData(0, 0, width, height);
}

export async function checkQr(file: Blob): Promise<QrCheck> {
  let image: ImageData | null;
  try {
    image = await pixels(file);
  } catch {
    return { found: false, unread: true };
  }
  if (!image) return { found: false, unread: true };
  const { default: jsQR } = await import('jsqr');
  const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
  if (!code?.data) return { found: false };
  return { found: true, qrPh: isQrPhPayload(code.data) };
}
