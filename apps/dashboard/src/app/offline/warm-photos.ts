// Menu photos for selling offline (T190): after the phone saves its menu copy, it loads each item's
// first photo once, so the worker keeps it (photos cache, newest 150) and New order shows real photos
// with no internet. A real upload is one file; a sample photo has sizes and formats, so the smallest
// one the browser prefers is loaded and the worker serves it for any other size of the same photo.
import { imageSources, srcsetUrls, type OfflinePack } from '@smartapp/core';
import { categoryIconUrl, iconPath } from '@smartapp/core/icons';

const MAX = 150;
const AT_ONCE = 4;

export function menuPhotoUrls(pack: OfflinePack, origin: string): string[] {
  const urls: string[] = [];
  for (const item of pack.shop.catalog.items) {
    const sources = imageSources(item.photos[0], origin);
    if (!sources) continue;
    const first = srcsetUrls(sources.avif || sources.webp)[0];
    if (first && !first.startsWith('data:') && !urls.includes(first)) urls.push(first);
    if (urls.length >= MAX) break;
  }
  // The category chips' icons too, and the plain icon they fall back to.
  const clean = origin.replace(/\/+$/, '');
  // The app's own mark in the side bar is a picture as well.
  const icons = [`${clean}${iconPath('other', 'flat')}`, '/brand/smartappph-mark-gradient.webp'];
  for (const category of pack.shop.catalog.categories) {
    const icon = category.icon;
    if (typeof icon === 'object' && icon?.kind === 'image') {
      const sources = imageSources(icon.ref, origin);
      const first = sources ? srcsetUrls(sources.avif || sources.webp)[0] : undefined;
      if (first && !first.startsWith('data:')) icons.push(first);
    } else {
      const url = categoryIconUrl(icon, undefined, origin);
      if (url) icons.push(url);
    }
  }
  for (const url of icons) if (!urls.includes(url)) urls.push(url);
  return urls.slice(0, MAX);
}

function load(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = url;
  });
}

/** Loads the photos a few at a time, in the background; failures are skipped. */
export async function warmMenuPhotos(urls: readonly string[]): Promise<void> {
  for (let i = 0; i < urls.length; i += AT_ONCE) {
    await Promise.all(urls.slice(i, i + AT_ONCE).map(load));
  }
}
