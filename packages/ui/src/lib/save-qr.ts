// Save a payment QR picture to the phone (decisions T107, T156), shared by the storefront's checkout and
// receipt and the owner's Plan › Pay. GCash's own steps for paying online are: save or screenshot the QR,
// then Upload QR in the app.

// A PNG of the QR, because some payment apps can't read a WebP from the gallery.
async function qrPng(src: string): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('unreadable_image');
  ctx.drawImage(img, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('unreadable_image'))),
      'image/png',
    ),
  );
}

/** The share sheet's "Save image" where the phone has one, otherwise a download. */
export async function saveQr(src: string, name: string): Promise<'saved' | 'cancelled'> {
  return savePicture(await qrPng(src), name);
}

/**
 * Save a PNG picture (T170: also the owner's ticket picture and the App QR): the share sheet's Save Image
 * where the device has one, otherwise a download. `phoneOnly` keeps computers on a plain download. A share
 * the browser refuses (the tap was too long ago) falls back to the download too.
 */
export async function savePicture(
  blob: Blob,
  name: string,
  options: { phoneOnly?: boolean } = {},
): Promise<'saved' | 'cancelled'> {
  const file = new File([blob], `${name.replace(/[^\w -]/g, '')}.png`, { type: 'image/png' });
  const phone = !options.phoneOnly || window.matchMedia('(pointer: coarse)').matches;
  if (phone && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      if (!(err instanceof DOMException && err.name === 'NotAllowedError')) throw err;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return 'saved';
}
