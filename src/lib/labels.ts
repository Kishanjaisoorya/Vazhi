/**
 * Label placement for the district names.
 *
 * At state level the 38 names do not all fit: neighbours run into each other
 * and into the trip pins. This picks the subset that can be drawn cleanly —
 * larger districts first — and the rest appear as you zoom in.
 *
 * The map never rotates or tilts, so the pixel distance between two places
 * depends only on the zoom level. That makes placement a pure function of
 * zoom: no dependency on the map instance, and nothing to recompute on pan.
 */

export type MapLabel = {
  name: string;
  position: [number, number]; // [lng, lat]
  /** Higher wins when two labels collide (district area is used). */
  priority: number;
  /** The name's measured width in em. Estimated from its length until the font has loaded. */
  widthEm?: number;
};

/** A screen-space keep-out rectangle around a marker, in px relative to its coordinate. */
export type Obstacle = {
  position: [number, number];
  /** [left, top, right, bottom] offsets; negative is left/up. */
  box: [number, number, number, number];
};

type Box = [number, number, number, number]; // minX, minY, maxX, maxY

/** MapLibre's world is 512 px wide at zoom 0. */
const TILE_SIZE = 512;

/** A label may slide this far (px) off its anchor to get out from under a marker. */
const MAX_NUDGE = 34;

/** Web-Mercator position in world pixels at `zoom`. */
function project([lng, lat]: [number, number], zoom: number): [number, number] {
  const scale = TILE_SIZE * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [((lng + 180) / 360) * scale, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale];
}

const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Font size (px) for district labels: a touch smaller when the whole state is on screen. */
export function labelFontSize(zoom: number): number {
  if (zoom < 6.75) return 11;
  if (zoom < 8) return 12;
  return 13;
}

/**
 * The labels to draw at `zoom`, as name → vertical offset in px (0 for a label
 * sitting on its anchor). Greedy by priority: a label is skipped when its box
 * would touch one already placed. A label that only collides with a marker —
 * typically a trip pin dropped in the middle of its district — slides just
 * below or above that marker instead of disappearing.
 */
export function placeLabels(labels: readonly MapLabel[], zoom: number, obstacles: readonly Obstacle[] = []): Map<string, number> {
  const size = labelFontSize(zoom);
  // Without a measured width, go by length: a semibold UI font averages ~0.54 em
  // per character for place names. The padding keeps a small gap between labels.
  const AVERAGE_CHAR_EM = 0.54;
  const halfH = size * 0.6 + 3;

  const markers: Box[] = obstacles.map((o) => {
    const [x, y] = project(o.position, zoom);
    return [x + o.box[0], y + o.box[1], x + o.box[2], y + o.box[3]];
  });
  const placed: Box[] = [];
  const free = (box: Box) => !markers.some((m) => overlaps(m, box)) && !placed.some((p) => overlaps(p, box));

  const shown = new Map<string, number>();
  for (const label of [...labels].sort((a, b) => b.priority - a.priority)) {
    const [x, y] = project(label.position, zoom);
    const halfW = ((label.widthEm ?? label.name.length * AVERAGE_CHAR_EM) * size) / 2 + 4;
    const boxAt = (dy: number): Box => [x - halfW, y + dy - halfH, x + halfW, y + dy + halfH];

    let offset: number | undefined;
    if (free(boxAt(0))) {
      offset = 0;
    } else if (!placed.some((p) => overlaps(p, boxAt(0)))) {
      // Only a marker is in the way: try just under it, then just over it.
      const marker = markers.find((m) => overlaps(m, boxAt(0)))!;
      offset = [marker[3] + halfH + 2 - y, marker[1] - halfH - 2 - y].find(
        (dy) => Math.abs(dy) <= MAX_NUDGE && free(boxAt(dy)),
      );
    }
    if (offset === undefined) continue;
    placed.push(boxAt(offset));
    shown.set(label.name, offset);
  }
  return shown;
}
