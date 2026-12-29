import * as React from 'react';

const TICK_MS = 5_000;

/**
 * The API's clock, from the last answer. A cheap tablet's own clock can be minutes off, and then every order would
 * look late, or none.
 */
export function useBoardClock(at: string | undefined): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    // Taken when the answer comes in; after that the tablet only counts on from there.
    const ahead = at === undefined ? 0 : Date.parse(at) - Date.now();
    const tick = () => setNow(new Date(Date.now() + ahead));
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [at]);
  return now;
}
