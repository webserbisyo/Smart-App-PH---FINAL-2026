import { permanentRedirect } from 'next/navigation';

// The landing page lives at the root since T213. Old links (Settings › Plan, posters, chats) and their
// #price anchors keep working: browsers carry the anchor across this permanent redirect.
export default function PlansPage() {
  permanentRedirect('/');
}
