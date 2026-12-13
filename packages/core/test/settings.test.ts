import { describe, expect, it } from 'vitest';
import {
  fileInRange,
  sortFiles,
  AVATAR_SVG_MAX,
  AvatarMakeSchema,
  AvatarSvgSchema,
  STARTING_MAKE,
  OwnerAvatarSchema,
  copyDayToAll,
  distanceRowFor,
  distanceRowProblems,
  formatStorage,
  hoursProblems,
  MB,
  nextDistanceRow,
  ownerAvatarFile,
  personInitials,
  planApprovalCoversUntil,
  planCoversUntil,
  planGraceUntil,
  planLastRejected,
  planHeldByCheck,
  planStatus,
  sniffImage,
  startingAvatar,
  storageLevel,
  storagePercent,
  csv,
  csvCell,
  exportFileMonth,
  exportRangeDays,
  type PlanPayment,
} from '../src/index.js';

const mnl = (local: string) => new Date(`${local.replace(' ', 'T')}:00+08:00`).toISOString();

describe('hours (T64)', () => {
  it('flags close before open and overlaps on the same day, not touching ranges', () => {
    const problems = hoursProblems([
      { day: 1, open: '09:00', close: '12:00' },
      { day: 1, open: '12:00', close: '24:00' },
      { day: 2, open: '09:00', close: '15:00' },
      { day: 2, open: '14:00', close: '18:00' },
      { day: 3, open: '20:00', close: '02:00' },
    ]);
    expect(problems.get(0)).toBeUndefined();
    expect(problems.get(1)).toBeUndefined();
    expect(problems.get(3)).toBe('overlap');
    expect(problems.get(4)).toBe('order');
  });

  it('copies Monday to every open day, keeping closed days closed', () => {
    const next = copyDayToAll(
      [
        { day: 1, open: '09:00', close: '13:00' },
        { day: 1, open: '17:00', close: '21:00' },
        { day: 2, open: '10:00', close: '20:00' },
      ],
      1,
      [1, 2, 5],
    );
    expect(next.filter((r) => r.day === 2)).toHaveLength(2);
    expect(next.filter((r) => r.day === 5)).toHaveLength(2);
    expect(next.some((r) => r.day === 0)).toBe(false);
  });
});

describe('delivery rows (N25)', () => {
  const row = (fromKm: number, toKm: number) => ({
    fromKm,
    toKm,
    fee: 4900,
    etaText: '30 min',
    minOrder: 0,
  });
  it('rows start at 0 and follow each other', () => {
    expect(distanceRowProblems([row(0, 3), row(3, 5)]).size).toBe(0);
    expect(distanceRowProblems([row(1, 3)]).get(0)).toBe('start');
    expect(distanceRowProblems([row(0, 3), row(4, 5)]).get(1)).toBe('gap');
    expect(distanceRowProblems([row(0, 3), row(2, 5)]).get(1)).toBe('overlap');
    expect(distanceRowProblems([row(0, 3), row(5, 5)]).get(1)).toBe('order');
  });
  it('the next row starts where the last ends; the calculator finds the row', () => {
    expect(nextDistanceRow([row(0, 3)])).toMatchObject({ fromKm: 3, toKm: 5 });
    expect(distanceRowFor([row(0, 3), row(3, 5)], 3)?.toKm).toBe(5);
    expect(distanceRowFor([row(0, 3), row(3, 5)], 5)?.toKm).toBe(5);
    expect(distanceRowFor([row(0, 3)], 9)).toBeNull();
  });
});

describe('storage (T66)', () => {
  it('levels at 80, 95 and 100 percent', () => {
    const limit = 500 * MB;
    expect(storageLevel(212 * MB, limit)).toBe('ok');
    expect(storageLevel(431 * MB, limit)).toBe('high');
    expect(storageLevel(486 * MB, limit)).toBe('almost');
    expect(storageLevel(512 * MB, limit)).toBe('full');
    expect(storagePercent(212 * MB, limit)).toBe(42);
    expect(storagePercent(600 * MB, limit)).toBe(100);
  });
  it('formats sizes in MB', () => {
    expect(formatStorage(212 * MB)).toBe('212 MB');
    expect(formatStorage(2.1 * MB)).toBe('2.1 MB');
    expect(formatStorage(0)).toBe('0 MB');
    expect(formatStorage(180 * 1024)).toBe('180 KB');
  });
});

