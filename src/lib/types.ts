import { z } from "zod";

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

export const Spot = z.object({
  id: z.string(),
  name: z.string().min(1),
  lng: z.number().min(76).max(81),   // TN bounds
  lat: z.number().min(8).max(14),
  category: Category,
  transport: Transport,
  status: SpotStatus.default("pending"),
  scheduledFor: z.string().datetime().nullable().optional(), // ISO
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
  completedAt: z.string().datetime().nullable().optional(),
});
export type Spot = z.infer<typeof Spot>;

export const TN_BOUNDS: [number, number, number, number] = [76.2, 8.05, 80.35, 13.6];
export const TN_CENTER: [number, number] = [78.2, 11.0];


/** Defaults for a freshly created spot — shared by the map-click drop and the search "Add" path. */
export const DEFAULT_SPOT_CATEGORY: Category = "temple";
export const DEFAULT_SPOT_TRANSPORT: Transport = "car";
