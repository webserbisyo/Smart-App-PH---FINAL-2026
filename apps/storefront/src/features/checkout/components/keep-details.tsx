'use client';

import { useEffect, useState, type RefObject } from 'react';
import Link from 'next/link';
import { keepDetailsWords, type MemberAccount } from '@smartapp/core';
import { useSaveMyDetails } from '@smartapp/data';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import { Field, FieldLabel } from '@smartapp/ui/components/field';

const W = keepDetailsWords;

/**
 * A member typed something else for this order (T217): a new name can go on the account too, once the order
 * is placed; a new mobile or email is changed in the account, where it is checked. Loaded only then.
 */
export default function KeepDetails({
  slug,
  member,
  name,
  contact,
  placedRef,
}: {
  slug: string;
  member: MemberAccount;
  /** The new name, or empty when it is the account's. */
  name: string;
  /** The mobile or email is not the account's. */
  contact: boolean;
  /** Checkout calls this once the order went through. */
  placedRef: RefObject<(() => void) | null>;
}) {
  const save = useSaveMyDetails(slug);
  const [keep, setKeep] = useState(false);
  const next = name.trim();

  useEffect(() => {
    placedRef.current =
      keep && next ? () => save.mutate({ name: next, phone: member.phone, proof: null }) : null;
    return () => {
      placedRef.current = null;
    };
  });

  return (
    <div className="flex flex-col gap-1">
      {next ? (
        <Field orientation="horizontal" className="min-h-11 items-center">
          <Checkbox id="checkout-keep" checked={keep} onCheckedChange={setKeep} />
          <FieldLabel htmlFor="checkout-keep" className="cursor-pointer font-medium">
            {W.tick}
          </FieldLabel>
        </Field>
      ) : null}
      {contact ? (
        <p className="text-sm text-muted-foreground">
          {W.contact}{' '}
          <Link
            href={`/${slug}/account/details`}
            className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4"
          >
            {W.contactLink}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
