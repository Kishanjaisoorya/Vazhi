import {
  Bus, Car, Footprints, Landmark, Mountain, ShoppingBag, TrainFront, Utensils, createLucideIcon, type LucideIcon,
} from "lucide-react";
import type { Category, Companion, Transport } from "./types";

/** Lucide's motorbike glyph (ISC licence). The lucide-react release this app pins predates it. */
const Motorbike = createLucideIcon("Motorbike", [
  ["path", { d: "m18 14-1-3", key: "fork" }],
  ["path", { d: "m3 9 6 2a2 2 0 0 1 2-2h2a2 2 0 0 1 1.99 1.81", key: "seat" }],
  ["path", { d: "M8 17h3a1 1 0 0 0 1-1 6 6 0 0 1 6-6 1 1 0 0 0 1-1v-.75A5 5 0 0 0 17 5", key: "frame" }],
  ["circle", { cx: "19", cy: "17", r: "3", key: "front" }],
  ["circle", { cx: "5", cy: "17", r: "3", key: "rear" }],
]);

/**
 * How each category looks and reads everywhere: the map pin, the legend, the
 * places list and the editor all take their colour, glyph and wording from here.
 */
export const CATEGORIES: Record<Category, { label: string; plural: string; color: string; icon: LucideIcon }> = {
  temple: { label: "Temple", plural: "Temples", color: "#b4421f", icon: Landmark },
  food: { label: "Food", plural: "Food", color: "#b17a0b", icon: Utensils },
  hills: { label: "Hills", plural: "Hills", color: "#2f7a57", icon: Mountain },
  shopping: { label: "Shopping", plural: "Shopping", color: "#3d5a9e", icon: ShoppingBag },
};

/** `phrase` completes a sentence about one place: "By car", "On foot". */
export const TRANSPORTS: Record<Transport, { label: string; phrase: string; icon: LucideIcon }> = {
  bus: { label: "Bus", phrase: "By bus", icon: Bus },
  bike: { label: "Bike", phrase: "By bike", icon: Motorbike },
  car: { label: "Car", phrase: "By car", icon: Car },
  walk: { label: "Walk", phrase: "On foot", icon: Footprints },
  train: { label: "Train", phrase: "By train", icon: TrainFront },
};

export const COMPANIONS: Record<Companion, { label: string; phrase: string }> = {
  alone: { label: "On my own", phrase: "on my own" },
  friends: { label: "Friends", phrase: "with friends" },
  family: { label: "Family", phrase: "with family" },
  colleagues: { label: "Colleagues", phrase: "with colleagues" },
};
