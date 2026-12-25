"use client";

import { Crosshair, LoaderCircle, LocateFixed, MapPin, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTripStore } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";
import { searchPlaces, type GeoResult } from "@/lib/geocode";
import { MAP_MAX_BOUNDS } from "@/lib/types";
import { cx } from "@/lib/cx";

/**
 * Where the user is now: by place search, coordinates, a click on the map, or
 * the device's GPS. Distances to each place are measured from here.
 * Lives in the panel's footer; its popover hangs off the footer, opening upward.
 */
export function LocationControl() {
  const locationMode = useTripStore((s) => s.locationMode);
  const setLocationMode = useTripStore((s) => s.setLocationMode);
  const currentLocation = useTripStore((s) => s.currentLocation);
  const setCurrentLocation = useTripStore((s) => s.setCurrentLocation);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"search" | "coords">("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  const [gpsState, setGpsState] = useState<"idle" | "locating" | "error">("idle");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const latId = useId();
  const lngId = useId();

  useOutsideClick(rootRef, () => setOpen(false), open);

  // Debounced place search. You may be starting from outside Tamil Nadu, so this
  // covers everything the map can show rather than the state alone.
  useEffect(() => {
    if (!open || tab !== "search") return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]); setLoading(false); setSearchFailed(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const found = await searchPlaces(q, MAP_MAX_BOUNDS, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setResults(found.slice(0, 8));
        setSearchFailed(false);
      } catch {
        if (ctrl.signal.aborted) return;
        setResults([]);
        setSearchFailed(true);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, tab, open]);

  const pickResult = (r: GeoResult) => {
    const area = r.context.split(",")[0]?.trim();
    setCurrentLocation({ lat: r.lat, lng: r.lng, label: area ? `${r.name}, ${area}` : r.name });
    setOpen(false);
    setQuery("");
    setResults([]);
  };

  const lat = Number(latInput);
  const lng = Number(lngInput);
  const coordsError =
    !latInput || !lngInput ? null
      : !Number.isFinite(lat) || lat < -90 || lat > 90 ? "Latitude must be between -90 and 90."
      : !Number.isFinite(lng) || lng < -180 || lng > 180 ? "Longitude must be between -180 and 180."
      : null;

  const submitCoords = () => {
    if (!latInput || !lngInput || coordsError) return;
    setCurrentLocation({ lat, lng });
    setOpen(false);
    setLatInput(""); setLngInput("");
  };

  const useBrowserLocation = () => {
    setGpsError(null);

    if (typeof window === "undefined" || !navigator.geolocation) {
      setGpsState("error");
      setGpsError("This browser can't share its location.");
      return;
    }
    if (!window.isSecureContext) {
      setGpsState("error");
      setGpsError("GPS needs a secure page. Open the site over https:// or on localhost.");
      return;
    }

    setGpsState("locating");

    const onSuccess: PositionCallback = (pos) => {
      setCurrentLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: `GPS fix (±${Math.round(pos.coords.accuracy)} m)`,
      });
      setGpsState("idle");
      setGpsError(null);
      setOpen(false);
    };

    const messageFor = (err: GeolocationPositionError) => {
      switch (err.code) {
        case err.PERMISSION_DENIED:
          return "Location access was refused. Allow it for this site in your browser settings, then try again.";
        case err.POSITION_UNAVAILABLE:
          return "No GPS fix right now. Try from an open area, or use the search or coordinates instead.";
        case err.TIMEOUT:
          return "The GPS took too long to answer. Try again.";
        default:
          return err.message || "Couldn't get your GPS position.";
      }
    };

    // High accuracy first; if that times out, settle for the faster coarse fix.
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.TIMEOUT) {
          navigator.geolocation.getCurrentPosition(
            onSuccess,
            (err2) => {
              setGpsState("error");
              setGpsError(messageFor(err2));
            },
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 60_000 },
          );
          return;
        }
        setGpsState("error");
        setGpsError(messageFor(err));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const where = currentLocation
    ? currentLocation.label ?? `${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}`
    : null;

  return (
    <div ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={where ? `You are at ${where}` : "Set where you are now"}
        className={cx("btn btn-ghost w-full", locationMode && "bg-sea-tint text-sea")}>
        <LocateFixed className={cx("size-4 shrink-0", currentLocation && !locationMode && "text-sea")} />
        <span className="truncate">{locationMode ? "Click the map" : "Location"}</span>
      </button>

      {open && (
        <div className="panel pop-up absolute inset-x-2 bottom-full z-30 mb-1.5 flex max-h-[min(72dvh,560px)] flex-col p-3">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[13px] font-semibold text-ink">Where you are</h3>
              <p className="mt-0.5 text-xs leading-snug text-ink-3">
                {where ?? "Set it to see how far each place is from you."}
              </p>
            </div>
            {currentLocation && (
              <button
                type="button"
                onClick={() => setCurrentLocation(null)}
                aria-label="Clear current location"
                className="btn btn-outline btn-sm shrink-0">
                Clear
              </button>
            )}
          </div>

          <div className="mb-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => { setLocationMode(!locationMode); setOpen(false); }}
              className="btn btn-outline btn-sm">
              <MapPin className="size-3.5" />
              {locationMode ? "Cancel" : "Pick on map"}
            </button>
            <button
              type="button"
              onClick={useBrowserLocation}
              disabled={gpsState === "locating"}
              title="Ask this device for its position"
              className="btn btn-outline btn-sm">
              {gpsState === "locating" ? <LoaderCircle className="size-3.5 animate-spin" /> : <Crosshair className="size-3.5" />}
              {gpsState === "locating" ? "Locating…" : "Use GPS"}
            </button>
          </div>

          {gpsError && (
            <p role="alert" className="mb-2.5 rounded-lg bg-danger-tint px-2.5 py-2 text-xs leading-snug text-danger">
              {gpsError}
            </p>
          )}

          <div className="seg mb-2.5 shrink-0">
            <button type="button" aria-pressed={tab === "search"} onClick={() => setTab("search")}>Search</button>
            <button type="button" aria-pressed={tab === "coords"} onClick={() => setTab("coords")}>Coordinates</button>
          </div>

          {tab === "search" && (
            <>
              <div className="field shrink-0 gap-2 px-2.5">
                <Search className="size-3.5 shrink-0 text-ink-3" />
                <input
                  autoFocus
                  placeholder="Your town or area"
                  aria-label="Search for your location"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent"
                />
                {loading && <LoaderCircle className="size-3.5 shrink-0 animate-spin text-ink-3" aria-label="Searching" />}
              </div>

              <ul className="scroll-area mt-1.5 min-h-0 overflow-y-auto">
                {searchFailed && <li className="px-2 py-2 text-xs text-danger">Couldn&apos;t reach the search service.</li>}
                {!searchFailed && !loading && query.trim().length >= 2 && results.length === 0 && (
                  <li className="px-2 py-2 text-xs text-ink-3">Nothing by that name.</li>
                )}
                {results.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => pickResult(r)} className="menu-item items-start py-1.5">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-ink-3" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium leading-tight">{r.name}</span>
                        <span className="mt-0.5 block truncate text-xs text-ink-3">
                          {[r.kind, r.context, r.state].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {tab === "coords" && (
            <form className="grid grid-cols-2 gap-x-2 gap-y-1.5" onSubmit={(e) => { e.preventDefault(); submitCoords(); }}>
              <label htmlFor={latId} className="label">Latitude</label>
              <label htmlFor={lngId} className="label">Longitude</label>
              <input
                id={latId}
                autoFocus
                type="number" step="any" min={-90} max={90}
                placeholder="11.1271"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                className="field"
              />
              <input
                id={lngId}
                type="number" step="any" min={-180} max={180}
                placeholder="78.6569"
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                className="field"
              />
              {coordsError && <p role="alert" className="col-span-2 text-xs text-danger">{coordsError}</p>}
              <button
                type="submit"
                disabled={!latInput || !lngInput || !!coordsError}
                className="btn btn-solid col-span-2 mt-1.5">
                Set location
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
