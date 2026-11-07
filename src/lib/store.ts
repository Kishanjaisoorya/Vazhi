"use client";

import { create } from "zustand";
import type { Spot, Category, Transport } from "./types";
import type { DistrictFeature } from "./geo";
import { findDistrictName } from "./geo";
import { fetchSouthIndiaStations, type RailwayStation } from "./railway";

type Filters = {
  categories: Set<Category>;
  transports: Set<Transport>;
  showCompleted: boolean;
  district: string | null; // null = all
};

export type Toast = {
  id: number;
  msg: string;
  action?: { label: string; onClick: () => void };
};

/** What callers pass to addSpot — the list fields are filled in by the store. */
export type NewSpot = Omit<Spot, "packingList" | "todoList" | "gallery"> &
  Partial<Pick<Spot, "packingList" | "todoList" | "gallery">>;

export type Home = {
  id: string;
  name: string;
  lng: number;
  lat: number;
};

type State = {
  spots: Spot[];
  hovered: { id: string; x: number; y: number } | null;
  selectedId: string | null;
  reviewingId: string | null;       // drives the post-trip review modal
  addMode: boolean;
  locationMode: boolean;            // when true, next map click sets currentLocation
  homeAddMode: boolean;             // when true, next map click adds a new home
  currentLocation: { lng: number; lat: number; label?: string } | null;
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
  setSelected: (id: string | null) => void;
  setReviewing: (id: string | null) => void;
  setAddMode: (v: boolean) => void;
  setLocationMode: (v: boolean) => void;
  setCurrentLocation: (loc: { lng: number; lat: number; label?: string } | null) => void;
  setHomeAddMode: (v: boolean) => void;
  addHome: (h: Omit<Home, "id"> & { id?: string }) => string;
  updateHome: (id: string, patch: Partial<Home>) => void;
  removeHome: (id: string) => void;
  setActiveHome: (id: string | null) => void;
  toggleCategory: (c: Category) => void;
  toggleTransport: (t: Transport) => void;
  setDistrictFilter: (d: string | null) => void;
  setDistricts: (list: string[]) => void;
  setDistrictFeatures: (feats: DistrictFeature[]) => void;
  setSearchPin: (p: { lng: number; lat: number; label: string; district?: string } | null) => void;
  flyTo: (lng: number, lat: number, zoom?: number) => void;
  loadRailwayStations: () => Promise<void>;
  exportData: () => string;
  importData: (json: string, mode?: "replace" | "merge") => { ok: true; spots: number; homes: number } | { ok: false; error: string };
  showToast: (msg: string, action?: Toast["action"]) => void;
  dismissToast: () => void;
};

const baseDefaults = { packingList: [], todoList: [], gallery: [] };

