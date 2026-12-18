import { redirect } from 'next/navigation';
import { PLANS_PATH } from '@smartapp/core/plan-words.js';

// The platform root opens the landing page (T184): one public page that says what Smart App PH is, with the
// sample shops, the Starter price and sign-up. A shop's own address never reaches here (proxy.ts rewrites it).
export default function PlatformPage() {
  redirect(PLANS_PATH);
}
