"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect } from "react";
import { useTripStore } from "@/lib/store";

/** Single transient notice at the bottom-centre; optional action (e.g. Undo). */
export function Toast() {
  const toast = useTripStore((s) => s.toast);
  const dismiss = useTripStore((s) => s.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(dismiss, toast.action ? 7000 : 4000);
    return () => window.clearTimeout(t);
  }, [toast, dismiss]);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-50 flex justify-center px-4 md:bottom-8">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto flex max-w-[min(92vw,520px)] items-center gap-3 rounded-full bg-gray-900 px-4 py-2.5 text-sm text-white shadow-xl">
            <span className="min-w-0">{toast.msg}</span>
            {toast.action && (
              <button
                onClick={() => { toast.action?.onClick(); dismiss(); }}
                className="shrink-0 font-semibold text-amber-300 hover:text-amber-200">
                {toast.action.label}
              </button>
            )}
            <button onClick={dismiss} aria-label="Dismiss" className="shrink-0 rounded-full p-0.5 text-gray-400 hover:text-white">
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