export const useTripStore = create<State>((set, get) => ({
  spots: [
    { id: "1", name: "Meenakshi Temple", lng: 78.1198, lat: 9.9195, category: "temple", transport: "car", status: "pending", ...baseDefaults },
    { id: "2", name: "Marina Beach", lng: 80.2824, lat: 13.0500, category: "shopping", transport: "walk", status: "completed", ...baseDefaults },
    { id: "3", name: "Ooty Hills", lng: 76.6932, lat: 11.4064, category: "hills", transport: "car", status: "pending", ...baseDefaults },
    { id: "4", name: "Saravana Bhavan (T. Nagar)", lng: 80.2340, lat: 13.0418, category: "food", transport: "bike", status: "pending", ...baseDefaults },
    { id: "5", name: "Brihadeeswarar Temple", lng: 79.1316, lat: 10.7828, category: "temple", transport: "car", status: "completed", ...baseDefaults },
  ],
  hovered: null,
  selectedId: null,
  reviewingId: null,
  addMode: false,
  locationMode: false,
  homeAddMode: false,
  currentLocation: null,
  homes: [],
  activeHomeId: null,
  filters: {
    categories: new Set(["temple", "food", "hills", "shopping"]),
    transports: new Set(["bus", "bike", "car", "walk", "train"]),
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
    const spots = [...st.spots];
    const spot = { ...baseDefaults, ...s };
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
  // Opening/closing the drawer drops any hover card so a stale one never stays frozen on screen.
  setSelected: (id) => set({ selectedId: id, hovered: null }),
  setReviewing: (id) => set({ reviewingId: id }),
  setAddMode: (v) => set((st) => ({ addMode: v, locationMode: v ? false : st.locationMode, homeAddMode: v ? false : st.homeAddMode })),
  setLocationMode: (v) => set((st) => ({ locationMode: v, addMode: v ? false : st.addMode, homeAddMode: v ? false : st.homeAddMode })),
  setHomeAddMode: (v) => set((st) => ({ homeAddMode: v, addMode: v ? false : st.addMode, locationMode: v ? false : st.locationMode })),
  setCurrentLocation: (loc) => set({ currentLocation: loc, locationMode: false }),
  addHome: (h) => {
    const id = h.id ?? crypto.randomUUID();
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
    next.has(c) ? next.delete(c) : next.add(c);
    return { filters: { ...st.filters, categories: next } };
  }),
  toggleTransport: (t) => set((st) => {
    const next = new Set(st.filters.transports);
    next.has(t) ? next.delete(t) : next.add(t);
    return { filters: { ...st.filters, transports: next } };
  }),
  setDistrictFilter: (d) => set((st) => ({ filters: { ...st.filters, district: d } })),
  setDistricts: (list) => set({ districts: list }),  setDistrictFeatures: (feats) => set((st) => {
    // If stations already loaded, tag them with their district now
    if (st.railwayStations.length && feats.length) {
      const tagged = st.railwayStations.map((s) =>
        s.district ? s : { ...s, district: findDistrictName(s.lng, s.lat, feats) }
      );
      return { districtFeatures: feats, railwayStations: tagged };
    }
    return { districtFeatures: feats };
  }),
  setSearchPin: (p) => set({ searchPin: p }),
  flyTo: (lng, lat, zoom) => set({ flyTarget: { lng, lat, zoom, nonce: Date.now() } }),
  loadRailwayStations: async () => {
    const st = get();
    if (st.railwayStatus === "loading" || st.railwayStatus === "ready") return;
    set({ railwayStatus: "loading" });
    try {
      const stations = await fetchSouthIndiaStations();
      // Tag each station with its TN district if we have polygons (for counts)
      const feats = get().districtFeatures;
      const tagged = feats.length
        ? stations.map((s) => ({ ...s, district: findDistrictName(s.lng, s.lat, feats) }))
        : stations;
      set({ railwayStations: tagged, railwayStatus: "ready" });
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
    try {
      const data = JSON.parse(json);
      if (!data || typeof data !== "object") return { ok: false, error: "Invalid JSON" };
      const importedSpots: Spot[] = Array.isArray(data.spots) ? data.spots : [];
      const importedHomes: Home[] = Array.isArray(data.homes) ? data.homes : [];
      // Basic shape guard — require id+name+lng+lat for spots
      const validSpots = importedSpots.filter(
        (s) => s && typeof s.id === "string" && typeof s.name === "string" && Number.isFinite(s.lng) && Number.isFinite(s.lat)
      ).map((s) => ({ ...baseDefaults, ...s }));
      const validHomes = importedHomes.filter(
        (h) => h && typeof h.id === "string" && typeof h.name === "string" && Number.isFinite(h.lng) && Number.isFinite(h.lat)
      );
      set((st) => {
        if (mode === "replace") {
          return {
            spots: validSpots,
            homes: validHomes,
            activeHomeId: typeof data.activeHomeId === "string" ? data.activeHomeId : (validHomes[0]?.id ?? null),
            currentLocation: data.currentLocation ?? null,
          };
        }
        // merge — keep existing, append new ids only
        const spotIds = new Set(st.spots.map((s) => s.id));
        const homeIds = new Set(st.homes.map((h) => h.id));
        return {
          spots: [...st.spots, ...validSpots.filter((s) => !spotIds.has(s.id))],
          homes: [...st.homes, ...validHomes.filter((h) => !homeIds.has(h.id))],
          activeHomeId: st.activeHomeId ?? (typeof data.activeHomeId === "string" ? data.activeHomeId : (validHomes[0]?.id ?? null)),
          currentLocation: st.currentLocation ?? data.currentLocation ?? null,
        };
      });
      return { ok: true, spots: validSpots.length, homes: validHomes.length };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Parse error" };
    }
  },
  showToast: (msg, action) => set({ toast: { id: Date.now(), msg, action } }),
  dismissToast: () => set({ toast: null }),
}));

