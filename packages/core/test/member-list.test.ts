import { describe, expect, it } from 'vitest';
import { checkMemberList, csvText, MEMBER_LIST_MAX, readMemberList, stampsOf } from '../src';

const row = (over: Record<string, string> = {}) => ({
  name: 'Ana Cruz',
  phone: '0917 123 4567',
  email: '',
  stamps: '',
  ...over,
});

describe('reading a customer list (T218)', () => {
  it('reads rows copied from a sheet, with headings in any order', () => {
    const { rows } = readMemberList(
      'Stamps\tMobile No.\tCustomer Name\tGmail\n3\t0917 123 4567\tAna Cruz\tana@example.com\n\n\t9181234567\tBen Reyes\t\n',
    );
    expect(rows).toEqual([
      { line: 2, name: 'Ana Cruz', phone: '0917 123 4567', email: 'ana@example.com', stamps: '3' },
      { line: 4, name: 'Ben Reyes', phone: '9181234567', email: '', stamps: '' },
    ]);
  });

  it('works out the columns without headings and ignores row numbers', () => {
    const { rows } = readMemberList(
      '1\tAna Cruz\t09171234567\tana@example.com\t3\n2\tBen Reyes\t09181234567\t\t0',
    );
    expect(rows[0]).toEqual({
      line: 1,
      name: 'Ana Cruz',
      phone: '09171234567',
      email: 'ana@example.com',
      stamps: '3',
    });
    expect(rows[1]?.stamps).toBe('0');
  });

  it('reads a CSV with quotes, semicolons and two name columns', () => {
    expect(
      readMemberList('\uFEFFName,Mobile\r\n"Cruz, Ana ""Nene""",09171234567\r\n').rows,
    ).toEqual([{ line: 2, name: 'Cruz, Ana "Nene"', phone: '09171234567', email: '', stamps: '' }]);
    expect(
      readMemberList('First name;Last name;Phone\nJosé;Peña;0917-123-4567').rows[0],
    ).toMatchObject({ name: 'José Peña', phone: '0917-123-4567' });
  });

  it('takes one person typed on one line, and nothing from an empty box', () => {
    expect(readMemberList('Ana Cruz, 0917 123 4567').rows).toEqual([
      { line: 1, name: 'Ana Cruz', phone: '0917 123 4567', email: '', stamps: '' },
    ]);
    expect(readMemberList(' \n\n')).toEqual({ rows: [], over: 0 });
  });

  it('stops at the most one list can have and says how many are over', () => {
    const lines = Array.from({ length: MEMBER_LIST_MAX + 7 }, (_, i) => `Ana\t09${171000000 + i}`);
    const { rows, over } = readMemberList(lines.join('\n'));
    expect(rows).toHaveLength(MEMBER_LIST_MAX);
    expect(over).toBe(7);
  });

  it('names what to fix on each row and keeps the first of a repeated number', () => {
    expect(
      checkMemberList([
        row({ email: 'ana@example.com', stamps: '3' }),
        row({ name: ' ' }),
        row({ phone: '' }),
        row({ phone: '0917 123 456' }),
        row({ phone: '02123456789' }),
        row({ phone: '0918 123 4567', email: 'ana@' }),
        row({ phone: '0918 123 4567', stamps: '51' }),
        row({ phone: '+63 917 123 4567' }),
        row({ phone: '0919 123 4567', email: 'ANA@example.com' }),
        row({ phone: '9171234568' }),
      ]),
    ).toEqual([
      null,
      'name',
      'phone_missing',
      'phone_digits',
      'phone',
      'email',
      'stamps',
      'phone_twice',
      'email_twice',
      null,
    ]);
  });

  it('reads stamps as whole numbers from 0 to 50', () => {
    expect(['', '0', '50', '3.0', '51', '-1', '2.5', 'x'].map(stampsOf)).toEqual([
      0,
      0,
      50,
      3,
      null,
      null,
      null,
      null,
    ]);
  });

  it('writes a CSV no spreadsheet reads as a formula', () => {
    expect(csvText([['=HYPERLINK("x")', 'PIN 0471']])).toBe(
      '\uFEFF"\'=HYPERLINK(""x"")","PIN 0471"',
    );
  });
});
