import * as React from 'react';

/**
 * True while an element is narrower than `width` pixels. For a table that needs its own room: a laptop with
 * the side menu open can leave less of it than a tablet. Give `ref` to the element.
 */
export function useNarrow(width: number): [ref: React.RefCallback<HTMLElement>, narrow: boolean] {
  const [narrow, setNarrow] = React.useState(false);
  const ref = React.useCallback(
    (element: HTMLElement | null) => {
      if (!element) return;
      const measure = () => setNarrow(element.clientWidth < width);
      measure();
      const watcher = new ResizeObserver(measure);
      watcher.observe(element);
      return () => watcher.disconnect();
    },
    [width],
  );
  return [ref, narrow];
}
