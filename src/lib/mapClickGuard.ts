/**
 * A press on the map that dismisses a dropdown should do only that — not also
 * select the district (or pin) under the pointer. The dismissal happens on
 * pointerdown; this lets the map ignore the click that the same press produces.
 */
let swallow = false;

/** Call on the pointerdown that dismissed something. Covers that press only. */
export function swallowNextMapClick(): void {
  swallow = true;
  // The click, if any, fires right after pointerup; a drag produces none.
  const release = () => window.setTimeout(() => { swallow = false; }, 80);
  document.addEventListener("pointerup", release, { once: true, capture: true });
  document.addEventListener("pointercancel", release, { once: true, capture: true });
}

/** True while the current press belongs to a dismissal. */
export const mapClickSwallowed = (): boolean => swallow;
