import * as React from 'react';
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon } from 'lucide-react';
import { isShopSlug, shopLinkWords, SHOP_SLUG_MIN, typedSlug } from '@smartapp/core';
import { useSlugFree } from '@smartapp/data';
import { Field, FieldLabel } from '@smartapp/ui/components/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@smartapp/ui/components/input-group';
import { cn } from 'cn';
import { SHOP_LINK_FRAME } from './shop-link.js';
import { useDebouncedValue } from './use-search-text.js';

const W = shopLinkWords;

export interface SlugTry {
  text: string;
  setText: (text: string) => void;
  /** What will be saved: the typed name without a dash at its end. */
  slug: string;
  /** It may be saved: another link than now, well formed, and not known to be taken. */
  ready: boolean;
  tone: 'quiet' | 'good' | 'bad';
  line: string;
  checking: boolean;
}

/** A link being typed: kept to what a link may hold, and looked up once the typing stops (T263). */
export function useSlugTry(now: string, oldSlugs: readonly string[]): SlugTry {
  const [text, setText] = React.useState(now);
  const slug = text.replace(/-+$/, '');
  const settled = useDebouncedValue(slug);
  const valid = isShopSlug(slug);
  const same = slug === now;
  const mine = oldSlugs.includes(slug);
  const ask = valid && !same && !mine;
  const check = useSlugFree(settled, ask && settled === slug);
  const checking = ask && (settled !== slug || check.isLoading);
  const taken = ask && !checking && check.data === false;
  const state = (): Pick<SlugTry, 'tone' | 'line'> => {
    if (slug.length < SHOP_SLUG_MIN || !valid) return { tone: 'bad', line: W.tooShort };
    if (same) return { tone: 'quiet', line: W.same };
    if (mine) return { tone: 'good', line: W.yoursBefore };
    if (checking) return { tone: 'quiet', line: W.checking };
    if (taken) return { tone: 'bad', line: W.taken };
    if (check.isError) return { tone: 'quiet', line: W.checkFailed };
    return { tone: 'good', line: W.free };
  };
  return {
    text,
    setText: (value) => setText(typedSlug(value)),
    slug,
    ready: valid && !same && !checking && !taken,
    checking,
    ...state(),
  };
}

/** The box for the name, with the fixed part of the address beside it and one line that says if it is free. */
export function ShopLinkField({ id, label, use }: { id: string; label: string; use: SlugTry }) {
  return (
    <Field data-invalid={use.tone === 'bad' ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup className="h-12">
        {SHOP_LINK_FRAME.before ? (
          <InputGroupAddon>
            <InputGroupText className="max-w-36 truncate">{SHOP_LINK_FRAME.before}</InputGroupText>
          </InputGroupAddon>
        ) : null}
        <InputGroupInput
          id={id}
          className="h-full text-base font-semibold md:text-base"
          value={use.text}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${id}-line`}
          aria-invalid={use.tone === 'bad' ? true : undefined}
          onChange={(e) => use.setText(e.target.value)}
        />
        {SHOP_LINK_FRAME.after ? (
          <InputGroupAddon align="inline-end">
            <InputGroupText>{SHOP_LINK_FRAME.after}</InputGroupText>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
      <p
        id={`${id}-line`}
        aria-live="polite"
        className={cn(
          'flex min-h-5 items-start gap-1.5 text-sm [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0',
          use.tone === 'quiet' && 'text-muted-foreground',
          use.tone === 'good' && 'text-success-text',
          use.tone === 'bad' && 'text-destructive-text',
        )}
      >
        {use.checking ? (
          <LoaderCircleIcon
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />
        ) : use.tone === 'good' ? (
          <CircleCheckIcon aria-hidden="true" />
        ) : use.tone === 'bad' ? (
          <CircleAlertIcon aria-hidden="true" />
        ) : null}
        {use.line}
      </p>
    </Field>
  );
}
