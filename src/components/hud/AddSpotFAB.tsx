"use client";

import { Plus, X } from "lucide-react";
import { useTripStore } from "@/lib/store";

/** The add button on phones, where the panel (and its "Add place") is tucked away. */
export function AddSpotFAB() {
  const addMode = useTripStore((s) => s.addMode);
  const setAddMode = useTripStore((s) => s.setAddMode);

  return (
    <button
      type="button"
      onClick={() => setAddMode(!addMode)}
      aria-label={addMode ? "Stop adding a place" : "Add a place"}
      aria-pressed={addMode}
      className="grid size-14 place-items-center rounded-2xl bg-ink text-white shadow-[0_8px_24px_-6px_rgb(31_28_24/0.55)] transition-transform active:scale-95">
      {addMode ? <X className="size-6" /> : <Plus className="size-6" />}
    </button>
  );
}
