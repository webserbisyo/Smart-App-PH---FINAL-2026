import { PlusIcon } from 'lucide-react';
import { Button } from '@smartapp/ui/components/button';
import { PhoneActions } from '@/app/shell/phone-title';

/**
 * The phone's Add button on every Menu tab, in the top bar (T194): it used to float over the list and
 * covered the last rows. Laptops show the same action beside the tabs.
 */
export function PhoneAddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <PhoneActions>
      <Button type="button" size="icon" aria-label={label} className="size-11" onClick={onClick}>
        <PlusIcon className="size-5" />
      </Button>
    </PhoneActions>
  );
}
