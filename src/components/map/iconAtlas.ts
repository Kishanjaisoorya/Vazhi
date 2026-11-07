/**
 * Generates an off-screen canvas atlas containing 8 marker variants:
 *   {category} x {status}  →  4 categories × 2 statuses
 *
 * Visuals (no emoji):
 *   - Pin fill color  = category
 *   - Outer ring color = status (amber = pending, green = completed)
 *   - White inner disc with status-colored core for clarity
 *
 * The atlas is handed to deck.gl's IconLayer as a PNG data URL — its
 * `iconAtlas` prop is typed `string | Texture` — built once and cached.
 */

const CELL = 96;
const COLS = 2; // status columns: pending, completed
const ROWS = 4; // category rows: temple, food, hills, shopping

const CATEGORIES = ["temple", "food", "hills", "shopping"] as const;
const STATUSES = ["pending", "completed"] as const;

const CATEGORY_COLOR: Record<string, string> = {
  temple: "#ea580c",    // orange
  food: "#dc2626",      // red
  hills: "#059669",     // green
  shopping: "#7c3aed",  // purple
};
const STATUS_RING: Record<string, string> = {
  pending: "#f59e0b",   // amber
  completed: "#16a34a", // green
};

let cached: string | null = null;

export function buildIconAtlas(): string {
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = CELL * COLS;
  canvas.height = CELL * ROWS;
  const ctx = canvas.getContext("2d")!;

  CATEGORIES.forEach((cat, row) => {
    STATUSES.forEach((st, col) => {
      const x = col * CELL;
      const y = row * CELL;
      drawPin(ctx, x, y, CATEGORY_COLOR[cat], STATUS_RING[st], st === "completed");
    });
  });

  cached = canvas.toDataURL("image/png");
  return cached;
}

function pinPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, tipY: number) {
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.quadraticCurveTo(cx - r, cy + r - 4, cx - r, cy);
  ctx.arc(cx, cy, r, Math.PI, 0, false);
  ctx.quadraticCurveTo(cx + r, cy + r - 4, cx, tipY);
  ctx.closePath();
}

function drawPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fill: string,
  ring: string,
  completed: boolean
) {
  const cx = x + CELL / 2;
  const cy = y + CELL / 2 - 6;
  const r = 24;
  const tipY = y + CELL - 6;

  // 1. Drop shadow on the outer pin
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  // Outer pin (status ring color, slightly larger)
  pinPath(ctx, cx, cy, r + 4, tipY);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.restore();

  // 2. Inner pin (category fill)
  pinPath(ctx, cx, cy, r, tipY - 4);
  ctx.fillStyle = fill;
  ctx.fill();

  // 3. White inner disc
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // 4. Core: filled circle (completed) OR thick stroked ring (pending)
  if (completed) {
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, r - 12, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = fill;
    ctx.stroke();
  }
}

export const ICON_MAPPING: Record<string, { x: number; y: number; width: number; height: number; mask?: boolean }> = (() => {
  const map: Record<string, { x: number; y: number; width: number; height: number }> = {};
  CATEGORIES.forEach((cat, row) => {
    STATUSES.forEach((st, col) => {
      map[`${cat}-${st}`] = { x: col * CELL, y: row * CELL, width: CELL, height: CELL };
    });
  });
  return map;
})();

