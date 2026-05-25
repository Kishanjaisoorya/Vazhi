"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { Plus, X } from "lucide-react";
import { useTripStore } from "@/lib/store";

export function AddSpotFAB() {
  const addMode = useTripStore((s) => s.addMode);
  const setAddMode = useTripStore((s) => s.setAddMode);
  const ringRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!ringRef.current) return;
    if (addMode) {
      gsap.to(ringRef.current, { scale: 2.2, opacity: 0, duration: 1.4, ease: "power2.out", repeat: -1 });
    } else {
      gsap.killTweensOf(ringRef.current);
      gsap.set(ringRef.current, { scale: 1, opacity: 0 });
    }
  }, [addMode]);

  return (
    <button
      onClick={() => setAddMode(!addMode)}
      aria-label={addMode ? "Cancel adding spot" : "Add a new spot"}
      className="relative grid place-items-center size-16 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-black shadow-2xl shadow-amber-500/40 transition-transform hover:scale-105 active:scale-95">
      <span ref={ringRef} className="absolute inset-0 rounded-full bg-amber-400/60 opacity-0" />
      {addMode ? <X className="size-7 relative" /> : <Plus className="size-7 relative" />}
    </button>
  );
}
