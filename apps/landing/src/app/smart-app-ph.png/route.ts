import { ImageResponse } from 'next/og';
import { planWords } from '@smartapp/core/plan-words.js';
import { PLATFORM_PICTURE_SIZE, platformPicture } from '@smartapp/ui/lib/platform-picture';

// The share picture from T213, drawn by the same code as the storefront's and made once at build time.
export const dynamic = 'force-static';

export function GET(): Response {
  return new ImageResponse(platformPicture(planWords.headline), {
    ...PLATFORM_PICTURE_SIZE,
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
  });
}
