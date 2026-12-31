// A team link looks like https://app.example.com/join#<code>.
const CODE = /^[\w.-]{20,200}$/;

// The short team code (T255): 8 letters and numbers a person can read out and type, like Square's device codes. No
// 0, O, 1, I or L, so nothing can be read two ways. 31^8 is about 850 billion, and the server allows a few tries a
// minute, while a code lives at most a day.
export const TEAM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const TEAM_CODE_LENGTH = 8;
const TEAM_CODE = new RegExp(`^[${TEAM_CODE_ALPHABET}]{${TEAM_CODE_LENGTH}}$`);
// Inside a longer message only with its dash, so two ordinary words are never read as a code.
const TEAM_CODE_IN_TEXT = new RegExp(
  `(?:^|[^A-Z0-9])([${TEAM_CODE_ALPHABET}]{4})-([${TEAM_CODE_ALPHABET}]{4})(?![A-Z0-9])`,
);

/** A typed team code in its one form (`KS4H7QP2`), or null when it can't be one. Spaces, dashes and case don't count. */
export function teamCodeOf(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return TEAM_CODE.test(code) ? code : null;
}

/** How a team code is shown and read out: two groups of four, `KS4H-7QP2`. */
export function teamCodeText(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** The code inside a pasted link, a typed team code, or one in the whole message around it. Null when there is none. */
export function teamLinkCode(pasted: string): string | null {
  const inLink = /\/join#([\w.-]+)/.exec(pasted)?.[1];
  if (inLink) return CODE.test(inLink) ? inLink : null;
  const typed = teamCodeOf(pasted);
  if (typed) return typed;
  const found = TEAM_CODE_IN_TEXT.exec(pasted.toUpperCase());
  if (found?.[1] && found[2]) return `${found[1]}${found[2]}`;
  const code = pasted.trim();
  return CODE.test(code) ? code : null;
}
