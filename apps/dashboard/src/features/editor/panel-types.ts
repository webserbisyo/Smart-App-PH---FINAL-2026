import type {
  EditorLive,
  EditorSection,
  PreviewPage,
  PublicShop,
  StorefrontContent,
} from '@smartapp/core';

/** A part with its own Save (T208): what the workspace asks before the owner leaves it. */
export interface LiveEdit {
  part: EditorSection;
  /** Saves it. False when a box needs a fix or the save failed; the panel says which. */
  save: () => Promise<boolean>;
}

/** How a panel with its own Save talks to the workspace (T208). */
export interface LiveHost {
  /** Unsaved changes in the open panel, or null. */
  setEdit: (edit: LiveEdit | null) => void;
  /** Shows the unsaved changes in the preview; null puts back what is saved. */
  show: (live: EditorLive | null) => void;
  /** What was just saved, so the preview keeps it. */
  saved: (live: EditorLive) => void;
}

export interface PanelProps {
  content: StorefrontContent;
  update: (fn: (content: StorefrontContent) => StorefrontContent, key?: string) => void;
  shop: PublicShop | undefined;
  catalogName: string;
  /** Phones: the panel sits in the sheet under the preview. */
  phone: boolean;
  /** Moves the preview's carousel to the banner being edited. */
  showBanner: (index: number) => void;
  /** Plays the opening screen into the page in the preview (T94). */
  watchOpening: () => void;
  onSelect: (section: EditorSection) => void;
  onPage: (page: PreviewPage) => void;
  live: LiveHost;
}
