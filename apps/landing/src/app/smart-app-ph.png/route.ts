import { ImageResponse } from 'next/og';
import { planWords } from '@smartapp/core/plan-words.js';
import { readTrialDays } from '@/plan-offer';
import { PLATFORM_PICTURE_SIZE, platformPicture } from '@smartapp/ui/lib/platform-picture';

// The share picture from T213, drawn by the same code as the storefront's. Made at build time and again at
// most every hour, with the free trial days from Super Admin › Setup (T261).
export const dynamic = 'force-static';
export const revalidate = 3600;

export async function GET(): Promise<Response> {
  return new ImageResponse(platformPicture(planWords.headline, await readTrialDays()), {
    ...PLATFORM_PICTURE_SIZE,
    headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
  });
}
