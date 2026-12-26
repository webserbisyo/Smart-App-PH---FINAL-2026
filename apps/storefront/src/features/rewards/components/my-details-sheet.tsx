'use client';

import {
  myDetailsWords,
  type CustomerAddress,
  type MemberAccount,
  type MyLogin,
  type PublicShop,
} from '@smartapp/core';
import { ResponsiveDialog } from '@smartapp/ui/compositions/responsive-dialog';
import { AddressForm } from './my-address-form';
import { EmailForm, NameForm, PinForm } from './my-details-forms';

const W = myDetailsWords;

export type Sheet =
  | { kind: 'name' }
  | { kind: 'email' }
  | { kind: 'pin' }
  // Null adds a new address.
  | { kind: 'address'; place: CustomerAddress | null };

/** The one sheet of Edit details, with the form that was opened. */
export function DetailsSheet({
  slug,
  shop,
  member,
  login,
  sheet,
  open,
  onOpenChange,
}: {
  slug: string;
  shop: PublicShop;
  member: MemberAccount;
  login: MyLogin;
  sheet: Sheet;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const form = { slug, member, login, onDone: () => onOpenChange(false) };
  const look = {
    name: { title: W.detailsTitle, description: undefined },
    email: { title: W.emailTitle[member.email ? 'change' : 'add'], description: W.emailIntro },
    pin: { title: W.pinTitle[login.hasPin ? 'change' : 'add'], description: W.pinIntro },
    address: {
      title: W.addressTitle[sheet.kind === 'address' && sheet.place ? 'change' : 'add'],
      description: undefined,
    },
  }[sheet.kind];
  return (
    <ResponsiveDialog
      scroll
      open={open}
      onOpenChange={onOpenChange}
      title={look.title}
      description={look.description}
    >
      {sheet.kind === 'name' ? (
        <NameForm {...form} />
      ) : sheet.kind === 'email' ? (
        <EmailForm {...form} />
      ) : sheet.kind === 'pin' ? (
        <PinForm {...form} />
      ) : (
        <AddressForm
          slug={slug}
          shop={shop}
          saved={member.addresses}
          place={sheet.place}
          onDone={form.onDone}
        />
      )}
    </ResponsiveDialog>
  );
}
