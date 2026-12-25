// The landing page and sign up are on different addresses, so the ad source the dashboard keeps does not carry
// over by itself (T214). These are the only parts of the address that travel to sign up; anything else stays.
const MAX_LENGTH = 300;

export function isAdParam(name: string): boolean {
  return name === 'fbclid' || /^utm_[a-z_]+$/.test(name);
}

/** `?utm_source=fb&x=1&fbclid=abc` → `?utm_source=fb&fbclid=abc`; empty when no ad brought the person. */
export function adSourceQuery(search: string): string {
  const kept = new URLSearchParams();
  for (const [name, value] of new URLSearchParams(search)) {
    if (value && value.length <= MAX_LENGTH && isAdParam(name) && !kept.has(name)) {
      kept.set(name, value);
    }
  }
  const query = kept.toString();
  return query ? `?${query}` : '';
}
