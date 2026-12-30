'use client';

import { AlertTriangleIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { formatPeso, QTY_MAX, words, orderFlowWords } from '@smartapp/core';
import { Alert, AlertDescription } from '@smartapp/ui/components/reui/alert';
import { Button } from '@smartapp/ui/components/button';
import { Hitbox } from '@smartapp/ui/components/hitbox';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@smartapp/ui/components/item';
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@smartapp/ui/components/reui/number-field';
import { ShopImage } from '@smartapp/ui/compositions/shop-image';
import { notify } from '@smartapp/ui/compositions/notify';
import type { BasketApi } from '@smartapp/data';
import { isFixableProblem, lineProblemMessage } from '../basket-rules';
import type { LineProblem } from '@smartapp/core';
import type { BasketRow } from './use-basket-view';

export interface BasketLineProps {
  row: BasketRow;
  basket: BasketApi;
  // Opens the item sheet with this line's picks (T127).
  onEdit?: ((row: BasketRow) => void) | undefined;
}

function isSoldOut(problem: LineProblem): boolean {
  return problem.code === 'sold_out' || problem.code === 'sold_out_today';
}

// One basket line: patterns c-item-2 (row), c-number-field-2 (quantity), c-button-24 (remove) and c-alert-7 (flagged line).
export function BasketLine({ row, basket, onEdit }: BasketLineProps) {
  function remove() {
    const undo = basket.removeWithUndo(row.identity);
    if (!undo) return;
    notify({
      title: words.basket.removed(row.name),
      action: { label: words.basket.undo, onClick: undo },
    });
  }

  const firstProblem = row.problems[0];

  return (
    <div className="flex flex-col gap-1.5">
      <Item className={`items-start gap-3 p-0 ${row.isFlagged ? 'opacity-90' : ''}`}>
        <ItemMedia className="size-20 shrink-0 overflow-hidden rounded-xl">
          <ShopImage
            src={row.photo}
            alt=""
            ratio="1:1"
            sizes="80px"
            fallbackText={row.name}
            className="size-20"
          />
        </ItemMedia>

        {/* As tall as the photo: name and price on top, the buttons on its bottom edge. */}
        <ItemContent className="min-h-20 min-w-0 flex-1 justify-between gap-1">
          <div className="flex w-full flex-col gap-0.5">
            <ItemTitle className="w-full items-start justify-between gap-2">
              <span
                className={`line-clamp-2 min-w-0 flex-1 font-semibold ${
                  row.isFlagged ? 'text-muted-foreground line-through' : 'text-foreground'
                }`}
              >
                {row.name}
              </span>
              <span
                className={`shrink-0 text-sm font-semibold whitespace-nowrap tabular ${
                  row.isFlagged ? 'text-muted-foreground line-through' : ''
                }`}
              >
                {formatPeso(row.lineTotal)}
              </span>
            </ItemTitle>

            {row.details ? (
              <ItemDescription className="line-clamp-2 text-xs">{row.details}</ItemDescription>
            ) : null}

            {row.note ? (
              <ItemDescription className="line-clamp-2 text-xs italic">
                “{row.note}”
              </ItemDescription>
            ) : null}
          </div>

          <ItemActions className="w-full items-center justify-between gap-2">
            {row.isFlagged ? (
              <span className="text-xs text-muted-foreground">{words.basket.qty(row.qty)}</span>
            ) : (
              <>
                <div className="-ml-2 flex items-center">
                  {onEdit && row.canEdit ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-9 gap-1 px-2 text-xs text-muted-foreground"
                      aria-label={orderFlowWords.editItem(row.name)}
                      onClick={() => onEdit(row)}
                    >
                      <PencilIcon aria-hidden="true" className="size-3.5" />
                      {orderFlowWords.edit}
                    </Button>
                  ) : null}
                  <Hitbox
                    size="lg"
                    render={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="text-muted-foreground hover:text-destructive-text"
                        aria-label={words.basket.remove(row.name)}
                        onClick={remove}
                      >
                        <Trash2Icon aria-hidden="true" className="size-4" />
                      </Button>
                    }
                  />
                </div>
                <NumberField
                  value={row.qty}
                  min={1}
                  max={QTY_MAX}
                  size="sm"
                  className="w-28 shrink-0"
                  onValueChange={(value) => {
                    if (value !== null) basket.setQty(row.identity, value);
                  }}
                >
                  <NumberFieldGroup>
                    <NumberFieldDecrement />
                    <NumberFieldInput
                      aria-label={words.basket.quantity(row.name)}
                      className="text-base"
                    />
                    <NumberFieldIncrement />
                  </NumberFieldGroup>
                </NumberField>
              </>
            )}
          </ItemActions>
        </ItemContent>
      </Item>

      {/* Flagged line alert (c-alert-7 pattern) */}
      {firstProblem ? (
        <Alert
          variant="warning"
          className="flex flex-col gap-2 rounded-lg border-warning/30 bg-warning/10 p-2.5 text-xs text-warning-foreground"
        >
          <div className="flex items-start gap-2">
            <AlertTriangleIcon className="size-4 shrink-0 text-warning" aria-hidden="true" />
            <AlertDescription className="flex-1 font-medium">
              {lineProblemMessage(firstProblem, row.oldPrice, row.newPrice)}
            </AlertDescription>
          </div>

          <div className="flex items-center gap-2 pl-6">
            <Button
              size="xs"
              variant="outline"
              className="h-7 text-xs text-foreground hover:text-foreground"
              onClick={remove}
            >
              {words.basket.remove(row.name)}
            </Button>
            {/* One tap to what is still there (T235). */}
            {row.fit ? (
              <Button
                size="xs"
                variant="default"
                className="h-7 text-xs"
                onClick={() => basket.setQty(row.identity, row.fit ?? 1)}
              >
                {orderFlowWords.makeIt(row.fit)}
              </Button>
            ) : onEdit &&
              row.canEdit &&
              (isFixableProblem(firstProblem) || isSoldOut(firstProblem)) ? (
              <Button
                size="xs"
                variant="default"
                className="h-7 text-xs"
                aria-label={orderFlowWords.editItem(row.name)}
                onClick={() => onEdit(row)}
              >
                {orderFlowWords.edit}
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}
    </div>
  );
}
