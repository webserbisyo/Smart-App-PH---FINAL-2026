import { CheckIcon, CircleAlertIcon, CircleHelpIcon } from 'lucide-react';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { gapText } from './drawer-text.js';

/** "Exact", "₱50 short", "₱5 extra" or "Not counted", each with its icon. Missing money is the only red one. */
export function DrawerResult({ gap }: { gap: number | null }) {
  const Icon = gap === null ? CircleHelpIcon : gap === 0 ? CheckIcon : CircleAlertIcon;
  return (
    <Badge
      variant={
        gap === null
          ? 'secondary'
          : gap === 0
            ? 'success-light'
            : gap < 0
              ? 'destructive-light'
              : 'warning-light'
      }
      radius="full"
      size="lg"
      className="tabular-nums"
    >
      <Icon aria-hidden="true" />
      {gapText(gap)}
    </Badge>
  );
}
