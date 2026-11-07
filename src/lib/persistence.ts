import type { PersistStorage, StorageValue } from "zustand/middleware";
import { dismissNotice, notify } from "./notices";

/**
 * localStorage adapter for zustand's `persist` middleware with three jobs the
 * default `createJSONStorage` does not do:
 *
 * 1. Never clobber data it has not read. Writes are refused until `getItem` has
 *    run (status "unread"), so a store that has not hydrated yet — or that was
 *    re-created by hot reload — cannot overwrite a saved trip with an empty one.
 * 2. Write rarely. `persist` calls `setItem` after *every* state change, hover
 *    included; serialising a few MB of photos on mousemove would jank the map.
 *    Snapshots whose persisted slices are unchanged are skipped, and real
 *    changes are coalesced (debounced) and flushed on pagehide.
 * 3. Fail loudly. A full quota (QuotaExceededError) or unreadable JSON raises a
 *    notice for the user instead of silently losing the change; unreadable data
 *    is backed up under another key before anything is written over it.
 *
 * Nothing here touches `window` at module-evaluation time, so it is safe to
 * import during server rendering.
 */

export type StorageStatus =
  | "unread"   // nothing read yet, or no storage at all — writes are refused
  | "absent"   // storage works and holds nothing: first visit
  | "ok"       // stored data was read (or written) successfully
  | "corrupt"  // stored data was unreadable; the raw copy was backed up
  | "blocked"; // something failed after reading; writes are paused to protect what is stored

export type GuardedStorage<S> = PersistStorage<S> & {
  status: () => StorageStatus;
  /** Write a pending (debounced) change right now. Also runs on pagehide / tab hidden. */
  flush: () => void;
  /** Stop writing and tell the user why. */
  block: (reason: string) => void;
  /** Keep a copy of `value` under `<key>.<label>-<timestamp>` (best effort). */
  backup: (label: string, value: unknown) => void;
  /** Bytes used by this key (UTF-16, so chars × 2), or null when unknown. */
  usedBytes: () => number | null;
};

type Options<S> = {
  /** True when nothing persisted differs between two snapshots — the write is skipped. */
  isUnchanged: (prev: S, next: S) => boolean;
  /** Coalesce rapid changes (typing, dragging) into one write. */
  debounceMs?: number;
};

export const NOTICE_TAGS = {
  quota: "storage-quota",
  corrupt: "storage-corrupt",
  blocked: "storage-blocked",
  skipped: "storage-skipped-records",
} as const;

/** Browsers disagree on how a full localStorage is reported; this covers them all. */
export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const { name, code } = err as { name?: unknown; code?: unknown };
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" || // Firefox
    code === 22 || // Safari, older Chrome
    code === 1014 // older Firefox
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function localStorageArea(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage; // can throw when storage is disabled or in some sandboxed frames
  } catch {
    return null;
  }
}

export function createGuardedLocalStorage<S>({ isUnchanged, debounceMs = 300 }: Options<S>): GuardedStorage<S> {
  let status: StorageStatus = "unread";
  let key: string | null = null;
  let lastWritten: S | undefined;
  let pending: { name: string; value: StorageValue<S> } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let exitHooksBound = false;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const usedBytes = (): number | null => {
    const area = localStorageArea();
    if (!area || !key) return null;
    try {
      const raw = area.getItem(key);
      return raw === null ? 0 : raw.length * 2;
    } catch {
      return null;
    }
  };

  const backup = (label: string, value: unknown) => {
    const area = localStorageArea();
    if (!area || !key) return;
    try {
      area.setItem(`${key}.${label}-${Date.now()}`, typeof value === "string" ? value : JSON.stringify(value));
    } catch (err) {
      console.warn("[persistence] could not keep a backup copy", err);
    }
  };

  const flush = () => {
    clearTimer();
    if (!pending) return;
    const { name, value } = pending;
    pending = null;
    const area = localStorageArea();
    if (!area) return;
    try {
      area.setItem(name, JSON.stringify(value));
      lastWritten = value.state;
      status = "ok";
      dismissNotice(NOTICE_TAGS.quota);
    } catch (err) {
      // `lastWritten` is left as it was, so the next change retries the write.
      console.warn("[persistence] could not save", err);
      const used = usedBytes();
      const usage = used ? ` (saved trip: ${formatBytes(used)}; browsers allow roughly 5 MB)` : "";
      notify({
        tag: NOTICE_TAGS.quota,
        kind: "error",
        sticky: true,
        text: isQuotaExceededError(err)
          ? `Browser storage is full, so your latest change was not saved${usage}. Remove a photo or two, or export your trip to a file to keep everything.`
          : `Your latest change could not be saved to browser storage${err instanceof Error && err.message ? ` (${err.message})` : ""}. Export your trip to a file to keep it safe.`,
      });
    }
  };

  const bindExitHooks = () => {
    if (exitHooksBound || typeof window === "undefined") return;
    exitHooksBound = true;
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  };

  return {
    getItem: (name) => {
      key = name;
      const area = localStorageArea();
      if (!area) return null; // server render, or storage disabled: stay "unread" so nothing is written
      let raw: string | null;
      try {
        raw = area.getItem(name);
      } catch (err) {
        console.warn("[persistence] could not read saved trip", err);
        return null;
      }
      if (raw === null) {
        status = "absent";
        return null;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || !("state" in parsed)) throw new Error("no `state` field");
        status = "ok";
        return parsed as StorageValue<S>;
      } catch (err) {
        console.error("[persistence] saved trip is unreadable; keeping a backup copy", err);
        status = "corrupt";
        backup("corrupt", raw);
        notify({
          tag: NOTICE_TAGS.corrupt,
          kind: "warning",
          sticky: true,
          text: "Your saved trip could not be read, so the app started fresh. The unreadable copy was kept in browser storage under a backup key.",
        });
        return null;
      }
    },

    setItem: (name, value) => {
      if (status === "unread" || status === "blocked") return;
      if (lastWritten !== undefined && isUnchanged(lastWritten, value.state)) return;
      pending = { name, value };
      bindExitHooks();
      clearTimer();
      timer = setTimeout(flush, debounceMs);
    },

    removeItem: (name) => {
      clearTimer();
      pending = null;
      lastWritten = undefined;
      try {
        localStorageArea()?.removeItem(name);
        status = "absent";
      } catch (err) {
        console.warn("[persistence] could not clear saved trip", err);
      }
    },

    flush,
    status: () => status,
    block: (reason) => {
      clearTimer();
      pending = null;
      status = "blocked";
      notify({ tag: NOTICE_TAGS.blocked, kind: "error", sticky: true, text: reason });
    },
    backup,
    usedBytes,
  };
}
