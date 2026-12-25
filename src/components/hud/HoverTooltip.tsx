"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { CalendarDays, Check, House, IndianRupee, LocateFixed, Star, type LucideIcon } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { CATEGORIES, COMPANIONS, TRANSPORTS } from "@/lib/catalog";
import { haversineKm, formatKm } from "@/lib/distance";
import { CategoryBadge } from "./CategoryBadge";

const CARD_W = 248;
const GAP = 14;    // from the pointer
const MARGIN = 8;  // keep-out from the map's edges

/**
 * The card that follows the pointer over a pin: the essentials of that place.
 * `width` and `height` are the map area's size, which the card stays inside.
 */
export function HoverTooltip({ width, height }: { width: number; height: number }) {
  const hovered = useTripStore((s) => s.hovered);
  const spot = useTripStore((s) => s.spots.find((x) => x.id === hovered?.id));
  const currentLocation = useTripStore((s) => s.currentLocation);
  const activeHome = useTripStore((s) => s.homes.find((h) => h.id === s.activeHomeId));

  // The card's layout height (unaffected by the enter/exit transform) drives the
  // placement maths: Framer Motion owns `transform`, so the offset can't live there.
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(160);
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
  if (hovered && width && height) {
    left = hovered.x + GAP;
    if (left + CARD_W > width - MARGIN) left = hovered.x - GAP - CARD_W;
    left = Math.max(MARGIN, Math.min(left, width - CARD_W - MARGIN));
    top = hovered.y - GAP - cardH;
    if (top < MARGIN) top = hovered.y + GAP;
    top = Math.max(MARGIN, Math.min(top, height - cardH - MARGIN));
  }

  const visited = spot?.status === "completed";

  return (
    <AnimatePresence>
      {spot && hovered && (
        <motion.div
          ref={cardRef}
          key={spot.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          style={{ position: "absolute", left, top, width: CARD_W }}
          className="panel pointer-events-none overflow-hidden">
          {spot.photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={spot.photo} alt="" className="h-[116px] w-full bg-sand object-cover" />
          )}

          <div className="p-3">
            <div className="flex items-start gap-2.5">
              <CategoryBadge category={spot.category} visited={visited} size="sm" />
              <div className="min-w-0 flex-1">
                <h3 className="text-[13.5px] font-semibold leading-tight text-ink">{spot.name}</h3>
                <p className="mt-0.5 truncate text-xs text-ink-3">
                  {[CATEGORIES[spot.category].label, spot.district].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>

            <ul className="mt-2.5 space-y-1 text-xs text-ink-2">
              {visited ? (
                <Fact icon={Check}>
                  <span className="text-leaf">
                    Visited{spot.completedAt ? ` ${format(new Date(spot.completedAt), "d MMM yyyy")}` : ""}
                  </span>
                  {spot.rating ? (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 align-[-1px]">
                      <Star className="size-3 fill-turmeric text-turmeric" />
                      {spot.rating}
                    </span>
                  ) : null}
                </Fact>
              ) : (
                spot.scheduledFor && <Fact icon={CalendarDays}>{format(new Date(spot.scheduledFor), "EEE, d MMM yyyy")}</Fact>
              )}
              <Fact icon={TRANSPORTS[spot.transport].icon}>
                {TRANSPORTS[spot.transport].phrase}
                {spot.companion ? `, ${COMPANIONS[spot.companion].phrase}` : ""}
              </Fact>
              {typeof spot.budget === "number" && <Fact icon={IndianRupee}>{spot.budget.toLocaleString("en-IN")}</Fact>}
              {currentLocation && (
                <Fact icon={LocateFixed}>
                  {formatKm(haversineKm([currentLocation.lng, currentLocation.lat], [spot.lng, spot.lat]))} from you
                </Fact>
              )}
              {activeHome && (
                <Fact icon={House}>
                  {formatKm(haversineKm([activeHome.lng, activeHome.lat], [spot.lng, spot.lat]))} from {activeHome.name}
                </Fact>
              )}
            </ul>

            {spot.notes && <p className="mt-2.5 line-clamp-2 border-t border-line pt-2 text-xs leading-snug text-ink-2">{spot.notes}</p>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Fact({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Icon className="mt-px size-3.5 shrink-0 text-ink-3" />
      <span className="min-w-0 flex-1 truncate tabular-nums">{children}</span>
    </li>
  );
}
