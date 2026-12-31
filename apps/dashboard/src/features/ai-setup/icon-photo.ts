import { iconPath, type IconKey } from '@smartapp/core';
import { env } from '@/app/env';

const SIDE = 800;
// The icon's share of the tile, and how strong the shop's colour is behind it.
const ICON = 0.56;
const TINT = 0.16;

/**
 * The picture an item wears until it has a photo (T254): its icon on a tile in the shop's colour, drawn here and
 * uploaded like any photo, so the menu, the cart and the receipt need nothing new. Null when it can't be drawn:
 * the item then goes in with no photo, as it would by hand.
 */
export async function iconPhoto(icon: IconKey, colour: string): Promise<Blob | null> {
  try {
    const origin = env.VITE_STOREFRONT_URL.replace(/\/+$/, '');
    const answer = await fetch(`${origin}${iconPath(icon, '3d')}`, { mode: 'cors' });
    if (!answer.ok) return null;
    const picture = await createImageBitmap(await answer.blob());
    const canvas = document.createElement('canvas');
    canvas.width = SIDE;
    canvas.height = SIDE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, SIDE, SIDE);
    ctx.globalAlpha = TINT;
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, SIDE, SIDE);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = 'high';
    const scale = (SIDE * ICON) / Math.max(picture.width, picture.height);
    const width = picture.width * scale;
    const height = picture.height * scale;
    ctx.drawImage(picture, (SIDE - width) / 2, (SIDE - height) / 2, width, height);
    return await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  } catch {
    return null;
  }
}
