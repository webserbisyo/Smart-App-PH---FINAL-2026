import { createContext } from 'react';

/** The room beside the section's name on a laptop (T194), where the Save bar says Saved or Unsaved changes. */
export const SaveSlot = createContext<HTMLElement | null>(null);
