"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTripStore } from "@/lib/store";
import { useElementSize, useMediaQuery } from "@/lib/hooks";
import { useEscapeKey } from "@/lib/useOutsideClick";
import { cx } from "@/lib/cx";
import { MapShell } from "./map/MapShell";
import { BrandMark, Wordmark } from "./Brand";
import { TripSummary } from "./hud/TripSummary";
import { Filters } from "./hud/Filters";
import { PlacesList } from "./hud/PlacesList";
import { AddSpotFAB } from "./hud/AddSpotFAB";
import { SpotDetail } from "./hud/SpotDetail";
import { HoverTooltip } from "./hud/HoverTooltip";
import { ReviewModal } from "./hud/ReviewModal";
import { DistrictFilter } from "./hud/DistrictFilter";
import { LocationControl } from "./hud/LocationControl";
import { HomesControl } from "./hud/HomesControl";
import { DataIO } from "./hud/DataIO";
import { PlaceSearch } from "./hud/PlaceSearch";
import { Toast } from "./hud/Toast";

/** What the next click on the map will do, while one of the placing modes is on. */
const PLACING_HINTS = {
  add: "the map where the place is",
  location: "the map where you are now",
  home: "the map where your home is",
} as const;

/**
 * The page: a side panel (search, trip summary, filters, the places) beside
 * the map. Under 1024px the panel becomes a drawer behind a menu button, the
 * search moves onto the map and an open place is a bottom sheet.
 *
 * The panel is one element in both layouts — CSS decides where it sits — so the
 * server-rendered page is already right on every screen and nothing inside it
 * is mounted twice.
 */