describe('plan (T67)', () => {
  const now = mnl('2026-11-05 12:00');
  it('trial, active, due, overdue for 7 days, then paused', () => {
    expect(planStatus({ trialEndsAt: mnl('2026-11-12 12:00'), paidUntil: null }, now)).toBe(
      'trial',
    );
    expect(planStatus({ trialEndsAt: null, paidUntil: '2026-12-05' }, now)).toBe('active');
    expect(planStatus({ trialEndsAt: null, paidUntil: '2026-11-08' }, now)).toBe('due');
    expect(planStatus({ trialEndsAt: null, paidUntil: '2026-11-01' }, now)).toBe('overdue');
    expect(planStatus({ trialEndsAt: null, paidUntil: '2026-10-25' }, now)).toBe('paused');
  });

  it('a payment sent by the last day of grace holds the pause for 3 days (T140)', () => {
    // Paid until Nov 1: grace to Nov 8, pauses Nov 9.
    const plan = { trialEndsAt: null, paidUntil: '2026-11-01' };
    const sentLastDay = mnl('2026-11-08 21:00');
    const held = { ...plan, pendingSentAt: sentLastDay };
    expect(planStatus(plan, mnl('2026-11-09 08:00'))).toBe('paused');
    expect(planStatus(held, mnl('2026-11-09 08:00'))).toBe('overdue');
    expect(planHeldByCheck(held, mnl('2026-11-09 08:00'))).toBe(true);
    // The shop's last open day moves to 3 days after the send.
    expect(planGraceUntil('2026-11-01', sentLastDay)).toBe('2026-11-11');
    expect(planGraceUntil('2026-11-01', null)).toBe('2026-11-08');
    // Up to 3 days after the day it was sent, then paused even if nobody answered.
    expect(planStatus(held, mnl('2026-11-11 23:00'))).toBe('overdue');
    expect(planStatus(held, mnl('2026-11-12 00:30'))).toBe('paused');
    expect(planHeldByCheck(held, mnl('2026-11-12 00:30'))).toBe(false);
    // Sent after the pause: it stays paused until approved.
    const late = { ...plan, pendingSentAt: mnl('2026-11-09 10:00') };
    expect(planStatus(late, mnl('2026-11-09 11:00'))).toBe('paused');
    // Inside the grace a waiting payment changes nothing.
    expect(planHeldByCheck(held, mnl('2026-11-05 12:00'))).toBe(false);
  });
  it('a payment adds months from the paid-until day, or from today when late', () => {
    expect(planCoversUntil('2026-12-05', 1, now)).toBe('2027-01-05');
    expect(planCoversUntil('2026-10-01', 3, now)).toBe('2027-02-05');
  });

  it('counts a payment in the grace days from the paid-until day (T118 Q10)', () => {
    const now = mnl('2026-12-05 10:00');
    // 3 days late: still from Dec 2, so the grace days are not free.
    expect(planCoversUntil('2026-12-02', 1, now)).toBe('2027-01-02');
    // The last day of grace, then the first paused day.
    expect(planCoversUntil('2026-11-28', 1, now)).toBe('2026-12-28');
    expect(planCoversUntil('2026-11-27', 1, now)).toBe('2027-01-05');
  });

  it('keeps the trial days on an early payment (T120 Q1)', () => {
    const now = mnl('2026-12-05 10:00');
    // The trial ends Dec 12 at 3 PM Manila: one month runs to Jan 12.
    expect(planCoversUntil(null, 1, now, '2026-12-12T07:00:00.000Z')).toBe('2027-01-12');
    // An ended trial counts from today.
    expect(planCoversUntil(null, 1, now, '2026-12-01T07:00:00.000Z')).toBe('2027-01-05');
  });

  it("ends on the month's last day from the 31st (audit F-13)", () => {
    const now = mnl('2027-01-20 10:00');
    expect(planCoversUntil('2027-01-31', 1, now)).toBe('2027-02-28');
    expect(planCoversUntil('2027-08-31', 1, mnl('2027-08-20 10:00'))).toBe('2027-09-30');
    expect(planCoversUntil('2027-12-31', 6, mnl('2027-12-20 10:00'))).toBe('2028-06-30');
    expect(planCoversUntil('2027-11-30', 3, mnl('2027-11-20 10:00'))).toBe('2028-02-29');
  });
});

