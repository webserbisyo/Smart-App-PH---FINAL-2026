'use client';

import type { ReactNode } from 'react';
import { formatPhPhone, normalisePhPhone, words } from '@smartapp/core';
import { Badge } from '@smartapp/ui/components/reui/badge';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';
import { MaskInput } from '@smartapp/ui/components/mask-input';
import { Button } from '@smartapp/ui/components/button';
import { LoginLink } from '../../rewards/components/login-link';
import { CheckoutStep } from './checkout-step';

function Required() {
  return (
    <span className="text-destructive-text">
      <span aria-hidden="true">*</span>
      <span className="sr-only">{words.location.required}</span>
    </span>
  );
}

interface CheckoutWhoProps {
  slug: string;
  /** A member's details come from their account: no Remember me, no log in line (T215). */
  member: boolean;
  /** The account's details as one short block with Edit, until the member taps it (T215). */
  summary: boolean;
  onEdit: () => void;
  /** A guest with nothing filled in yet: logging in fills this in. */
  offerLogin: boolean;
  name: string;
  onNameChange: (val: string) => void;
  phone: string;
  onPhoneChange: (val: string) => void;
  email: string;
  onEmailChange: (val: string) => void;
  rememberMe: boolean;
  onRememberMeChange: (val: boolean) => void;
  /** Under a member's changed boxes: keep the change on the account (T217). */
  keep: ReactNode;
  /** A box was left: its error shows now, not only after Place order (T173). */
  onLeave: (field: 'name' | 'phone' | 'email') => void;
  errors: {
    name?: string | undefined;
    phone?: string | undefined;
    email?: string | undefined;
  };
}

/**
 * Who section: Customer details (name, phone mask, optional email, remember me checkbox).
 */
export function CheckoutWho({
  slug,
  member,
  summary,
  onEdit,
  offerLogin,
  name,
  onNameChange,
  phone,
  onPhoneChange,
  email,
  onEmailChange,
  rememberMe,
  onRememberMeChange,
  keep,
  onLeave,
  errors,
}: CheckoutWhoProps) {
  if (summary) {
    const mobile = normalisePhPhone(phone);
    return (
      <CheckoutStep
        step={2}
        id="checkout-who"
        title={words.checkout.whoSection}
        action={
          <Button
            id="checkout-edit-details"
            type="button"
            variant="outline"
            onClick={onEdit}
            aria-label={words.checkout.editDetailsLabel}
            className="h-11 rounded-full px-4"
          >
            {words.checkout.editDetails}
          </Button>
        }
      >
        <div id="checkout-who-summary" className="flex min-w-0 flex-col">
          <p className="font-semibold break-words">{name}</p>
          <p className="text-sm text-muted-foreground tabular">
            {mobile.ok ? formatPhPhone(mobile.e164) : phone}
          </p>
          {email ? <p className="text-sm break-all text-muted-foreground">{email}</p> : null}
        </div>
      </CheckoutStep>
    );
  }
  return (
    <CheckoutStep step={2} id="checkout-who" title={words.checkout.whoSection}>
      {offerLogin ? (
        <LoginLink
          slug={slug}
          text={words.checkout.loginToFill}
          toCheckout
          className="-mt-3 justify-start"
        />
      ) : null}
      {member ? (
        <p className="-mt-2 text-sm text-muted-foreground">{words.checkout.editHint}</p>
      ) : null}
      <FieldGroup className="gap-4">
        {/* Name: pattern c-input-2 */}
        <Field data-invalid={errors.name ? 'true' : undefined}>
          <FieldLabel htmlFor="checkout-name">
            {words.checkout.name} <Required />
          </FieldLabel>
          <Input
            id="checkout-name"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onBlur={() => onLeave('name')}
            placeholder={words.checkout.namePlaceholder}
            maxLength={60}
            autoComplete="name"
            className="h-11 rounded-xl"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'checkout-name-error' : undefined}
            required
          />
          {errors.name ? (
            <p id="checkout-name-error" className="text-sm text-destructive-text">
              {errors.name}
            </p>
          ) : null}
        </Field>

        {/* Mobile: DiceUI MaskInput pattern ####-###-#### */}
        <Field data-invalid={errors.phone ? 'true' : undefined}>
          <FieldLabel htmlFor="checkout-phone">
            {words.checkout.mobile} <Required />
          </FieldLabel>
          <MaskInput
            id="checkout-phone"
            mask={{
              pattern: '####-###-####',
              transform: (val) => val.replace(/\D/g, ''),
              validate: (val) => normalisePhPhone(val).ok,
            }}
            inputMode="numeric"
            value={phone}
            onValueChange={(_, unmasked) => onPhoneChange(unmasked)}
            onBlur={() => onLeave('phone')}
            placeholder={words.checkout.mobilePlaceholder}
            autoComplete="tel"
            className="h-11 rounded-xl"
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'checkout-phone-error' : undefined}
            required
          />
          {errors.phone ? (
            <p id="checkout-phone-error" className="text-sm text-destructive-text">
              {errors.phone}
            </p>
          ) : null}
        </Field>

        {/* Email: optional, but a half-typed one is named (T173). */}
        <Field data-invalid={errors.email ? 'true' : undefined}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="checkout-email">{words.checkout.email}</FieldLabel>
            <Badge variant="outline" size="lg" radius="full">
              {words.location.optionalBadge}
            </Badge>
          </div>
          <Input
            id="checkout-email"
            type="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            onBlur={() => onLeave('email')}
            placeholder={words.checkout.emailPlaceholder}
            autoComplete="email"
            className="h-11 rounded-xl"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'checkout-email-error' : undefined}
          />
          {errors.email ? (
            <p id="checkout-email-error" className="text-sm text-destructive-text">
              {errors.email}
            </p>
          ) : null}
        </Field>

        {/* Remember me: pattern c-checkbox-5 */}
        {member ? (
          keep
        ) : (
          <Field orientation="horizontal" className="min-h-11 pt-1">
            <Checkbox
              id="checkout-remember"
              checked={rememberMe}
              onCheckedChange={(checked) => onRememberMeChange(Boolean(checked))}
            />
            <FieldContent>
              <FieldLabel htmlFor="checkout-remember" className="cursor-pointer font-medium">
                {words.checkout.rememberMe}
              </FieldLabel>
              <FieldDescription>{words.checkout.rememberHint}</FieldDescription>
            </FieldContent>
          </Field>
        )}
      </FieldGroup>
    </CheckoutStep>
  );
}
