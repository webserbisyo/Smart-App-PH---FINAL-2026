import * as React from 'react';
import { Link } from '@tanstack/react-router';
import { GiftIcon, MapPinOffIcon, PlusIcon, Trash2Icon, TruckIcon } from 'lucide-react';
import {
  distanceRowProblems,
  formatPeso,
  nextDistanceRow,
  settingsWords,
  type DeliverySettings,
  type DistanceRow,
  type OwnerSettings,
} from '@smartapp/core';
import { useSaveDelivery } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { Card } from '@smartapp/ui/components/card';
import { Switch } from '@smartapp/ui/components/switch';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';
import { Notice } from '@/app/notice';
import { PageEmpty } from '@/app/page-state';
import { PesoInput } from '@/app/peso-input';
import { useShop } from '@/app/shop';
import { useNarrow } from '@/app/use-narrow';
import { CardHead, RowsCard, SettingsRow } from '../settings-row.js';
import { SaveBar, SettingsPage, WithSettings, useDraft, useSectionSave } from '../settings-ui.js';
import { DeliveryRoad } from './road.js';
import {
  ColumnNames,
  DistanceCells,
  ShortRow,
  Problem,
  TableRow,
  ZoneCells,
  rowName,
  rowProblem,
  zoneProblem,
  type Zone,
} from './rows.js';
import { TryDistance } from './try-distance.js';

const W = settingsWords.delivery;
const MAX_ROWS = 5;
const MAX_ZONES = 20;
const FREE_FROM = 100_000;
// The four boxes and the bin of a distance row fit from here.
const TABLE_WIDTH = 480;

/** Each row starts where the row above ends, so there is never a gap (N25). */
function chain(rows: readonly DistanceRow[]): DistanceRow[] {
  let from = 0;
  return rows.map((row) => {
    const next = { ...row, fromKm: from };
    from = row.toKm;
    return next;
  });
}

export function DeliverySettingsScreen() {
  return <WithSettings>{(settings) => <DeliveryForm settings={settings} />}</WithSettings>;
}

type Editing = { kind: 'row'; index: number } | { kind: 'zone'; id: string };

/**
 * Settings › Delivery (T204): the road shows what each distance costs, the rows under it change it, and a
 * slider shows the fee a customer pays. Boxes in a table where there is room; else short rows,
 * opened one at a time.
 */
