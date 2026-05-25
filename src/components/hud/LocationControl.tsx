"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Navigation, Search, MapPin, X, Crosshair, Hash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTripStore } from "@/lib/store";

type NominatimHit = {
  display_name: string;
  lat: string;
  lon: string;
  place_id: number;
};

export function LocationControl() {
  const locationMode = useTripStore((s) => s.locationMode);
  const setLocationMode = useTripStore((s) => s.setLocationMode);
  const currentLocation = useTripStore((s) => s.currentLocation);
  const setCurrentLocation = useTripStore((s) => s.setCurrentLocation);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"search" | "coords">("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  const [gpsState, setGpsState] = useState<"idle" | "locating" | "error">("idle");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close popover on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Debounced Nominatim search (biased to Tamil Nadu)
  useEffect(() => {
    if (tab !== "search") return;
    const q = query.trim();
    if (q.length < 2) { setResults([]); return; }

    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const url = new URL("https://nominatim.openstreetmap.org/search");
        url.searchParams.set("q", q);
        url.searchParams.set("format", "json");
        url.searchParams.set("limit", "6");
        url.searchParams.set("countrycodes", "in");
        url.searchParams.set("viewbox", "74,16,83,6");
        url.searchParams.set("bounded", "1");
        const res = await fetch(url.toString(), {
          headers: { "Accept-Language": "en" },
          signal: ctrl.signal,
        });
        const data: NominatimHit[] = await res.json();
        setResults(data);
      } catch (err) {
        if ((err as Error).name !== "AbortError") console.warn("[geosearch] failed", err);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, tab]);

  const pickHit = (h: NominatimHit) => {
    setCurrentLocation({
      lat: parseFloat(h.lat),
      lng: parseFloat(h.lon),
      label: h.display_name.split(",").slice(0, 2).join(",").trim(),
    });
    setOpen(false);
    setQuery("");
    setResults([]);
  };

  const submitCoords = () => {
    const lat = parseFloat(latInput);
    const lng = parseFloat(lngInput);
    if (isNaN(lat) || isNaN(lng)) return;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
    setCurrentLocation({ lat, lng });
    setOpen(false);
    setLatInput(""); setLngInput("");
  };

  const useBrowserLocation = () => {
    setGpsError(null);

    if (typeof window === "undefined" || !navigator.geolocation) {
      setGpsState("error");
      setGpsError("Geolocation is not supported by this browser.");
      return;
    }
    if (!window.isSecureContext) {
      setGpsState("error");
      setGpsError("GPS needs HTTPS or localhost. Open the site over https:// or http://localhost.");
      return;
    }

    setGpsState("locating");

    const onSuccess: PositionCallback = (pos) => {
      setCurrentLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: `My GPS (\u00b1${Math.round(pos.coords.accuracy)} m)`,
      });
      setGpsState("idle");
      setGpsError(null);
      setOpen(false);
    };

    const messageFor = (err: GeolocationPositionError) => {
      switch (err.code) {
        case err.PERMISSION_DENIED:
          return "Location permission denied. Allow location for this site in your browser settings, then try again.";
        case err.POSITION_UNAVAILABLE:
          return "GPS position unavailable right now. Try moving to an open area or use search/lat-lng instead.";
        case err.TIMEOUT:
          return "GPS request timed out. Try again.";
        default:
          return err.message || "Could not get GPS location.";
      }
    };

    // First try high-accuracy. On timeout, fall back to low-accuracy (faster).
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.TIMEOUT) {
          navigator.geolocation.getCurrentPosition(
            onSuccess,
            (err2) => {
              console.warn("[geolocation] fallback failed:", err2);
              setGpsState("error");
              setGpsError(messageFor(err2));
            },
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 60_000 }
          );
          return;
        }
        console.warn("[geolocation] failed:", err);
        setGpsState("error");
        setGpsError(messageFor(err));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  return (
    <div className="flex items-center gap-2" ref={popoverRef}>
      <div className="relative">
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={() => setOpen((o) => !o)}
          className={`glass flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium min-w-[220px] ${
            locationMode ? "ring-2 ring-blue-500 text-blue-700" : "text-gray-800"
          }`}
          title="Set your current location">
          <Navigation className={`size-4 ${locationMode ? "text-blue-600 animate-pulse" : "text-blue-500"}`} />
          {currentLocation ? (
            <span className="flex-1 text-left truncate">
              {currentLocation.label ?? `You: ${currentLocation.lat.toFixed(3)}, ${currentLocation.lng.toFixed(3)}`}
            </span>
          ) : (
            <span className="flex-1 text-left">{locationMode ? "Click map to set location" : "Set my location"}</span>
          )}
        </motion.button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="glass absolute mt-2 left-0 w-[320px] max-h-[70vh] overflow-hidden flex flex-col p-3 z-30">
              {/* Tabs */}
              <div className="flex items-center gap-1 mb-3 bg-gray-100 rounded-lg p-1 text-xs font-medium">
                <button
                  onClick={() => setTab("search")}
                  className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-1.5 ${
                    tab === "search" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                  }`}>
                  <Search className="size-3.5" /> Search
                </button>
                <button
                  onClick={() => setTab("coords")}
                  className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-1.5 ${
                    tab === "coords" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                  }`}>
                  <Hash className="size-3.5" /> Lat / Lng
                </button>
              </div>

              {/* Action row: click-on-map + browser location */}
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => { setLocationMode(!locationMode); setOpen(false); }}
                  className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border ${
                    locationMode
                      ? "bg-blue-500 text-white border-blue-500"
                      : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                  }`}>
                  <MapPin className="size-3.5" />
                  {locationMode ? "Cancel pick" : "Pick on map"}
                </button>
                <button
                  onClick={useBrowserLocation}
                  disabled={gpsState === "locating"}
                  className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border ${
                    gpsState === "locating"
                      ? "bg-blue-50 text-blue-600 border-blue-200 cursor-wait"
                      : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                  }`}
                  title="Use device GPS / browser location">
                  <Crosshair className={`size-3.5 ${gpsState === "locating" ? "animate-spin" : ""}`} />
                  {gpsState === "locating" ? "Locating\u2026" : "My GPS"}
                </button>
              </div>

              {gpsError && (
                <div className="mb-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] leading-snug text-red-700">
                  {gpsError}
                </div>
              )}

              {tab === "search" && (
                <>
                  <div className="flex items-center gap-2 bg-gray-100 rounded-lg px-2.5 py-1.5">
                    <Search className="size-3.5 text-gray-500" />
                    <input
                      autoFocus
                      placeholder="Search a place in Tamil Nadu…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
                    />
                    {loading && <span className="text-[10px] text-gray-400">…</span>}
                  </div>

                  <ul className="overflow-y-auto mt-2 max-h-[40vh]">
                    {!loading && query.trim().length >= 2 && results.length === 0 && (
                      <li className="px-3 py-2 text-xs text-gray-400 italic">No results.</li>
                    )}
                    {results.map((h) => (
                      <li key={h.place_id}>
                        <button
                          onClick={() => pickHit(h)}
                          className="w-full text-left px-3 py-2 rounded-md hover:bg-gray-100 group">
                          <div className="flex items-start gap-2">
                            <MapPin className="size-3.5 text-amber-500 mt-0.5 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm text-gray-900 truncate group-hover:text-gray-700">
                                {h.display_name.split(",")[0]}
                              </div>
                              <div className="text-[11px] text-gray-500 truncate">
                                {h.display_name.split(",").slice(1, 4).join(",").trim()}
                              </div>
                            </div>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[10px] text-gray-400">Powered by OpenStreetMap Nominatim</p>
                </>
              )}

              {tab === "coords" && (
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold">Latitude</label>
                  <input
                    type="number" step="0.000001" min={-90} max={90}
                    placeholder="e.g. 11.1271"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    className="bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none focus:bg-gray-50 focus:ring-2 focus:ring-blue-300"
                  />
                  <label className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mt-1">Longitude</label>
                  <input
                    type="number" step="0.000001" min={-180} max={180}
                    placeholder="e.g. 78.6569"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && submitCoords()}
                    className="bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none focus:bg-gray-50 focus:ring-2 focus:ring-blue-300"
                  />
                  <button
                    onClick={submitCoords}
                    disabled={!latInput || !lngInput}
                    className="mt-2 w-full bg-blue-600 disabled:bg-gray-300 hover:bg-blue-700 text-white text-sm font-medium py-2 rounded-lg transition">
                    Set location
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {currentLocation && (
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => setCurrentLocation(null)}
          className="glass p-2 text-gray-600 hover:text-red-600"
          title="Clear current location">
          <X className="size-4" />
        </motion.button>
      )}
    </div>
  );
}
