/**
 * Unique id for a new record (spot, home, list item).
 *
 * `crypto.randomUUID` only exists in secure contexts (https or localhost), so
 * opening the dev server from a phone over plain http://192.168.x.x would
 * otherwise throw the moment something is added. Fall back to
 * `getRandomValues` (available everywhere) and, as a last resort, to time +
 * Math.random.
 */
export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  if (c && typeof c.getRandomValues === "function") {
    const b = c.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; // version 4
    b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