function DeliveryForm({ settings }: { settings: OwnerSettings }) {
  const shop = useShop();
  // Too narrow for boxes side by side: a phone, or a small laptop with the side menu open.
  const [cardRef, short] = useNarrow(TABLE_WIDTH);
  const { draft, setDraft, dirty, reset } = useDraft<DeliverySettings>(settings.delivery);
  const saveDelivery = useSaveDelivery();
  const section = useSectionSave(settingsWords.sectionTitles.delivery);
  // The row open in its sheet, and the area just added.
  const [editing, setEditing] = React.useState<Editing | null>(null);
  const [added, setAdded] = React.useState<string | null>(null);

  if (!settings.ordering.orderTypes.includes('delivery'))
    return (
      <SettingsPage id="delivery">
        <PageEmpty
          variant="box"
          icon={<TruckIcon />}
          title={W.offTitle}
          description={W.offLine}
          action={
            <Button
              nativeButton={false}
              render={<Link to="/settings/ordering" />}
              className="h-11 md:h-9"
            >
              {W.openOrdering}
            </Button>
          }
        />
      </SettingsPage>
    );

  const { distance: rows, zones, freeDeliveryFrom } = draft;
  const problems = distanceRowProblems(rows);
  const valid =
    rows.every((row, i) => rowProblem(row, problems.get(i)) === null) &&
    zones.every((zone) => zoneProblem(zone) === null);

  const setRows = (distance: DistanceRow[]) =>
    setDraft((d) => ({ ...d, distance: chain(distance) }));
  const updateRow = (index: number, patch: Partial<DistanceRow>) =>
    setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const removeRow = (index: number) => setRows(rows.filter((_, i) => i !== index));
  const updateZone = (id: string, patch: Partial<Zone>) =>
    setDraft((d) => ({ ...d, zones: d.zones.map((z) => (z.id === id ? { ...z, ...patch } : z)) }));
  const removeZone = (id: string) =>
    setDraft((d) => ({ ...d, zones: d.zones.filter((z) => z.id !== id) }));

  const addRow = () => {
    setRows([...rows, nextDistanceRow(rows)]);
    if (short) setEditing({ kind: 'row', index: rows.length });
  };
  const addZone = () => {
    const id = `zone-${Date.now().toString(36)}`;
    const like = rows.at(-1);
    setDraft((d) => ({
      ...d,
      zones: [
        ...d.zones,
        { id, name: '', fee: like?.fee ?? 5000, etaText: like?.etaText ?? '30 to 45 min' },
      ],
    }));
    setAdded(id);
    if (short) setEditing({ kind: 'zone', id });
  };

  const openRow = editing?.kind === 'row' ? rows[editing.index] : undefined;
  const openZone = editing?.kind === 'zone' ? zones.find((z) => z.id === editing.id) : undefined;
  const closeSheet = () => {
    // An area closed without a name was never meant to stay.
    if (openZone && !openZone.name.trim()) removeZone(openZone.id);
    setEditing(null);
  };

  const free = (
    <PesoInput
      aria-label={W.freeFromAria}
      className="w-32 md:h-11"
      value={freeDeliveryFrom ?? 0}
      onChange={(amount) => setDraft((d) => ({ ...d, freeDeliveryFrom: amount }))}
    />
  );

  return (
    <SettingsPage
      id="delivery"
      preview={<TryDistance slug={shop.slug} delivery={draft} />}
      previewNote={rows.length > 0 ? W.pvNote : undefined}
      aside={
        // Smaller screens keep it as a card at the end of the page.
        rows.length > 0 ? (
          <section aria-label={W.calcCard} className="flex flex-col gap-2 xl:hidden">
            <h2 className="px-1 text-sm font-semibold text-muted-foreground">{W.calcCard}</h2>
            <TryDistance slug={shop.slug} delivery={draft} />
          </section>
        ) : null
      }
    >
      <Card className="gap-0 overflow-hidden py-0">
        <div ref={cardRef} className="flex flex-col gap-3.5 p-4">
          <CardHead
            title={W.distanceCard}
            line={W.distanceLine}
            action={
              rows.length < MAX_ROWS ? (
                <AddButton label={W.addRow} short={short} onClick={addRow} />
              ) : null
            }
          />
          {settings.shop.contact.pin === null ? (
            <Notice
              tone="warning"
              icon={<MapPinOffIcon className="size-4" />}
              action={
                <Button
                  variant="outline"
                  className="h-11 md:h-9"
                  nativeButton={false}
                  render={<Link to="/settings/shop" />}
                >
                  {W.openShop}
                </Button>
              }
            >
              {W.noPin}
            </Notice>
          ) : null}
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{W.noRows}</p>
          ) : (
            <DeliveryRoad rows={rows} short={short} />
          )}
          {short || rows.length === 0 ? null : (
            <div className="flex flex-col gap-2">
              <ColumnNames
                names={[
                  { text: W.distance, span: 'col-span-4' },
                  { text: W.fee, span: 'col-span-2' },
                  { text: W.eta, span: 'col-span-3' },
                  { text: W.minOrder, span: 'col-span-3' },
                ]}
              />
              <ol className="flex flex-col gap-2">
                {rows.map((row, index) => (
                  <TableRow
                    key={index}
                    removeLabel={W.removeRow(index + 1)}
                    onRemove={rows.length > 1 ? () => removeRow(index) : undefined}
                    problem={rowProblem(row, problems.get(index))}
                  >
                    <DistanceCells
                      look="cell"
                      index={index}
                      row={row}
                      invalid={problems.has(index)}
                      onChange={(patch) => updateRow(index, patch)}
                    />
                  </TableRow>
                ))}
              </ol>
            </div>
          )}
        </div>
        {short && rows.length > 0 ? (
          <ol>
            {rows.map((row, index) => (
              <ShortRow
                key={index}
                title={rowName(row)}
                line={
                  row.minOrder > 0
                    ? W.fromAmount(row.etaText, formatPeso(row.minOrder))
                    : row.etaText
                }
                fee={row.fee}
                problem={rowProblem(row, problems.get(index))}
                onOpen={() => setEditing({ kind: 'row', index })}
              />
            ))}
          </ol>
        ) : null}
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-col gap-3.5 p-4">
          <CardHead
            title={W.zonesCard}
            line={W.zonesLine}
            action={
              zones.length < MAX_ZONES ? (
                <AddButton label={W.addZone} short={short} onClick={addZone} />
              ) : null
            }
          />
          {zones.length === 0 ? (
            <p className="text-sm text-muted-foreground">{W.noZones}</p>
          ) : short ? null : (
            <div className="flex flex-col gap-2">
              <ColumnNames
                names={[
                  { text: W.zoneName, span: 'col-span-5' },
                  { text: W.fee, span: 'col-span-2' },
                  { text: W.eta, span: 'col-span-4' },
                ]}
              />
              <ul className="flex flex-col gap-2">
                {zones.map((zone) => (
                  <TableRow
                    key={zone.id}
                    removeLabel={W.removeZone(zone.name)}
                    onRemove={() => removeZone(zone.id)}
                    problem={zoneProblem(zone)}
                  >
                    <ZoneCells
                      look="cell"
                      zone={zone}
                      focus={zone.id === added}
                      onChange={(patch) => updateZone(zone.id, patch)}
                    />
                  </TableRow>
                ))}
              </ul>
            </div>
          )}
        </div>
        {short && zones.length > 0 ? (
          <ul>
            {zones.map((zone) => (
              <ShortRow
                key={zone.id}
                title={zone.name.trim() || W.newZone}
                line={zone.etaText}
                fee={zone.fee}
                problem={zoneProblem(zone)}
                onOpen={() => setEditing({ kind: 'zone', id: zone.id })}
              />
            ))}
          </ul>
        ) : null}
      </Card>

      <RowsCard>
        <SettingsRow
          icon={<GiftIcon />}
          tone="success"
          title={W.freeCard}
          titleFor="free-delivery"
          line={W.freeHelp}
          action={
            <>
              {freeDeliveryFrom !== null && !short ? free : null}
              <Switch
                id="free-delivery"
                checked={freeDeliveryFrom !== null}
                onCheckedChange={(on) =>
                  setDraft((d) => ({
                    ...d,
                    freeDeliveryFrom: on
                      ? (d.freeDeliveryFrom ?? settings.delivery.freeDeliveryFrom ?? FREE_FROM)
                      : null,
                  }))
                }
              />
            </>
          }
        >
          {freeDeliveryFrom !== null && short ? (
            <div className="flex items-center justify-between gap-3">
              <span aria-hidden="true" className="text-sm font-semibold text-muted-foreground">
                {W.freeFrom}
              </span>
              {free}
            </div>
          ) : null}
        </SettingsRow>
      </RowsCard>

      <ResponsiveDialog
        open={short && (openRow !== undefined || openZone !== undefined)}
        onOpenChange={(open) => {
          if (!open) closeSheet();
        }}
        title={openRow ? rowName(openRow) : (openZone?.name.trim() ?? '') || W.newZone}
        scroll
      >
        {openRow && editing?.kind === 'row' ? (
          <div className="flex flex-col gap-4">
            <DistanceCells
              look="field"
              index={editing.index}
              row={openRow}
              invalid={problems.has(editing.index)}
              onChange={(patch) => updateRow(editing.index, patch)}
            />
            <Problem text={rowProblem(openRow, problems.get(editing.index))} />
          </div>
        ) : null}
        {openZone ? (
          <div className="flex flex-col gap-4">
            <ZoneCells
              look="field"
              zone={openZone}
              focus={openZone.id === added}
              onChange={(patch) => updateZone(openZone.id, patch)}
            />
            <Problem text={openZone.etaText.trim() ? null : W.etaRequired} />
          </div>
        ) : null}
        <ResponsiveDialogFooter>
          <div className="flex gap-2.5">
            {openZone || rows.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                className="h-12 rounded-xl px-4 font-semibold"
                onClick={() => {
                  if (openZone) removeZone(openZone.id);
                  else if (editing?.kind === 'row') removeRow(editing.index);
                  setEditing(null);
                }}
              >
                <Trash2Icon aria-hidden="true" />
                {W.remove}
              </Button>
            ) : null}
            <Button
              type="button"
              className="h-12 min-w-0 flex-1 rounded-xl font-semibold"
              onClick={closeSheet}
            >
              {W.done}
            </Button>
          </div>
        </ResponsiveDialogFooter>
      </ResponsiveDialog>

      <SaveBar
        dirty={dirty}
        valid={valid}
        status={section.status}
        onDiscard={() => {
          reset();
          section.clear();
          setEditing(null);
        }}
        onSave={() => void section.save(() => saveDelivery.mutateAsync(draft))}
      />
    </SettingsPage>
  );
}

function AddButton({
  label,
  short,
  onClick,
}: {
  label: string;
  short: boolean;
  onClick: () => void;
}) {
  return short ? (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-11 shrink-0 rounded-xl bg-primary-soft text-primary hover:bg-primary-soft/80 hover:text-primary"
      aria-label={label}
      onClick={onClick}
    >
      <PlusIcon />
    </Button>
  ) : (
    <Button
      type="button"
      variant="outline"
      className="h-11 shrink-0 gap-1.5 rounded-xl px-3.5 font-semibold"
      onClick={onClick}
    >
      <PlusIcon aria-hidden="true" />
      {label}
    </Button>
  );
}
