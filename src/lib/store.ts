"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ZodType } from "zod";
import { Category, Transport, CurrentLocation, SpotLenient, HomeLenient, TripExport } from "./types";
import type { Spot, Home } from "./types";
import type { DistrictFeature } from "./geo";
import { fetchStations, type RailwayStation } from "./railway";
import { newId } from "./id";
import { createGuardedLocalStorage, NOTICE_TAGS } from "./persistence";
import { notify } from "./notices";

export type { Home, CurrentLocation } from "./types";

type Filters = {
  categories: Set<Category>;
  transports: Set<Transport>;
  showCompleted: boolean;
  district: string | null; // null = all
};

export type ToastOptions = {
  /** One button on the toast, e.g. Undo. */
  action?: { label: string; onClick: () => void };
  /** "error" tints the toast red. */
  tone?: "error";
  /** How long it stays up, in ms (default: 4 s, or 7 s when it has an action). */
  duration?: number;
};
export type Toast = ToastOptions & { id: number; msg: string };

/** What a caller must supply to add a spot; status and the list fields get defaults. */
export type NewSpot = Omit<Spot, "status" | "packingList" | "todoList" | "gallery"> &
  Partial<Pick<Spot, "status" | "packingList" | "todoList" | "gallery">>;

export type ImportResult =
  | { ok: true; spots: number; homes: number; skippedSpots: number; skippedHomes: number }
  | { ok: false; error: string };

type State = {
  spots: Spot[];
  /** True once saved data has been read (or found absent) on the client. */
  hasHydrated: boolean;
  hovered: { id: string; x: number; y: number } | null;
  /** The place whose row is under the pointer in the list; its pin is drawn larger. */
  peekId: string | null;
  selectedId: string | null;
  reviewingId: string | null;       // drives the post-trip review modal
  addMode: boolean;
  locationMode: boolean;            // when true, next map click sets currentLocation
  homeAddMode: boolean;             // when true, next map click adds a new home
  currentLocation: CurrentLocation | null;
  homes: Home[];
  activeHomeId: string | null;
  filters: Filters;
  districts: string[];              // master list, populated from GeoJSON
  districtFeatures: DistrictFeature[]; // polygons for border-based filtering
  railwayStations: RailwayStation[];
  railwayStatus: "idle" | "loading" | "ready" | "error";
  // Search (Google-Maps-style place lookup)
  searchPin: { lng: number; lat: number; label: string; district?: string } | null;
  flyTarget: { lng: number; lat: number; zoom?: number; nonce: number } | null;
  toast: Toast | null;              // single transient notice (bottom-centre), optional action e.g. Undo
  // actions
  addSpot: (s: NewSpot, at?: number) => void; // `at` re-inserts at an index (used by Undo)
  updateSpot: (id: string, patch: Partial<Spot>) => void;
  removeSpot: (id: string) => void;
  toggleStatus: (id: string) => void;
  markCompleted: (id: string) => void;
  setHovered: (h: { id: string; x: number; y: number } | null) => void;
  setPeek: (id: string | null) => void;
  setSelected: (id: string | null) => void;
  setReviewing: (id: string | null) => void;
  setAddMode: (v: boolean) => void;
  setLocationMode: (v: boolean) => void;
  setCurrentLocation: (loc: CurrentLocation | null) => void;
  setHomeAddMode: (v: boolean) => void;
  addHome: (h: Omit<Home, "id"> & { id?: string }) => string;
  updateHome: (id: string, patch: Partial<Home>) => void;
  removeHome: (id: string) => void;
  setActiveHome: (id: string | null) => void;
  toggleCategory: (c: Category) => void;
  toggleTransport: (t: Transport) => void;
  toggleShowCompleted: () => void;
  setDistrictFilter: (d: string | null) => void;
  /** Everything back on, and no district. */
  resetFilters: () => void;
  setDistricts: (list: string[]) => void;
  setDistrictFeatures: (feats: DistrictFeature[]) => void;
  setSearchPin: (p: { lng: number; lat: number; label: string; district?: string } | null) => void;
  flyTo: (lng: number, lat: number, zoom?: number) => void;
  loadRailwayStations: () => Promise<void>;
  exportData: () => string;
  importData: (json: string, mode?: "replace" | "merge") => ImportResult;
  showToast: (msg: string, opts?: ToastOptions) => void;
  dismissToast: () => void;
};

