import { z } from "zod";

/** What a place is called until the user names it, and when its name is cleared. */
export const NEW_SPOT_NAME = "New place";
export const UNTITLED_SPOT_NAME = "Untitled place";

export const Category = z.enum(["temple", "food", "hills", "shopping"]);
export type Category = z.infer<typeof Category>;

export const Transport = z.enum(["bus", "bike", "car", "walk", "train"]);
export type Transport = z.infer<typeof Transport>;

export const SpotStatus = z.enum(["pending", "completed"]);
export type SpotStatus = z.infer<typeof SpotStatus>;

export const Companion = z.enum(["alone", "friends", "family", "colleagues"]);
export type Companion = z.infer<typeof Companion>;

export const TodoItem = z.object({
  id: z.string(),
  text: z.string(),
  done: z.boolean().default(false),
});
export type TodoItem = z.infer<typeof TodoItem>;

/**
 * The area the camera is confined to — MapShell passes this as the map's
 * `maxBounds` — and therefore the area a spot or home can be dropped in.
 * Records are validated against the same box rather than the tighter TN_BOUNDS
 * below, so anything you can place on the map can also be saved and re-imported.
 *
 * It is deliberately much wider than the state: MapLibre zooms in whenever the
 * viewport is wider than maxBounds, which on a 16:9 desktop would override
 * fitBounds() and push the north of the state under the HUD.
 */
export const MAP_MAX_BOUNDS: [number, number, number, number] = [68, 2, 90, 20];
const Longitude = z.number().min(MAP_MAX_BOUNDS[0]).max(MAP_MAX_BOUNDS[2]);
const Latitude = z.number().min(MAP_MAX_BOUNDS[1]).max(MAP_MAX_BOUNDS[3]);

/** Canonical shape of a spot — what valid data looks like. */
export const Spot = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  lng: Longitude,
  lat: Latitude,
  category: Category,
  transport: Transport,
  status: SpotStatus.default("pending"),
  scheduledFor: z.iso.datetime().nullable().optional(), // ISO, UTC
  district: z.string().optional(),
  companion: Companion.optional(),   // who you went / will go with
  notes: z.string().optional(),
  photo: z.string().optional(), // primary cover photo (data URL or remote URL)

  // Planning
  budget: z.number().nonnegative().optional(),         // travel expense estimate (₹)
  packingList: z.array(TodoItem).default([]),
  todoList: z.array(TodoItem).default([]),

  // Post-trip
  rating: z.number().min(0).max(5).optional(),
  review: z.string().optional(),
  gallery: z.array(z.string()).default([]),            // additional trip photos
  completedAt: z.iso.datetime().nullable().optional(),
});
export type Spot = z.infer<typeof Spot>;

/** A saved home base; distances are measured from the active one. */
export const Home = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  lng: Longitude,
  lat: Latitude,
});
export type Home = z.infer<typeof Home>;

/** "You are here". It may come from GPS, so it is not bounded to the map area. */
export const CurrentLocation = z.object({
  lng: z.number(),
  lat: z.number(),
  label: z.string().optional(),
});
export type CurrentLocation = z.infer<typeof CurrentLocation>;

// ── Forgiving readers for stored / imported records ──────────────────────────
// A record is rejected only when a field it cannot exist without is bad: id,
// coordinates, category or transport (an unknown category would have no map
// icon). Everything else falls back to a sane value instead of throwing the
// whole record away — a spot whose name was cleared mid-edit must still come
// back after a reload.

const todoList = z.array(z.unknown()).catch([]).transform((items) =>
  items.flatMap((item) => {
    const r = TodoItem.safeParse(item);
    return r.success ? [r.data] : [];
  }),
);
const photoList = z.array(z.unknown()).catch([]).transform((items) =>
  items.filter((u): u is string => typeof u === "string" && u.length > 0),
);
const optionalText = z.string().optional().catch(undefined);

export const SpotLenient = Spot.extend({
  name: z.string().catch("").transform((s) => s.trim() || UNTITLED_SPOT_NAME),
  status: SpotStatus.catch("pending"),
  scheduledFor: z.iso.datetime().nullable().catch(null),
  district: optionalText,
  companion: Companion.optional().catch(undefined),
  notes: optionalText,
  photo: optionalText,
  budget: z.number().nonnegative().optional().catch(undefined),
  packingList: todoList,
  todoList: todoList,
  rating: z.number().min(0).max(5).optional().catch(undefined),
  review: optionalText,
  gallery: photoList,
  completedAt: z.iso.datetime().nullable().catch(null),
});

export const HomeLenient = Home.extend({
  name: z.string().catch("").transform((s) => s.trim() || "Home"),
});

/**
 * Envelope written by Data → Export. Records are deliberately `unknown` here:
 * the store validates them one by one, so a single bad spot does not reject
 * the whole file.
 */
export const TripExport = z.object({
  version: z.number().optional(),
  exportedAt: z.string().optional(),
  spots: z.array(z.unknown()).optional(),
  homes: z.array(z.unknown()).optional(),
  activeHomeId: z.string().nullable().optional(),
  currentLocation: z.unknown().optional(),
});
export type TripExport = z.infer<typeof TripExport>;

export const TN_BOUNDS: [number, number, number, number] = [76.2, 8.05, 80.35, 13.6];
export const TN_CENTER: [number, number] = [78.2, 11.0];

/** Defaults for a freshly created spot — shared by the map-click drop and the search "Add" path. */
export const DEFAULT_SPOT_CATEGORY: Category = "temple";
export const DEFAULT_SPOT_TRANSPORT: Transport = "car";
