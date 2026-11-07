"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEscapeKey } from "@/lib/useOutsideClick";

/**
 * Small-screen container for HUD controls: a bottom sheet or a left-hand menu
 * with a dimmed backdrop. Closes on backdrop tap, the X button and Escape.
 */
export function Sheet({
  open,
  onClose,
  side = "bottom",
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  side?: "bottom" | "left";
  title: string;
  children: React.ReactNode;
}) {
  useEscapeKey(onClose, open);
  const bottom = side === "bottom";

  return (
    <AnimatePresence>
      {open && (
        <div className="pointer-events-auto fixed inset-0 z-40">
          <motion.div
            aria-hidden
            onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-gray-900/30"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={bottom ? { y: "100%" } : { x: "-100%" }}
            animate={bottom ? { y: 0 } : { x: 0 }}
            exit={bottom ? { y: "100%" } : { x: "-100%" }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            style={{ borderRadius: bottom ? "1.25rem 1.25rem 0 0" : "0 1.25rem 1.25rem 0" }}
            className={`glass absolute flex flex-col overflow-hidden ${
              bottom
                ? "inset-x-0 bottom-0 max-h-[85dvh] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
                : "inset-y-0 left-0 w-[min(100vw-3rem,340px)]"
            }`}>
            <header className="relative flex shrink-0 items-center justify-between px-4 pt-3 pb-2">
              {bottom && <span className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-gray-300" />}
              <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-gray-600 hover:bg-gray-100">
                <X className="size-4" />
              </button>
            </header>
            <div className="min-h-0 overflow-y-auto overflow-x-hidden px-4 pb-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
