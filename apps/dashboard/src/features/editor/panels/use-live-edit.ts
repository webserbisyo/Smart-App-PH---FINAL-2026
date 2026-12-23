import * as React from 'react';
import { editorWords, type EditorLive, type EditorSection } from '@smartapp/core';
import { notify } from '@smartapp/ui/compositions/notify';
import type { LiveHost } from '../panel-types.js';

/**
 * A panel with its own Save (T208): while something is changed, the preview shows it and the workspace asks
 * before the owner leaves. `live` is what the preview should show, or null when a box needs a fix first.
 */
export function useLiveEdit(
  host: LiveHost,
  {
    part,
    dirty,
    live,
    save,
  }: {
    part: EditorSection;
    dirty: boolean;
    live: EditorLive | null;
    save: () => Promise<boolean>;
  },
) {
  const { setEdit, show } = host;
  const latest = React.useRef({ live, save });
  React.useEffect(() => {
    latest.current = { live, save };
  });
  React.useEffect(() => {
    if (!dirty) return;
    setEdit({
      part,
      save: async () => {
        if (latest.current.live) return latest.current.save();
        notify({ title: editorWords.unsaved.fix, tone: 'warning' });
        return false;
      },
    });
    return () => setEdit(null);
  }, [dirty, part, setEdit]);
  // By value: the panels build a new object on every render.
  const key = dirty && live ? JSON.stringify(live) : null;
  React.useEffect(() => {
    if (key === null) return;
    show(latest.current.live);
    return () => show(null);
  }, [key, show]);
}
