import { FlaskConicalIcon } from 'lucide-react';
import { adminWords, offlineWords, TEST_PLAN_ACTIONS, type AdminShopDetail } from '@smartapp/core';
import { useSetOfflineSales, useSetTestShop, useTestPlan } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@smartapp/ui/components/field';
import { Switch } from '@smartapp/ui/components/switch';
import { notify } from '@smartapp/ui/compositions/notify';
import { useOnlineStatus } from '@/app/use-online-status';
import { failed } from './failed.js';

const P = adminWords.panel;

/** A test shop (T118 Q7): the founder's own tries never reach Meta or Today's money. */
export function TestShopSwitch({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const set = useSetTestShop();
  return (
    <Field orientation="horizontal" className="rounded-xl border border-border p-3">
      <FieldContent>
        <FieldLabel htmlFor="shop-test">{P.testShop}</FieldLabel>
        <FieldDescription>{P.testShopLine}</FieldDescription>
      </FieldContent>
      <Switch
        id="shop-test"
        checked={shop.isTest}
        disabled={!online || set.isPending}
        onCheckedChange={(isTest) =>
          void set
            .mutateAsync({ shopId: shop.id, isTest })
            .then(() => notify({ title: isTest ? P.testOn : P.testOff, tone: 'success' }))
            .catch(failed)
        }
      />
    </Field>
  );
}

/**
 * Sell without internet (decision 14A, T182): only a test or sample shop may have it on until the pilot, so
 * the switch is locked for a real shop that has it off. Off turns every phone of the shop off.
 */
export function OfflineSalesSwitch({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const set = useSetOfflineSales();
  const allowed = shop.isTest || shop.hasDemoData;
  return (
    <Field orientation="horizontal" className="rounded-xl border border-border p-3">
      <FieldContent>
        <FieldLabel htmlFor="shop-offline">{offlineWords.admin.switchLabel}</FieldLabel>
        <FieldDescription>
          {allowed ? offlineWords.admin.switchLine : offlineWords.admin.switchTestOnly}
        </FieldDescription>
      </FieldContent>
      <Switch
        id="shop-offline"
        checked={shop.offlineSales}
        disabled={!online || set.isPending || (!allowed && !shop.offlineSales)}
        onCheckedChange={(on) =>
          void set
            .mutateAsync({ shopId: shop.id, on })
            .then(() =>
              notify({
                title: on ? offlineWords.admin.switchOn : offlineWords.admin.switchOff,
                tone: 'success',
              }),
            )
            .catch(failed)
        }
      />
    </Field>
  );
}

/**
 * Billing Test tools (T140): staging and sample data only, on a live test shop. Each button moves the plan
 * (or adds a waiting payment, or sends today's reminder) so every state can be seen; Approve, Reject, Undo
 * and Void stay the real buttons above.
 */
export function TestTools({ shop }: { shop: AdminShopDetail }) {
  const online = useOnlineStatus();
  const run = useTestPlan();
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-3">
      <div className="flex items-start gap-2">
        <FlaskConicalIcon className="mt-0.5 size-4 text-muted-foreground" />
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold text-foreground">{P.testTools}</h3>
          <p className="text-sm text-muted-foreground">{P.testToolsLine}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {TEST_PLAN_ACTIONS.map((action) => (
          <Button
            key={action}
            variant="outline"
            className="h-11 justify-start md:h-9"
            disabled={!online || run.isPending}
            onClick={() =>
              void run
                .mutateAsync({ shopId: shop.id, action })
                .then(() => notify({ title: P.testDone, tone: 'success' }))
                .catch(failed)
            }
          >
            {P.testActions[action]}
          </Button>
        ))}
      </div>
    </section>
  );
}
