"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Menu, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTripStore } from "@/lib/store";
import { useElementHeight, useMediaQuery } from "@/lib/hooks";
import { useEscapeKey } from "@/lib/useOutsideClick";
import { TripBadge } from "./TripBadge";
import { FilterPills, countHiddenFilters } from "./FilterPills";
import { AddSpotFAB } from "./AddSpotFAB";
import { SpotDrawer } from "./SpotDrawer";
import { HoverTooltip } from "./HoverTooltip";
import { ReviewModal } from "./ReviewModal";
import { DistrictFilter } from "./DistrictFilter";
import { LocationControl } from "./LocationControl";
import { HomesControl } from "./HomesControl";
import { DataIO } from "./DataIO";
import { PlaceSearch } from "./PlaceSearch";
import { Sheet } from "./Sheet";
import { Toast } from "./Toast";

const HINTS = {
  add: { text: "✨ Click anywhere on the map to drop a new spot", className: "text-gray-900" },
  location: { text: "📍 Click on the map to set your current location", className: "text-blue-700" },
  home: { text: "🏠 Click on the map to drop a new home", className: "text-amber-700" },
} as const;

// Desktop drawer: HUD top margin + measured right column + gap.
const TOP_MARGIN = 20;
const GAP = 12;

/** The left-column controls. Inline on md+, inside the menu sheet below that. */
function TripControls() {
  return (
    <>
      <TripBadge />
      <DistrictFilter />
      <LocationControl />
      <HomesControl />
      <DataIO />
    </>
  );
}

export function FloatingHUD() {
  const selectedId = useTripStore((s) => s.selectedId);
  const reviewingId = useTripStore((s) => s.reviewingId);
  const addMode = useTripStore((s) => s.addMode);
  const locationMode = useTripStore((s) => s.locationMode);
  const homeAddMode = useTripStore((s) => s.homeAddMode);
  const districtFilter = useTripStore((s) => s.filters.district);
  const hiddenFilters = useTripStore((s) => countHiddenFilters(s.filters));
  const setSelected = useTripStore((s) => s.setSelected);
  const setReviewing = useTripStore((s) => s.setReviewing);
  const setAddMode = useTripStore((s) => s.setAddMode);
  const setLocationMode = useTripStore((s) => s.setLocationMode);
  const setHomeAddMode = useTripStore((s) => s.setHomeAddMode);

  // Below md: one top bar (menu · search · filters) and the drawer as a bottom sheet.
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // The right column (pill panel on xl+, a Filters button below that) is measured
  // so the desktop drawer hangs underneath it instead of covering it.
  const rightRef = useRef<HTMLDivElement>(null);
  const rightHeight = useElementHeight(rightRef);

  // Mobile sheets get out of the way once the user needs the map.
  useEffect(() => {
    if (addMode || locationMode || homeAddMode) {
      setMenuOpen(false);
      setFiltersOpen(false);
    }
  }, [addMode, locationMode, homeAddMode]);
  useEffect(() => { setMenuOpen(false); }, [districtFilter]);
  useEffect(() => {
    if (isDesktop) {
      setMenuOpen(false);
      setFiltersOpen(false);
    }
  }, [isDesktop]);

  // Catch-all Escape. Registered at mount, so popovers/sheets/pickers opened
  // later sit above it in the stack and close first.
  useEscapeKey(() => {
    if (reviewingId) setReviewing(null);
    else if (selectedId) setSelected(null);
    else if (addMode) setAddMode(false);
    else if (locationMode) setLocationMode(false);
    else if (homeAddMode) setHomeAddMode(false);
  });

  const hintKey = addMode ? "add" : locationMode ? "location" : homeAddMode ? "home" : null;
  const hint = hintKey ? HINTS[hintKey] : null;
  const showFab = isDesktop || !selectedId; // the bottom sheet covers the FAB's corner

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      {/* ── Top bar: [left controls] [search] [filters] ───────────────────
          On md+ the side columns split the leftover width equally, so the
          search stays centred until a side column hits its content width —
          after that the search shrinks rather than overlapping anything. */}
      <div className="absolute inset-x-3 top-3 flex items-start gap-2 md:inset-x-5 md:top-5 md:gap-3">
        <div className="flex shrink-0 justify-start md:min-w-0 md:flex-1 md:basis-0">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open trip menu"
            aria-expanded={menuOpen}
            className="pointer-events-auto glass grid size-[42px] place-items-center text-gray-700 md:hidden">
            <Menu className="size-5" />
          </button>
          <div className="pointer-events-auto hidden flex-col gap-2 md:flex">
            <TripControls />
          </div>
        </div>

        {/* Centre: the search fills the bar on mobile and is up to 420px on md+.
            Placing-mode hints hang beneath it (beneath the whole bar on mobile). */}
        <div className="pointer-events-auto min-w-0 flex-1 md:relative md:min-w-[200px] md:flex-none md:shrink md:basis-[420px]">
          <PlaceSearch />
          <AnimatePresence>
            {hint && (
              <motion.div
                key={hintKey}
                initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }}
                className="pointer-events-none absolute inset-x-0 top-full mt-2 flex justify-center">
                <div className={`glass w-max max-w-full px-4 py-2 text-center text-sm font-medium ${hint.className}`}>
                  {hint.text}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: the pill panel on xl+, otherwise a Filters button opening a sheet. */}
        <div ref={rightRef} className="flex shrink-0 justify-end md:min-w-0 md:flex-1 md:basis-0">
          <div className="pointer-events-auto hidden xl:block">
            <FilterPills />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-label="Open filters"
            aria-expanded={filtersOpen}
            className="pointer-events-auto glass relative flex size-[42px] items-center justify-center gap-2 text-sm font-medium text-gray-700 md:size-auto md:px-3.5 md:py-2.5 xl:hidden">
            <SlidersHorizontal className="size-4" />
            <span className="hidden md:inline">Filters</span>
            {hiddenFilters > 0 && (
              <span
                title={`${hiddenFilters} filter${hiddenFilters === 1 ? "" : "s"} switched off`}
                className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white md:static">
                {hiddenFilters}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ── Spot drawer: a panel under the right column on md+ (kept clear of
          the FAB by the bottom offset), a full-width bottom sheet on phones. */}
      {isDesktop ? (
        <div
          className="pointer-events-none absolute bottom-28 right-5 flex flex-col items-end"
          style={{ top: TOP_MARGIN + rightHeight + GAP }}>
          <AnimatePresence>
            {selectedId && <SpotDrawer key={selectedId} id={selectedId} variant="panel" />}
          </AnimatePresence>
        </div>
      ) : (
        <AnimatePresence>
          {selectedId && <SpotDrawer key={selectedId} id={selectedId} variant="sheet" />}
        </AnimatePresence>
      )}

      {/* ── Add-spot FAB ─────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showFab && (
          <motion.div
            key="fab"
            initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto absolute bottom-6 right-4 md:bottom-8 md:right-8">
            <AddSpotFAB />
          </motion.div>
        )}
      </AnimatePresence>

      <HoverTooltip />

      {/* ── Mobile sheets ────────────────────────────────────────────────── */}
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} side="left" title="Your trip">
        <div className="flex flex-col gap-2 pb-2">
          <TripControls />
        </div>
      </Sheet>
      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} side="bottom" title="Filters">
        <FilterPills layout="sheet" />
      </Sheet>

      <AnimatePresence>
        {reviewingId && <ReviewModal key={reviewingId} id={reviewingId} />}
      </AnimatePresence>

      <Toast />
    </div>
  );
}
