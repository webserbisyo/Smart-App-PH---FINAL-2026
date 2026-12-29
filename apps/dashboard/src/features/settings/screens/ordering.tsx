import * as React from 'react';
import {
  BookingRulesSchema,
  ORDER_TYPES,
  ordersWords,
  settingsWords,
  words,
  type OrderType,
  type OrderingSettings,
  type OwnerSettings,
} from '@smartapp/core';
import { useSaveOrdering } from '@smartapp/data';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@smartapp/ui/components/alert-dialog';
import { Card } from '@smartapp/ui/components/card';
import { Switch } from '@smartapp/ui/components/switch';
import { cn } from 'cn';
import {
  BOOKING_RULE_FIELDS,
  BookingRulesFields,
  type BookingRuleField,
} from '@/app/booking-rules-fields';
import { ORDER_TYPE_ICON } from '@/app/orders/order-type-icons';
import { TYPE_LOOK } from '@/app/orders/type-look';
import { useShop } from '@/app/shop';
import { OrderingPreview } from '../ordering-preview.js';
import { CardHead, RowsCard } from '../settings-row.js';
import { SaveBar, SettingsPage, WithSettings, useDraft, useSectionSave } from '../settings-ui.js';
import { TicketPaperCard } from '../ticket-paper-card.js';

const W = settingsWords.ordering;
export function OrderingSettingsScreen() {
  return <WithSettings>{(settings) => <OrderingForm settings={settings} />}</WithSettings>;
}

function OrderingForm({ settings }: { settings: OwnerSettings }) {
  const shop = useShop();
  const { draft, setDraft, dirty, reset } = useDraft<OrderingSettings>(settings.ordering);
  const saveOrdering = useSaveOrdering();
  const section = useSectionSave(settingsWords.sectionTitles.ordering);
  const [confirmOff, setConfirmOff] = React.useState<'pickup' | 'delivery' | null>(null);

  const parsed = BookingRulesSchema.safeParse(draft.rules);
  const errors: Partial<Record<BookingRuleField, string>> = {};
  if (!parsed.success)
    for (const issue of parsed.error.issues) {
      const key = BOOKING_RULE_FIELDS.find((k) => k === issue.path[0]);
      if (key) errors[key] = ordersWords.bookingRules.fieldError[key];
    }
  const valid = parsed.success && draft.orderTypes.length > 0;

  const setType = (type: OrderType, on: boolean) =>
    setDraft((d) => ({
      ...d,
      orderTypes: on
        ? ORDER_TYPES.filter((t) => t === type || d.orderTypes.includes(t))
        : d.orderTypes.filter((t) => t !== type),
    }));

  const toggle = (type: OrderType, on: boolean) => {
    // Booked orders stay; the owner hears that before turning pickup or delivery off.
    if (!on && (type === 'pickup' || type === 'delivery') && settings.booked[type] > 0) {
      setConfirmOff(type);
      return;
    }
    setType(type, on);
  };

  const onlyOne = draft.orderTypes.length === 1;

  return (
    <SettingsPage
      id="ordering"
      preview={
        parsed.success ? (
          <OrderingPreview slug={shop.slug} rules={parsed.data} orderTypes={draft.orderTypes} />
        ) : undefined
      }
      previewNote={W.pvNote}
      aside={null}
    >
      <Card className="gap-3 p-4">
        <CardHead title={W.typesCard} />
        <ul className="grid gap-2.5 sm:grid-cols-3">
          {ORDER_TYPES.map((type) => {
            const on = draft.orderTypes.includes(type);
            const last = on && onlyOne;
            const Icon = ORDER_TYPE_ICON[type];
            const id = `type-${type}`;
            return (
              <li
                key={type}
                className="flex min-w-0 items-center gap-3 rounded-2xl bg-muted/60 p-3 sm:flex-wrap sm:justify-between sm:gap-y-2.5 sm:p-3.5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5',
                    on ? TYPE_LOOK[type].soft : 'bg-muted text-muted-foreground',
                  )}
                >
                  <Icon />
                </span>
                <label
                  htmlFor={id}
                  className="flex min-w-0 flex-1 flex-col gap-0.5 sm:order-last sm:basis-full"
                >
                  <span className="text-sm font-bold text-foreground">
                    {words.shop.orderType[type]}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {last ? W.lastType : W.typeHelp[type]}
                  </span>
                </label>
                <Switch
                  id={id}
                  checked={on}
                  disabled={last}
                  onCheckedChange={(next) => toggle(type, next)}
                />
              </li>
            );
          })}
        </ul>
      </Card>

      <RowsCard title={W.timingCard}>
        <div className="px-4">
          <BookingRulesFields
            value={draft.rules}
            onChange={(rules) => setDraft((d) => ({ ...d, rules }))}
            errors={errors}
          />
        </div>
      </RowsCard>

      <TicketPaperCard />

      <AlertDialog
        open={confirmOff !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmOff(null);
        }}
      >
        <AlertDialogContent>
          {confirmOff ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {W.confirmOffTitle(words.shop.orderType[confirmOff])}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {W.confirmOffBody(settings.booked[confirmOff], words.shop.orderType[confirmOff])}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{W.keepOn}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setType(confirmOff, false);
                    setConfirmOff(null);
                  }}
                >
                  {W.turnOff}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>

      <SaveBar
        dirty={dirty}
        valid={valid}
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
        }}
        onSave={() => void section.save(() => saveOrdering.mutateAsync(draft))}
      />
    </SettingsPage>
  );
}