describe('uploads (T65)', () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(12).fill(0)]).slice(0, 12);
  const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0));
  it('reads the real type from the first bytes', () => {
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47))).toBe('png');
    expect(sniffImage(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')))).toBe('webp');
    expect(sniffImage(bytes(0, 0, 0, 24, ...ascii('ftypheic')))).toBe('heic');
    expect(sniffImage(bytes(...ascii('hello world!')))).toBeNull();
  });
});

describe('owner picture (T68)', () => {
  it('points faces at shipped files and made pictures at their drawing; photos and initials have none', () => {
    expect(ownerAvatarFile({ kind: 'face', style: 'pixel', face: 5, theme: 'sun' })).toBe(
      '/avatars/owner/pixel-05.webp',
    );
    expect(
      ownerAvatarFile({ kind: 'custom', make: STARTING_MAKE, svg: '<svg></svg>', theme: 'mint' }),
    ).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E');
    expect(ownerAvatarFile({ kind: 'initials', theme: 'navy' })).toBeNull();
    expect(personInitials('Juan Dela Cruz')).toBe('JC');
    expect(OwnerAvatarSchema.safeParse(startingAvatar('Kris')).success).toBe(true);
  });
});

describe('made picture (T83)', () => {
  it('keeps each piece in range and only safe drawings', () => {
    expect(AvatarMakeSchema.safeParse(STARTING_MAKE).success).toBe(true);
    expect(AvatarMakeSchema.safeParse({ ...STARTING_MAKE, hair: 45 }).success).toBe(false);
    expect(AvatarMakeSchema.safeParse({ ...STARTING_MAKE, glasses: 5 }).success).toBe(true);
    expect(AvatarSvgSchema.safeParse('<svg viewBox="0 0 1 1"></svg>').success).toBe(true);
    expect(AvatarSvgSchema.safeParse('<img src=x>').success).toBe(false);
    expect(AvatarSvgSchema.safeParse('<svg><script>alert(1)</script></svg>').success).toBe(false);
    expect(AvatarSvgSchema.safeParse('<svg onload="x()"></svg>').success).toBe(false);
    expect(AvatarSvgSchema.safeParse(`<svg>${'a'.repeat(AVATAR_SVG_MAX)}</svg>`).success).toBe(
      false,
    );
  });
});