// ── Persistence ──────────────────────────────────────────────────────────────
// Only durable data is written to localStorage. Transient UI state (hover,
// selection, placing modes, search pin, fly target) and derived data that is
// reloaded from files on every start (districts, railway stations) are not.

export const PERSIST_KEY = "vazhi-trip";
export const PERSIST_VERSION = 1;

/** The slice of the store that survives a reload. Sets become arrays here. */
export type PersistedTripState = {
  spots: Spot[];
  homes: Home[];
  activeHomeId: string | null;
  currentLocation: CurrentLocation | null;
  filters: {
    categories: Category[];
    transports: Transport[];
    showCompleted: boolean;
    district: string | null;
  };
};

const ALL_CATEGORIES = Category.options;
const ALL_TRANSPORTS = Transport.options;

const freshLists = (): Pick<Spot, "packingList" | "todoList" | "gallery"> => ({
  packingList: [],
  todoList: [],
  gallery: [],
});

/** Shown on the very first visit only. Once anything has been saved, an empty list means the user cleared it. */
export const SAMPLE_SPOTS: Spot[] = [
  { id: "1", name: "Meenakshi Temple", lng: 78.1198, lat: 9.9195, category: "temple", transport: "car", status: "pending", ...freshLists() },
  { id: "2", name: "Marina Beach", lng: 80.2824, lat: 13.0500, category: "shopping", transport: "walk", status: "completed", ...freshLists() },
  { id: "3", name: "Ooty Hills", lng: 76.6932, lat: 11.4064, category: "hills", transport: "car", status: "pending", ...freshLists() },
  { id: "4", name: "Saravana Bhavan (T. Nagar)", lng: 80.2340, lat: 13.0418, category: "food", transport: "bike", status: "pending", ...freshLists() },
  { id: "5", name: "Brihadeeswarar Temple", lng: 79.1316, lat: 10.7828, category: "temple", transport: "car", status: "completed", ...freshLists() },
];

/** Validate a list of records one by one; invalid ones and duplicate ids are counted, not kept. */
function parseRecords<T extends { id: string }>(
  input: unknown,
  schema: ZodType<T>,
): { records: T[]; skipped: number } {
  if (!Array.isArray(input)) return { records: [], skipped: 0 };
  const records: T[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const item of input) {
    const res = schema.safeParse(item);
    if (!res.success || seen.has(res.data.id)) {
      skipped += 1;
      continue;
    }
    seen.add(res.data.id);
    records.push(res.data);
  }
  return { records, skipped };
}

/** Keep the recognised members of a saved enum list; a missing list means "everything on". */
function parseEnumList<T extends string>(
  input: unknown,
  schema: ZodType<T>,
  fallback: readonly T[],
): T[] {
  if (!Array.isArray(input)) return [...fallback];
  const out: T[] = [];
  for (const item of input) {
    const r = schema.safeParse(item);
    if (r.success && !out.includes(r.data)) out.push(r.data);
  }
  return out;
}

/** "Home 1", "Home 2"… — the lowest number not already used, so deleting a home never causes a duplicate name. */
export function nextHomeName(homes: readonly Home[]): string {
  const used = new Set(homes.map((h) => h.name.trim().toLowerCase()));
  let n = 1;
  while (used.has(`home ${n}`)) n += 1;
  return `Home ${n}`;
}

/** `candidate` if it names one of `homes`, else the first home (or null). */
const pickActiveHome = (candidate: unknown, homes: Home[]): string | null =>
  typeof candidate === "string" && homes.some((h) => h.id === candidate) ? candidate : (homes[0]?.id ?? null);

