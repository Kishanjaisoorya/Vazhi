"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Upload, ChevronDown, Check, AlertCircle } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";

type Toast = { kind: "ok" | "err"; msg: string } | null;

export function DataIO() {
  const exportData = useTripStore((s) => s.exportData);
  const importData = useTripStore((s) => s.importData);
  const spotsCount = useTripStore((s) => s.spots.length);
  const homesCount = useTripStore((s) => s.homes.length);

  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [importMode, setImportMode] = useState<"replace" | "merge">("merge");
  const [toast, setToast] = useState<Toast>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useOutsideClick(rootRef, () => setOpen(false), open);

  const handleExport = () => {
    const json = exportData();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `tn-trip-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash({ kind: "ok", msg: `Exported ${spotsCount} spots, ${homesCount} homes` });
    setOpen(false);
  };

  const handlePickFile = () => fileRef.current?.click();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (importMode === "replace" && (spotsCount > 0 || homesCount > 0)) {
      const ok = window.confirm(
        `Replace will overwrite your current ${spotsCount} spots and ${homesCount} homes. Continue?`
      );
      if (!ok) return;
    }
    try {
      const text = await file.text();
      const res = importData(text, importMode);
      if (res.ok) {
        flash({ kind: "ok", msg: `Imported ${res.spots} spots, ${res.homes} homes` });
        setOpen(false);
      } else {
        flash({ kind: "err", msg: res.error });
      }
    } catch (err) {
      flash({ kind: "err", msg: err instanceof Error ? err.message : "Read failed" });
    }
  };

  const flash = (t: Toast) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2800);
  };

  return (
    <div ref={rootRef} className="relative">
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="glass flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-gray-700 min-w-[200px]"
      >
        <Download className="size-4 text-emerald-600" />
        <span className="flex-1 text-left">Data</span>
        <ChevronDown className={`size-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute mt-2 left-0 w-[min(260px,calc(100vw-6rem))] p-2 z-20 flex flex-col gap-1"
          >
            <button
              onClick={handleExport}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-gray-800 hover:bg-emerald-50"
            >
              <Download className="size-4 text-emerald-600" />
              <span className="flex-1 text-left">Export to JSON</span>
              <span className="text-[11px] text-gray-500">{spotsCount}·{homesCount}</span>
            </button>

            <div className="border-t border-gray-200 my-1" />

            <div className="px-3 py-1.5 text-[11px] uppercase tracking-wide text-gray-500">Import mode</div>
            <div className="px-2 flex gap-1">
              <button
                onClick={() => setImportMode("merge")}
                className={`flex-1 text-xs py-1.5 rounded-md ${importMode === "merge" ? "bg-amber-100 text-amber-800 font-semibold" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
              >
                Merge
              </button>
              <button
                onClick={() => setImportMode("replace")}
                className={`flex-1 text-xs py-1.5 rounded-md ${importMode === "replace" ? "bg-rose-100 text-rose-700 font-semibold" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
              >
                Replace
              </button>
            </div>

            <button
              onClick={handlePickFile}
              className="mt-1 w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-gray-800 hover:bg-amber-50"
            >
              <Upload className="size-4 text-amber-600" />
              <span className="flex-1 text-left">Import JSON file…</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleFile}
            />

            <p className="px-3 pt-1 pb-0.5 text-[10px] text-gray-500 leading-snug">
              Includes spots, homes, active home, and current location.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className={`absolute mt-2 left-0 px-3 py-1.5 rounded-md text-xs shadow-md flex items-center gap-1.5 ${
              toast.kind === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-700 border border-rose-200"
            }`}
            style={{ top: "100%" }}
          >
            {toast.kind === "ok" ? <Check className="size-3.5" /> : <AlertCircle className="size-3.5" />}
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
