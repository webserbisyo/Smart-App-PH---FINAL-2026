import { describe, expect, it } from 'vitest';
import { teamLinkCode } from '../src/rules/team-link.js';

const CODE = 'abcDEF123_-abcDEF123_-abcDEF123_-abcDEF1234';

describe('a pasted team link (T246)', () => {
  it('finds the code in the link, the whole message, or alone', () => {
    expect(teamLinkCode(`https://app.example.com/join#${CODE}`)).toBe(CODE);
    expect(
      teamLinkCode(`Hi Marco! Open this:\nhttps://app.example.com/join#${CODE}\nSee you`),
    ).toBe(CODE);
    expect(teamLinkCode(`  ${CODE} `)).toBe(CODE);
  });
  it('says no to anything else', () => {
    for (const text of [
      '',
      'hello',
      'https://app.example.com/join',
      'https://app.example.com/join#abc',
    ])
      expect(teamLinkCode(text)).toBeNull();
  });
});