/** Tolerant decoder for anything that claims to be persisted trip state, whatever its version. */
function decodePersisted(raw: unknown): { state: PersistedTripState; skipped: number } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const spots = parseRecords(r.spots, SpotLenient);
  const homes = parseRecords(r.homes, HomeLenient);
  const loc = CurrentLocation.safeParse(r.currentLocation);
  const f = (r.filters && typeof r.filters === "object" ? r.filters : {}) as Record<string, unknown>;
  return {
    state: {
      spots: spots.records,
      homes: homes.records,
      activeHomeId: pickActiveHome(r.activeHomeId, homes.records),
      currentLocation: loc.success ? loc.data : null,
      filters: {
        categories: parseEnumList(f.categories, Category, ALL_CATEGORIES),
        transports: parseEnumList(f.transports, Transport, ALL_TRANSPORTS),
        showCompleted: typeof f.showCompleted === "boolean" ? f.showCompleted : true,
        district: typeof f.district === "string" && f.district ? f.district : null,
      },
    },
    skipped: spots.skipped + homes.skipped,
  };
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export const tripStorage = createGuardedLocalStorage<PersistedTripState>({
  // Durable slices are replaced immutably, so reference equality is enough.
  isUnchanged: (prev, next) =>
    prev.spots === next.spots &&
    prev.homes === next.homes &&
    prev.activeHomeId === next.activeHomeId &&
    prev.currentLocation === next.currentLocation &&
    prev.filters.showCompleted === next.filters.showCompleted &&
    prev.filters.district === next.filters.district &&
    sameList(prev.filters.categories, next.filters.categories) &&
    sameList(prev.filters.transports, next.filters.transports),
});

/** Combine what storage held with the freshly created store. */
function mergePersisted(persisted: unknown, current: State): State {
  try {
    if (persisted === undefined) {
      // Nothing usable in storage. An empty storage means a first visit → show the
      // sample trip. Unreadable storage starts empty instead; its raw copy was backed up.
      const firstVisit = tripStorage.status() !== "corrupt";
      return {
        ...current,
        spots: firstVisit ? SAMPLE_SPOTS.map((s) => ({ ...s, ...freshLists() })) : [],
        hasHydrated: true,
      };
    }
    const { state: p, skipped } = decodePersisted(persisted);
    if (skipped > 0) {
      // The next write would drop them for good, so keep the raw copy around.
      console.warn(`[store] ${skipped} saved record(s) failed validation and were skipped`);
      tripStorage.backup("skipped", persisted);
      notify({
        tag: NOTICE_TAGS.skipped,
        kind: "warning",
        sticky: true,
        text: `${skipped} saved ${skipped === 1 ? "record was" : "records were"} unreadable and skipped. A copy was kept in browser storage under a backup key.`,
      });
    }
    return {
      ...current,
      spots: p.spots,
      homes: p.homes,
      activeHomeId: p.activeHomeId,
      currentLocation: p.currentLocation,
      filters: {
        categories: new Set(p.filters.categories),
        transports: new Set(p.filters.transports),
        showCompleted: p.filters.showCompleted,
        district: p.filters.district,
      },
      hasHydrated: true,
    };
  } catch (err) {
    console.error("[store] could not merge saved trip", err);
    tripStorage.block(
      "Your saved trip could not be loaded, so saving is paused to protect the stored copy. You can still export what is on screen.",
    );
    return { ...current, hasHydrated: true };
  }
}

/** `persist` swallows hydration errors; make sure the UI still unblocks and nothing gets overwritten. */
function handleRehydrateFailure(error: unknown): void {
  console.error("[store] could not restore saved trip", error);
  tripStorage.block(
    "Your saved trip could not be restored, so saving is paused to protect the stored copy. Reload to try again, or export what is on screen.",
  );
  useTripStore.setState({ hasHydrated: true });
}