export function AppShell() {
  const selectedId = useTripStore((s) => s.selectedId);
  const reviewingId = useTripStore((s) => s.reviewingId);
  const addMode = useTripStore((s) => s.addMode);
  const locationMode = useTripStore((s) => s.locationMode);
  const homeAddMode = useTripStore((s) => s.homeAddMode);
  const districtFilter = useTripStore((s) => s.filters.district);
  const setSelected = useTripStore((s) => s.setSelected);
  const setReviewing = useTripStore((s) => s.setReviewing);
  const setAddMode = useTripStore((s) => s.setAddMode);
  const setLocationMode = useTripStore((s) => s.setLocationMode);
  const setHomeAddMode = useTripStore((s) => s.setHomeAddMode);

  const isDesktop = useMediaQuery("(min-width: 1024px)", true);
  const isTouch = useMediaQuery("(pointer: coarse)", false);
  const [panelOpen, setPanelOpen] = useState(true);     // desktop: the panel can be folded away
  const [drawerOpen, setDrawerOpen] = useState(false);  // phones: the panel as a drawer

  const mapAreaRef = useRef<HTMLDivElement>(null);
  const mapArea = useElementSize(mapAreaRef);

  const placing = addMode ? "add" : locationMode ? "location" : homeAddMode ? "home" : null;

  // The drawer gets out of the way as soon as the map is needed.
  useEffect(() => { if (placing) setDrawerOpen(false); }, [placing]);
  useEffect(() => { setDrawerOpen(false); }, [districtFilter]);
  useEffect(() => { if (isDesktop) setDrawerOpen(false); }, [isDesktop]);
  // A place opened from the map is shown in the panel, so bring the panel back.
  useEffect(() => { if (selectedId) setPanelOpen(true); }, [selectedId]);

  const stopPlacing = () => {
    setAddMode(false);
    setLocationMode(false);
    setHomeAddMode(false);
  };

  // Catch-all Escape. Registered first, so popovers, pickers and the drawer —
  // opened later — sit above it in the stack and close first.
  useEscapeKey(() => {
    if (reviewingId) setReviewing(null);
    else if (selectedId) setSelected(null);
    else if (placing) stopPlacing();
  });
  useEscapeKey(() => setDrawerOpen(false), drawerOpen);

  return (
    <div className="flex h-full w-full">
      {/* Phones: dim the map behind the open drawer. */}
      <div
        aria-hidden
        onClick={() => setDrawerOpen(false)}
        className={cx(
          "fixed inset-0 z-40 bg-ink/40 transition-opacity duration-200 lg:hidden",
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        aria-label="Your trip"
        inert={!isDesktop && !drawerOpen}
        className={cx(
          "fixed inset-y-0 left-0 z-50 flex w-[360px] max-w-[calc(100vw-2.75rem)] flex-col border-r border-line bg-paper transition-transform duration-300 ease-out",
          "lg:static lg:z-auto lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:transition-none",
          drawerOpen ? "translate-x-0 shadow-[0_0_40px_rgb(31_28_24/0.3)] lg:shadow-none" : "-translate-x-full",
          !panelOpen && "lg:hidden",
        )}>
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 pl-4 pr-2.5">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <Wordmark />
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Hide the panel"
            title="Hide the panel"
            className="btn btn-ghost btn-icon hidden lg:inline-flex">
            <PanelLeftClose className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close"
            className="btn btn-ghost btn-icon lg:hidden">
            <X className="size-[18px]" />
          </button>
        </header>

        {isDesktop && selectedId ? (
          <SpotDetail key={selectedId} id={selectedId} variant="panel" />
        ) : (
          <>
            {/* On phones the search sits on the map instead. */}
            <div className="hidden shrink-0 px-4 pb-4 lg:block">
              <PlaceSearch />
            </div>
            <TripSummary />
            <section className="shrink-0 border-t border-line px-4 py-3" aria-label="Filters">
              <DistrictFilter />
              <Filters />
            </section>
            <PlacesList onPick={() => setDrawerOpen(false)} />
            <footer className="relative grid shrink-0 grid-cols-3 gap-1 border-t border-line p-2">
              <LocationControl />
              <HomesControl />
              <DataIO />
            </footer>
          </>
        )}
      </aside>

      <div ref={mapAreaRef} className="relative min-w-0 flex-1">
        <MapShell />

        <div className="pointer-events-none absolute inset-0 z-10">
          {/* Phones: menu and search along the top. */}
          <div className="absolute inset-x-3 top-3 flex items-start gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open your trip"
              aria-expanded={drawerOpen}
              className="panel pointer-events-auto grid size-11 shrink-0 place-items-center rounded-xl text-ink">
              <Menu className="size-5" />
            </button>
            <div className="pointer-events-auto min-w-0 flex-1">
              <PlaceSearch floating />
            </div>
          </div>

          {/* Desktop, panel folded away: the way back. */}
          {!panelOpen && (
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              aria-label="Show the panel"
              title="Show the panel"
              className="panel map-btn pointer-events-auto absolute left-3 top-3 hidden rounded-[10px] lg:grid">
              <PanelLeftOpen className="size-[18px]" />
            </button>
          )}

          {/* While the next map click places something, say so. */}
          <AnimatePresence>
            {placing && (
              <motion.div
                key={placing}
                initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="absolute inset-x-3 top-[68px] flex justify-center lg:top-3">
                <div
                  role="status"
                  className="pointer-events-auto flex items-center gap-2 rounded-[10px] bg-ink py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium text-white shadow-[0_8px_24px_-8px_rgb(31_28_24/0.5)]">
                  <span>{isTouch ? "Tap" : "Click"} {PLACING_HINTS[placing]}</span>
                  <button
                    type="button"
                    onClick={stopPlacing}
                    className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-white/75 hover:bg-white/10 hover:text-white">
                    Cancel
                    <kbd className="hidden rounded border border-white/25 px-1 text-[10px] leading-4 text-white/70 lg:inline">Esc</kbd>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Phones: the add button, unless an open place's sheet covers that corner. */}
          {!selectedId && (
            <div className="pointer-events-auto absolute bottom-11 right-3 lg:hidden">
              <AddSpotFAB />
            </div>
          )}

          <HoverTooltip width={mapArea.width} height={mapArea.height} />

          {/* Phones: an open place is a bottom sheet over the map. */}
          {!isDesktop && (
            <AnimatePresence>
              {selectedId && <SpotDetail key={selectedId} id={selectedId} variant="sheet" />}
            </AnimatePresence>
          )}

          <AnimatePresence>
            {reviewingId && <ReviewModal key={reviewingId} id={reviewingId} />}
          </AnimatePresence>

          <Toast />
        </div>
      </div>
    </div>
  );
}
