import { CATEGORIES } from "@/lib/catalog";
import { Category, SpotStatus } from "@/lib/types";

/**
 * The map pins, drawn once onto an off-screen canvas: one cell per
 * {category} × {status}.
 *
 *   still to visit → a pin filled with the category colour, its glyph in white
 *   visited        → the same pin hollowed out, with a tick in the category colour
 *
 * The atlas is handed to deck.gl's IconLayer as a PNG data URL (its `iconAtlas`
 * prop is typed `string | Texture`).
 */

const CELL = 128;
const HEAD_Y = 46;  // centre of the round head
const HEAD_R = 31;
/** Atlas y of the pin's tip. Anchoring the icon there puts the tip — not the
 *  middle of the pin — on the place's coordinate. */
const TIP_Y = 114;
const OUTLINE = 7;  // white keyline around the pin, in atlas px
const GLYPH = 38;   // box the 24×24 glyph is scaled to

const CATS = Category.options;
const STATUSES = SpotStatus.options;

type Draw = (ctx: CanvasRenderingContext2D) => void;
const path = (d: string): Draw => (ctx) => ctx.stroke(new Path2D(d));
const all = (...parts: Draw[]): Draw => (ctx) => parts.forEach((p) => p(ctx));

/** Lucide's glyphs (ISC licence) as 24×24 stroke paths — the same icons the panel uses. */
const GLYPHS: Record<Category, Draw> = {
  temple: all(path("M3 22h18"), path("M6 18v-7"), path("M10 18v-7"), path("M14 18v-7"), path("M18 18v-7"), path("M12 2l8 5H4z")),
  food: all(path("M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"), path("M7 2v20"), path("M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7")),
  hills: path("m8 3 4 8 5-5 5 15H2L8 3z"),
  shopping: all(path("M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"), path("M3 6h18"), path("M16 10a4 4 0 0 1-8 0")),
};
const TICK = path("M20 6 9 17l-5-5");

let cached: string | null = null;

export function buildIconAtlas(): string {
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = CELL * STATUSES.length;
  canvas.height = CELL * CATS.length;
  const ctx = canvas.getContext("2d")!;

  CATS.forEach((cat, row) => {
    STATUSES.forEach((status, col) => {
      drawPin(ctx, col * CELL, row * CELL, CATEGORIES[cat].color, status === "completed" ? null : GLYPHS[cat]);
    });
  });

  cached = canvas.toDataURL("image/png");
  return cached;
}

/** A round head tapering to a point: the two straight sides are tangents to the head. */
function pinPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, tipY: number) {
  const spread = Math.acos(HEAD_R / (tipY - cy)); // from straight down to each tangent point
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.arc(cx, cy, HEAD_R, Math.PI / 2 + spread, Math.PI / 2 - spread + 2 * Math.PI);
  ctx.closePath();
}

/** `glyph` null draws the visited pin: hollow, with a tick. */
function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, glyph: Draw | null) {
  const cx = x + CELL / 2;
  const cy = y + HEAD_Y;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // White keyline, with the only shadow: it lifts the pin off the map.
  ctx.save();
  ctx.shadowColor = "rgba(31, 28, 24, 0.38)";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  pinPath(ctx, cx, cy, y + TIP_Y);
  ctx.lineWidth = OUTLINE;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  pinPath(ctx, cx, cy, y + TIP_Y);
  if (glyph) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    // Hollow: a band of colour just inside the keyline.
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 12; // half of it falls outside the clip
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  // The glyph, centred on the head.
  const scale = GLYPH / 24;
  ctx.save();
  ctx.translate(cx - GLYPH / 2, cy - GLYPH / 2);
  ctx.scale(scale, scale);
  ctx.lineWidth = glyph ? 2.3 : 3;
  ctx.strokeStyle = glyph ? "#ffffff" : color;
  (glyph ?? TICK)(ctx);
  ctx.restore();
}

type IconFrame = { x: number; y: number; width: number; height: number; anchorY: number };

export const ICON_MAPPING: Record<string, IconFrame> = (() => {
  const map: Record<string, IconFrame> = {};
  CATS.forEach((cat, row) => {
    STATUSES.forEach((status, col) => {
      map[`${cat}-${status}`] = { x: col * CELL, y: row * CELL, width: CELL, height: CELL, anchorY: TIP_Y };
    });
  });
  return map;
})();