export const useTripStore = create<State>()(
  persist(
    (set, get) => ({
      spots: [], // seeded with SAMPLE_SPOTS on the very first visit — see mergePersisted
      hasHydrated: false,
      hovered: null,
      peekId: null,
      selectedId: null,
      reviewingId: null,
      addMode: false,
      locationMode: false,
      homeAddMode: false,
      currentLocation: null,
      homes: [],
      activeHomeId: null,
      filters: {
        categories: new Set(ALL_CATEGORIES),
        transports: new Set(ALL_TRANSPORTS),
        showCompleted: true,
        district: null,
      },
      districts: [],
      districtFeatures: [],
      railwayStations: [],
      railwayStatus: "idle",
      searchPin: null,
      flyTarget: null,
      toast: null,
      addSpot: (s, at) => set((st) => {
        const spot: Spot = { status: "pending", ...freshLists(), ...s };
        const spots = [...st.spots];
        if (at != null && at >= 0 && at <= spots.length) spots.splice(at, 0, spot);
        else spots.push(spot);
        return { spots, addMode: false };
      }),
      updateSpot: (id, patch) => set((st) => ({ spots: st.spots.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      removeSpot: (id) => set((st) => ({
        spots: st.spots.filter((x) => x.id !== id),
        selectedId: st.selectedId === id ? null : st.selectedId,
        reviewingId: st.reviewingId === id ? null : st.reviewingId,
        hovered: st.hovered?.id === id ? null : st.hovered,
        peekId: st.peekId === id ? null : st.peekId,
      })),
      toggleStatus: (id) => set((st) => ({
        spots: st.spots.map((x) =>
          x.id === id
            ? { ...x, status: x.status === "pending" ? "completed" : "pending", completedAt: x.status === "pending" ? new Date().toISOString() : null }
            : x
        ),
      })),
      markCompleted: (id) => set((st) => ({
        spots: st.spots.map((x) => x.id === id ? { ...x, status: "completed", completedAt: new Date().toISOString() } : x),
        reviewingId: id,
      })),
      setHovered: (h) => set({ hovered: h }),
      setPeek: (id) => set({ peekId: id }),
      // Opening or closing a place drops any hover card, so a stale one never stays frozen on screen.
      setSelected: (id) => set({ selectedId: id, hovered: null, peekId: null }),
      setReviewing: (id) => set({ reviewingId: id }),
      setAddMode: (v) => set((st) => ({ addMode: v, locationMode: v ? false : st.locationMode, homeAddMode: v ? false : st.homeAddMode })),
      setLocationMode: (v) => set((st) => ({ locationMode: v, addMode: v ? false : st.addMode, homeAddMode: v ? false : st.homeAddMode })),
      setHomeAddMode: (v) => set((st) => ({ homeAddMode: v, addMode: v ? false : st.addMode, locationMode: v ? false : st.locationMode })),
      setCurrentLocation: (loc) => set({ currentLocation: loc, locationMode: false }),
      addHome: (h) => {
        const id = h.id ?? newId();
        set((st) => ({
          homes: [...st.homes, { id, name: h.name, lng: h.lng, lat: h.lat }],
          activeHomeId: st.activeHomeId ?? id, // first home auto-activates
          homeAddMode: false,
        }));
        return id;
      },
      updateHome: (id, patch) => set((st) => ({
        homes: st.homes.map((h) => (h.id === id ? { ...h, ...patch } : h)),
      })),
      removeHome: (id) => set((st) => {
        const homes = st.homes.filter((h) => h.id !== id);
        return {
          homes,
          activeHomeId: st.activeHomeId === id ? (homes[0]?.id ?? null) : st.activeHomeId,
        };
      }),
      setActiveHome: (id) => set({ activeHomeId: id }),
      toggleCategory: (c) => set((st) => {
        const next = new Set(st.filters.categories);
        if (next.has(c)) next.delete(c); else next.add(c);
        return { filters: { ...st.filters, categories: next } };
      }),
      toggleTransport: (t) => set((st) => {
        const next = new Set(st.filters.transports);
        if (next.has(t)) next.delete(t); else next.add(t);
        return { filters: { ...st.filters, transports: next } };
      }),
      toggleShowCompleted: () => set((st) => ({ filters: { ...st.filters, showCompleted: !st.filters.showCompleted } })),
      setDistrictFilter: (d) => set((st) => ({ filters: { ...st.filters, district: d } })),
      resetFilters: () => set({
        filters: {
          categories: new Set(ALL_CATEGORIES),
          transports: new Set(ALL_TRANSPORTS),
          showCompleted: true,
          district: null,
        },
      }),
      setDistricts: (list) => set({ districts: list }),
      setDistrictFeatures: (feats) => set({ districtFeatures: feats }),
      setSearchPin: (p) => set({ searchPin: p }),
      flyTo: (lng, lat, zoom) => set({ flyTarget: { lng, lat, zoom, nonce: Date.now() } }),
      loadRailwayStations: async () => {
        const status = get().railwayStatus;
        if (status === "loading" || status === "ready") return;
        set({ railwayStatus: "loading" });
        try {
          set({ railwayStations: await fetchStations(), railwayStatus: "ready" });
        } catch (err) {
          console.warn("[store] loadRailwayStations failed", err);
          set({ railwayStatus: "error" });
        }
      },
      exportData: () => {
        const st = get();
        const payload = {
          version: 1,
          exportedAt: new Date().toISOString(),
          spots: st.spots,
          homes: st.homes,
          activeHomeId: st.activeHomeId,
          currentLocation: st.currentLocation,
        };
        return JSON.stringify(payload, null, 2);
      },
      importData: (json, mode = "replace") => {
        let data: unknown;
        try {
          data = JSON.parse(json);
        } catch {
          return { ok: false, error: "That file is not valid JSON" };
        }
        const envelope = TripExport.safeParse(data);
        if (!envelope.success || (!Array.isArray(envelope.data.spots) && !Array.isArray(envelope.data.homes))) {
          return { ok: false, error: "That file is not a Vazhi trip export (no spots or homes found)" };
        }
        // Each record is validated on its own: a bogus category, coordinates off the
        // map or a missing id drop that record only, and the count is reported back.
        const { records: spots, skipped: skippedSpots } = parseRecords(envelope.data.spots, SpotLenient);
        const { records: homes, skipped: skippedHomes } = parseRecords(envelope.data.homes, HomeLenient);
        const loc = CurrentLocation.safeParse(envelope.data.currentLocation);
        const importedLocation = loc.success ? loc.data : null;
        const importedActive = envelope.data.activeHomeId ?? null;

        if (mode === "replace") {
          set({
            spots,
            homes,
            activeHomeId: pickActiveHome(importedActive, homes),
            currentLocation: importedLocation,
            // The spot that was open may no longer exist.
            selectedId: null,
            reviewingId: null,
            hovered: null,
            peekId: null,
          });
          return { ok: true, spots: spots.length, homes: homes.length, skippedSpots, skippedHomes };
        }

        // merge — keep existing, append new ids only
        const st = get();
        const spotIds = new Set(st.spots.map((s) => s.id));
        const homeIds = new Set(st.homes.map((h) => h.id));
        const newSpots = spots.filter((s) => !spotIds.has(s.id));
        const newHomes = homes.filter((h) => !homeIds.has(h.id));
        const mergedHomes = [...st.homes, ...newHomes];
        set({
          spots: [...st.spots, ...newSpots],
          homes: mergedHomes,
          activeHomeId:
            st.activeHomeId && mergedHomes.some((h) => h.id === st.activeHomeId)
              ? st.activeHomeId
              : pickActiveHome(importedActive, mergedHomes),
          currentLocation: st.currentLocation ?? importedLocation,
        });
        return { ok: true, spots: newSpots.length, homes: newHomes.length, skippedSpots, skippedHomes };
      },
      showToast: (msg, opts) => set({ toast: { ...opts, id: Date.now(), msg } }),
      dismissToast: () => set({ toast: null }),
    }),
    {
      name: PERSIST_KEY,
      version: PERSIST_VERSION,
      storage: tripStorage,
      // The server and the first client render both see an empty trip, so React
      // hydrates cleanly and never flashes the sample spots. TripPersistence calls
      // `useTripStore.persist.rehydrate()` right after React has hydrated.
      skipHydration: true,
      partialize: (s): PersistedTripState => ({
        spots: s.spots,
        homes: s.homes,
        activeHomeId: s.activeHomeId,
        currentLocation: s.currentLocation,
        filters: {
          categories: [...s.filters.categories],
          transports: [...s.filters.transports],
          showCompleted: s.filters.showCompleted,
          district: s.filters.district,
        },
      }),
      // Called only when the stored version differs from PERSIST_VERSION. Version 0
      // never shipped (persistence arrived with v1), so there is nothing to reshape
      // yet; future bumps transform `persisted` step by step here, and the tolerant
      // decoder then validates whatever comes out.
      migrate: (persisted, fromVersion) => {
        if (fromVersion > PERSIST_VERSION) {
          console.warn(`[store] saved trip is from a newer app version (${fromVersion}); loading what is recognised`);
        }
        return decodePersisted(persisted).state;
      },
      merge: mergePersisted,
      onRehydrateStorage: () => (_state, error) => {
        if (error) handleRehydrateFailure(error);
      },
    },
  ),
);
