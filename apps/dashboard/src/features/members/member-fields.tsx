import type { ReactNode } from 'react';
import { addMemberWords, CustomerEmailSchema, normalisePhPhone } from '@smartapp/core';
import { Field, FieldDescription, FieldError, FieldLabel } from '@smartapp/ui/components/field';
import { Input } from '@smartapp/ui/components/input';

const W = addMemberWords;

export interface MemberFieldValues {
  name: string;
  phone: string;
  email: string;
}
export type MemberFieldErrors = Partial<Record<keyof MemberFieldValues, string>>;

/** What to fix before saving, or no keys at all. */
export function checkMemberFields(v: MemberFieldValues): MemberFieldErrors {
  const email = v.email.trim();
  return {
    ...(v.name.trim() ? {} : { name: W.nameRequired }),
    ...(normalisePhPhone(v.phone).ok ? {} : { phone: W.phoneInvalid }),
    ...(!email || CustomerEmailSchema.safeParse(email).success ? {} : { email: W.emailInvalid }),
  };
}

/** Name, mobile and email: the same three fields when adding a member and when fixing their details (T216). */
export function MemberFields({
  id,
  values,
  errors,
  onChange,
  emailHint,
  emailLocked = false,
}: {
  id: string;
  values: MemberFieldValues;
  errors: MemberFieldErrors;
  onChange: (patch: Partial<MemberFieldValues>) => void;
  emailHint: ReactNode;
  emailLocked?: boolean | undefined;
}) {
  const field = (key: keyof MemberFieldValues) => ({
    id: `${id}-${key}`,
    value: values[key],
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `${id}-${key}-error` : undefined,
    className: 'h-11 text-base',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ [key]: e.target.value }),
  });
  const error = (key: keyof MemberFieldValues) =>
    errors[key] ? <FieldError id={`${id}-${key}-error`}>{errors[key]}</FieldError> : null;
  return (
    <>
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor={`${id}-name`}>{W.name}</FieldLabel>
        <Input
          {...field('name')}
          maxLength={80}
          autoComplete="off"
          autoCapitalize="words"
          placeholder={W.namePlaceholder}
        />
        {error('name')}
      </Field>
      <Field data-invalid={errors.phone ? true : undefined}>
        <FieldLabel htmlFor={`${id}-phone`}>{W.phone}</FieldLabel>
        <Input
          {...field('phone')}
          type="tel"
          inputMode="tel"
          maxLength={20}
          autoComplete="off"
          placeholder={W.phonePlaceholder}
        />
        {error('phone')}
      </Field>
      <Field data-invalid={errors.email ? true : undefined}>
        <FieldLabel htmlFor={`${id}-email`}>
          {W.email}
          <span className="font-normal text-muted-foreground">{W.optional}</span>
        </FieldLabel>
        <Input
          {...field('email')}
          type="email"
          inputMode="email"
          maxLength={254}
          autoComplete="off"
          disabled={emailLocked}
          placeholder={W.emailPlaceholder}
        />
        {error('email') ?? <FieldDescription>{emailHint}</FieldDescription>}
      </Field>
    </>
  );
}
