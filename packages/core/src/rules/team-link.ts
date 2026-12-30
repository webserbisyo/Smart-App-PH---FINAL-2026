// A team link looks like https://app.example.com/join#<code>.
const CODE = /^[\w-]{20,200}$/;

/** The code inside a pasted link, or in the whole message around it. Null when there is none. */
export function teamLinkCode(pasted: string): string | null {
  const inLink = /\/join#([\w-]+)/.exec(pasted)?.[1];
  const code = inLink ?? pasted.trim();
  return CODE.test(code) ? code : null;
}
