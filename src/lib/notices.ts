import { create } from "zustand";

/**
 * One app-wide notice at a time (storage full, photo rejected, …), rendered by
 * `TripPersistence`. Kept out of the trip store so it is never persisted and
 * so library code (the storage adapter) can raise it without a React tree.
 */

export type NoticeKind = "info" | "warning" | "error";

export type Notice = {
  /** Lets the sender replace or dismiss its own notice later (e.g. once a save succeeds). */
  tag: string;
  kind: NoticeKind;
  text: string;
  /** Sticky notices stay until dismissed; the rest auto-hide after a few seconds. */
  sticky?: boolean;
};

type NoticesState = {
  notice: Notice | null;
  show: (notice: Notice) => void;
  /** Dismiss the current notice — only if it carries `tag`, when one is given. */
  dismiss: (tag?: string) => void;
};

export const useNotices = create<NoticesState>()((set) => ({
  notice: null,
  show: (notice) => set({ notice }),
  dismiss: (tag) => set((s) => (s.notice && (tag === undefined || s.notice.tag === tag) ? { notice: null } : s)),
}));

export const notify = (notice: Notice): void => useNotices.getState().show(notice);
export const dismissNotice = (tag?: string): void => useNotices.getState().dismiss(tag);