describe('Storage › Files (T93)', () => {
  // 15 Nov 2026, 10:00 in Manila.
  const now = new Date('2026-11-15T02:00:00Z');
  const at = (day: string) => `${day}T04:00:00.000Z`;
  it('puts a file in the right date chip by its Manila upload day', () => {
    expect(fileInRange(at('2026-11-01'), 'this_month', now)).toBe(true);
    expect(fileInRange(at('2026-10-31'), 'this_month', now)).toBe(false);
    expect(fileInRange(at('2026-10-31'), 'last_month', now)).toBe(true);
    expect(fileInRange(at('2026-10-01'), 'last_month', now)).toBe(true);
    expect(fileInRange(at('2026-09-30'), 'last_month', now)).toBe(false);
    expect(fileInRange(at('2026-10-16'), 'older_30', now)).toBe(false);
    expect(fileInRange(at('2026-10-15'), 'older_30', now)).toBe(true);
    // 31 Oct 23:30 in Manila is 31 Oct, though UTC says 31 Oct 15:30.
    expect(fileInRange('2026-10-31T15:30:00.000Z', 'this_month', now)).toBe(false);
    expect(fileInRange('2026-10-31T16:30:00.000Z', 'this_month', now)).toBe(true);
    const picked = { from: '2026-11-02', to: '2026-11-05' };
    expect(fileInRange(at('2026-11-02'), 'pick', now, picked)).toBe(true);
    expect(fileInRange(at('2026-11-05'), 'pick', now, picked)).toBe(true);
    expect(fileInRange(at('2026-11-06'), 'pick', now, picked)).toBe(false);
    expect(fileInRange(at('2025-01-01'), 'all', now)).toBe(true);
  });
  it('sorts newest, oldest or largest first', () => {
    const file = (id: string, day: string, bytes: number) => ({
      id,
      folder: 'menu' as const,
      name: id,
      bytes,
      uploadedAt: at(day),
      ref: null,
      usedBy: null,
      lock: null,
      amount: null,
    });
    const files = [
      file('a', '2026-11-01', 10),
      file('b', '2026-11-03', 30),
      file('c', '2026-11-02', 30),
    ];
    expect(sortFiles(files, 'newest').map((f) => f.id)).toEqual(['b', 'c', 'a']);
    expect(sortFiles(files, 'oldest').map((f) => f.id)).toEqual(['a', 'c', 'b']);
    expect(sortFiles(files, 'largest').map((f) => f.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('the data export (phase 6)', () => {
  // 1 AM on Dec 1 in Manila is still Nov 30 in UTC: the Manila month counts.
  const at = new Date('2026-11-30T17:00:00Z');

  it('covers Manila business days by range', () => {
    expect(exportRangeDays('this_month', at)).toEqual({ from: '2026-12-01', to: null });
    expect(exportRangeDays('last_month', at)).toEqual({ from: '2026-11-01', to: '2026-12-01' });
    expect(exportRangeDays('everything', at)).toEqual({ from: null, to: null });
    expect(exportRangeDays('last_month', new Date('2027-01-10T04:00:00Z'))).toEqual({
      from: '2026-12-01',
      to: '2027-01-01',
    });
    expect(exportFileMonth('last_month', at)).toBe('2026-11');
    expect(exportFileMonth('everything', at)).toBe('all');
  });

  it('writes spreadsheet cells that never run as formulas', () => {
    expect(csvCell('=SUM(A1)')).toBe(`"'=SUM(A1)"`);
    expect(csvCell('-5')).toBe(`"'-5"`);
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(csv([['a', 1]])).toBe('﻿"a","1"\r\n');
  });
});

describe('approving a payment (T162, audit M1)', () => {
  // Paid until Dec 1: grace to Dec 8, pauses Dec 9.
  const plan = { trialEndsAt: null, paidUntil: '2026-12-01' };

  it('counts from the paid-until day when sent before the pause, however late we check', () => {
    const sent = mnl('2026-12-08 21:00');
    expect(planApprovalCoversUntil(plan, 1, sent, mnl('2026-12-08 22:00'))).toBe('2027-01-01');
    // Approved 2 days later: still Jan 1, so the wait adds no free days.
    expect(planApprovalCoversUntil(plan, 1, sent, mnl('2026-12-10 10:00'))).toBe('2027-01-01');
  });

  it('counts from the approval day when sent after the pause', () => {
    const sent = mnl('2026-12-09 10:00');
    expect(planApprovalCoversUntil(plan, 1, sent, mnl('2026-12-11 10:00'))).toBe('2027-01-11');
  });

  it('keeps the trial days on a payment sent during the trial', () => {
    const trial = { trialEndsAt: '2026-12-12T07:00:00.000Z', paidUntil: null };
    expect(
      planApprovalCoversUntil(trial, 1, mnl('2026-12-05 10:00'), mnl('2026-12-13 10:00')),
    ).toBe('2027-01-12');
  });
});

describe('a payment that was not approved (T162, audit M4)', () => {
  const payment = (status: PlanPayment['status'], submittedAt: string): PlanPayment => ({
    id: `pay_${status}_${submittedAt.slice(0, 10)}`,
    months: 1,
    amount: 39_900,
    method: 'gcash',
    reference: null,
    status,
    submittedAt,
    coversUntil: '2027-01-01',
    rejectReason: status === 'rejected' ? 'amount_short' : null,
    proofUrl: null,
    receiptNo: null,
    voidReason: null,
  });

  it('is the newest payment, until a new one is sent or approved', () => {
    const rejected = payment('rejected', mnl('2026-12-05 10:00'));
    const approved = payment('approved', mnl('2026-11-01 10:00'));
    expect(planLastRejected({ pending: null, history: [rejected, approved] })).toBe(rejected);
    expect(
      planLastRejected({
        pending: payment('pending', mnl('2026-12-06 10:00')),
        history: [rejected],
      }),
    ).toBeNull();
    expect(planLastRejected({ pending: null, history: [approved, rejected] })).toBeNull();
    expect(planLastRejected({ pending: null, history: [] })).toBeNull();
  });
});
