"use client";

import { motion } from "framer-motion";
import { useTripStore } from "@/lib/store";
import { MapPin } from "lucide-react";

export function TripBadge() {
  const spots = useTripStore((s) => s.spots);
  const done = spots.filter((s) => s.status === "completed").length;
  const pct = spots.length ? Math.round((done / spots.length) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="glass flex items-center gap-3 px-4 py-3 min-w-[240px]">
      <div className="size-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 grid place-items-center shadow-lg shadow-amber-500/30">
        <MapPin className="size-5 text-white" />
      </div>
      <div className="flex-1">
        <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold">Tamil Nadu Trip</div>
        <div className="text-sm font-semibold text-gray-900">{done} / {spots.length} visited</div>
        <div className="mt-1.5 h-1 w-full rounded-full bg-gray-200 overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600"
            initial={{ width: 0 }} animate={{ width: `${pct}%` }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      </div>
    </motion.div>
  );
}
