import { ImageResponse } from 'next/og';
import { planWords } from '@smartapp/core/plan-words.js';
import { PLATFORM_PICTURE_SIZE, platformPicture } from '@smartapp/ui/lib/platform-picture';

// The landing page's link preview picture (T213). The address has a dot in it, so no shop link can ever take
// it, and on a shop's own address the proxy leaves it alone.
export function GET(): Response {
  return new ImageResponse(platformPicture(planWords.headline), {
    ...PLATFORM_PICTURE_SIZE,
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
  });
}
