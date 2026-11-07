"use client";

import { useEffect, useLayoutEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Info, X } from "lucide-react";
import { tripStorage, useTripStore } from "@/lib/store";
import { useNotices, type NoticeKind } from "@/lib/notices";

const AUTO_HIDE_MS = 6000;

const tone: Record<NoticeKind, string> = {
  info: "border-sky-200 bg-sky-50/95 text-sky-900",
  warning: "border-amber-200 bg-amber-50/95 text-amber-900",
  error: "border-rose-200 bg-rose-50/95 text-rose-900",
};

/**
 * Restores the saved trip after React has hydrated, and shows storage notices.
 *
 * The store is created with `skipHydration`, so the server HTML and the first
 * client render both show an empty trip: no hydration mismatch and no flash of
 * the sample spots over someone's real data. This layout effect then reads
 * localStorage synchronously, before the first paint, so the saved trip is in
 * the very first frame.
 */
export function TripPersistence() {
  useLayoutEffect(() => {
    void useTripStore.persist.rehydrate();
    if (process.env.NODE_ENV !== "production") {
      // Handy in the dev console: __vazhi.store.getState(), __vazhi.storage.status()
      (window as unknown as { __vazhi?: unknown }).__vazhi = { store: useTripStore, storage: tripStorage, notices: useNotices };
    }
  }, []);

  const notice = useNotices((s) => s.notice);
  const dismiss = useNotices((s) => s.dismiss);

  useEffect(() => {
    if (!notice || notice.sticky) return;
    const t = window.setTimeout(() => dismiss(notice.tag), AUTO_HIDE_MS);
    return () => window.clearTimeout(t);
  }, [notice, dismiss]);

  return (
    <AnimatePresence>
      {notice && (
        <motion.div
          key={`${notice.tag}:${notice.text}`}
          role={notice.kind === "error" ? "alert" : "status"}
          initial={{ opacity: 0, y: 16, x: "-50%" }}
          animate={{ opacity: 1, y: 0, x: "-50%" }}
          exit={{ opacity: 0, y: 16, x: "-50%" }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className={`fixed bottom-24 left-1/2 z-[60] flex w-[min(92vw,480px)] items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-xl backdrop-blur ${tone[notice.kind]}`}
        >
          {notice.kind === "info" ? (
            <Info className="mt-0.5 size-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          )}
          <p className="flex-1 leading-snug">{notice.text}</p>
          <button
            onClick={() => dismiss(notice.tag)}
            aria-label="Dismiss"
            className="-m-1 rounded-full p-1 hover:bg-black/5"
          >
            <X className="size-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
