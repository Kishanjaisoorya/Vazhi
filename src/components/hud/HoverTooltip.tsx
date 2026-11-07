"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";
import { useTripStore } from "@/lib/store";
import { format } from "date-fns";
import { Calendar, CheckCircle2, Circle, Home, ImageIcon, IndianRupee, Navigation, Star } from "lucide-react";
import { haversineKm, formatKm } from "@/lib/distance";

const CAT_EMOJI: Record<string, string> = { temple: "🛕", food: "🍛", hills: "🌄", shopping: "🛍️" };
const TRANS_EMOJI: Record<string, string> = { bus: "🚌", bike: "🏍️", car: "🚗", walk: "🚶", train: "🚆" };
const COMPANION_EMOJI: Record<string, string> = { alone: "🧍", friends: "👬", family: "👨‍👩‍👧", colleagues: "💼" };

const CARD_W = 260;
const GAP = 14;    // from the pointer
const MARGIN = 8;  // keep-out from the viewport edges

export function HoverTooltip() {
  const hovered = useTripStore((s) => s.hovered);
  const spot = useTripStore((s) => s.spots.find((x) => x.id === hovered?.id));
  const currentLocation = useTripStore((s) => s.currentLocation);
  const activeHome = useTripStore((s) => s.homes.find((h) => h.id === s.activeHomeId));
  const distanceKm = spot && currentLocation
    ? haversineKm([currentLocation.lng, currentLocation.lat], [spot.lng, spot.lat])
    : null;
  const homeDistanceKm = spot && activeHome
    ? haversineKm([activeHome.lng, activeHome.lat], [spot.lng, spot.lat])
    : null;

  // The card's layout height (unaffected by the enter/exit transform) drives the
  // placement maths: Framer Motion owns `transform`, so the offset can't live there.
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(220);
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.offsetHeight;
      if (h) setCardH((prev) => (prev === h ? prev : h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spot?.id]);

  // Above-right of the pointer by default; flip left/below near an edge, then clamp.
  let left = 0;
  let top = 0;
  if (hovered && typeof window !== "undefined") {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    left = hovered.x + GAP;
    if (left + CARD_W > vw - MARGIN) left = hovered.x - GAP - CARD_W;
    left = Math.max(MARGIN, Math.min(left, vw - CARD_W - MARGIN));
    top = hovered.y - GAP - cardH;
    if (top < MARGIN) top = hovered.y + GAP;
    top = Math.max(MARGIN, Math.min(top, vh - cardH - MARGIN));
  }

  return (
    <AnimatePresence>
      {spot && hovered && (
        <motion.div
          ref={cardRef}
          key={spot.id}
          initial={{ opacity: 0, y: 6, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.96 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          style={{ position: "absolute", left, top, width: CARD_W }}
          className="pointer-events-none glass overflow-hidden shadow-xl">
          {spot.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={spot.photo} alt={spot.name} className="w-full h-32 object-cover bg-gray-100" />
          ) : (
            <div className="w-full h-24 grid place-items-center bg-gradient-to-br from-amber-100 via-rose-100 to-emerald-100 text-gray-400">
              <ImageIcon className="size-7" />
            </div>
          )}

          <div className="p-3">
            <div className="flex items-center gap-2">
              <span className="text-lg leading-none">{CAT_EMOJI[spot.category] ?? "📍"}</span>
              <h3 className="font-semibold text-gray-900 text-sm truncate flex-1">{spot.name}</h3>
              {spot.status === "completed" ? (
                <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="size-4 text-amber-500 shrink-0" />
              )}
            </div>

            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-gray-500 uppercase tracking-wider">
              <span className="capitalize">{spot.category}</span>
              <span>·</span>
              <span>{TRANS_EMOJI[spot.transport]} {spot.transport}</span>
            </div>

            {spot.companion && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">
                <span>{COMPANION_EMOJI[spot.companion]}</span>
                <span className="capitalize">{spot.companion}</span>
              </div>
            )}

            {spot.scheduledFor && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-gray-700">
                <Calendar className="size-3.5" />
                {format(new Date(spot.scheduledFor), "EEE, MMM d")}
              </div>
            )}

            {typeof spot.budget === "number" && (
              <div className="mt-1 flex items-center gap-1 text-xs text-gray-700">
                <IndianRupee className="size-3.5" />
                {spot.budget.toLocaleString("en-IN")}
              </div>
            )}

            {distanceKm != null && (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <Navigation className="size-3.5" />
                <span>{formatKm(distanceKm)} from you</span>
                <span className="font-normal text-blue-700/70">· straight line</span>
              </div>
            )}

            {homeDistanceKm != null && activeHome && (
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                <Home className="size-3.5" />
                <span className="truncate">{formatKm(homeDistanceKm)} from {activeHome.name}</span>
                <span className="shrink-0 font-normal text-amber-700/70">· straight line</span>
              </div>
            )}

            {spot.rating ? (
              <div className="mt-1.5 flex gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n}
                    className={`size-3.5 ${n <= (spot.rating ?? 0) ? "fill-amber-400 text-amber-400" : "fill-transparent text-gray-300"}`} />
                ))}
              </div>
            ) : null}

            {spot.notes && (
              <p className="mt-2 text-xs text-gray-600 line-clamp-2">{spot.notes}</p>
            )}

            <div className="mt-2 text-[10px] text-gray-400 font-mono">
              {spot.lat.toFixed(3)}, {spot.lng.toFixed(3)}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
