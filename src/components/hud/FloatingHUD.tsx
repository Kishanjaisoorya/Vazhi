"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useTripStore } from "@/lib/store";
import { TripBadge } from "./TripBadge";
import { FilterPills } from "./FilterPills";
import { AddSpotFAB } from "./AddSpotFAB";
import { SpotDrawer } from "./SpotDrawer";
import { HoverTooltip } from "./HoverTooltip";
import { ReviewModal } from "./ReviewModal";
import { DistrictFilter } from "./DistrictFilter";
import { LocationControl } from "./LocationControl";
import { HomesControl } from "./HomesControl";
import { DataIO } from "./DataIO";
import { PlaceSearch } from "./PlaceSearch";

export function FloatingHUD() {
  const selectedId = useTripStore((s) => s.selectedId);
  const reviewingId = useTripStore((s) => s.reviewingId);
  const addMode = useTripStore((s) => s.addMode);
  const locationMode = useTripStore((s) => s.locationMode);
  const homeAddMode = useTripStore((s) => s.homeAddMode);

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      {/* Top-left badge */}
      <div className="pointer-events-auto absolute top-5 left-5 flex flex-col gap-2">
        <TripBadge />
        <DistrictFilter />
        <LocationControl />
        <HomesControl />
        <DataIO />
      </div>

      {/* Top-right filters */}
      <div className="pointer-events-auto absolute top-5 right-5">
        <FilterPills />
      </div>

      {/* Top-center place search (Google-Maps style) */}
      <div className="pointer-events-auto absolute top-5 left-1/2 -translate-x-1/2">
        <PlaceSearch />
      </div>

      {/* Bottom-right FAB */}
      <div className="pointer-events-auto absolute bottom-8 right-8">
        <AddSpotFAB />
      </div>

      {/* Add-mode hint */}
      <AnimatePresence>
        {addMode && (
          <motion.div
            initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
            className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 glass px-5 py-2.5 text-sm text-gray-900 font-medium">
            ✨ Click anywhere on the map to drop a new spot
          </motion.div>
        )}
      </AnimatePresence>

      {/* Location-mode hint */}
      <AnimatePresence>
        {locationMode && (
          <motion.div
            initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
            className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 glass px-5 py-2.5 text-sm text-blue-700 font-medium">
            📍 Click on the map to set your current location
          </motion.div>
        )}
      </AnimatePresence>

      {/* Home add-mode hint */}
      <AnimatePresence>
        {homeAddMode && (
          <motion.div
            initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
            className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 glass px-5 py-2.5 text-sm text-amber-700 font-medium">
            🏠 Click on the map to drop a new home
          </motion.div>
        )}
      </AnimatePresence>

      <HoverTooltip />

      <AnimatePresence>
        {selectedId && <SpotDrawer key={selectedId} id={selectedId} />}
      </AnimatePresence>

      <AnimatePresence>
        {reviewingId && <ReviewModal key={reviewingId} id={reviewingId} />}
      </AnimatePresence>
    </div>
  );
}
