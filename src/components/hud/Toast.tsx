"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect } from "react";
import { useTripStore } from "@/lib/store";
import { cx } from "@/lib/cx";

/** One transient notice at the bottom of the map, with an optional action such as Undo. */
export function Toast() {
  const toast = useTripStore((s) => s.toast);
  const dismiss = useTripStore((s) => s.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(dismiss, toast.duration ?? (toast.action ? 7000 : 4000));
    return () => window.clearTimeout(t);
  }, [toast, dismiss]);

  const error = toast?.tone === "error";

  return (
    // Above the add button on phones; level with the attribution on wider screens.
    <div className="pointer-events-none absolute inset-x-0 bottom-28 z-50 flex justify-center px-3 lg:bottom-7">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role={error ? "alert" : "status"}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className={cx(
              "pointer-events-auto flex max-w-[min(94vw,540px)] items-center gap-1 rounded-[10px] py-1.5 pl-3.5 pr-1.5 text-[13px] text-white shadow-[0_8px_24px_-8px_rgb(31_28_24/0.5)]",
              error ? "bg-danger" : "bg-ink",
            )}>
            <span className="min-w-0 py-1 pr-1.5 leading-snug">{toast.msg}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => { toast.action?.onClick(); dismiss(); }}
                className="shrink-0 rounded-md px-2 py-1 font-semibold text-white underline decoration-white/40 underline-offset-[3px] hover:bg-white/10 hover:decoration-white">
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              className="grid size-7 shrink-0 place-items-center rounded-md text-white/60 hover:bg-white/10 hover:text-white">
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
