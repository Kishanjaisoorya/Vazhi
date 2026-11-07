"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { Map as MlMap, type PaddingOptions } from "maplibre-gl";
import type { Layer } from "@deck.gl/core";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { IconLayer, ScatterplotLayer, GeoJsonLayer, TextLayer, type IconLayerProps } from "@deck.gl/layers";
import { BASEMAP_STYLE_URL, deferBasemapLabels } from "@/lib/mapStyle";
import { DEFAULT_SPOT_CATEGORY, DEFAULT_SPOT_TRANSPORT, TN_BOUNDS, TN_CENTER, type Spot } from "@/lib/types";
import { useTripStore } from "@/lib/store";
import { openNewSpot } from "@/lib/revealSpot";
import { buildIconAtlas, ICON_MAPPING } from "./iconAtlas";
import { extractDistrictNames, findDistrictName, findFeatureByName, featureName, labelAnchor, pointInFeature, type DistrictFeature } from "@/lib/geo";

// Served from /public for instant, offline-friendly loading. Falls back to the
// upstream GitHub copy only if the local file is missing.
const DISTRICTS_URL = "/tn_districts.geojson";
const DISTRICTS_URL_FALLBACK =
  "https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/STATES/TAMIL%20NADU/TAMIL%20NADU_DISTRICTS.geojson";

// ── Choropleth zones ──────────────────────────────────────────────
// Group the 38 districts into 5 geographic zones, each a muted, harmonious
// pastel. Keyed by a normalised name so spelling variants still resolve.
const ZONE_COLORS = {
  north: "#7FA8D9",   // blue
  west: "#7FBE8F",    // green
  central: "#E6B860",  // amber
  delta: "#B79BD4",   // lavender
  south: "#E0897C",   // terracotta
} as const;
const NEUTRAL_FILL = "#AEC0AC";

const DISTRICT_ZONES: Record<string, keyof typeof ZONE_COLORS> = {
  // North-east
  chennai: "north", tiruvallur: "north", thiruvallur: "north", chengalpattu: "north", kancheepuram: "north",
  kanchipuram: "north", ranipet: "north", vellore: "north", tirupathur: "north",
  tirupattur: "north", tiruvannamalai: "north", krishnagiri: "north",
  // West
  dharmapuri: "west", salem: "west", namakkal: "west", erode: "west", tiruppur: "west",
  tirupur: "west", coimbatore: "west", nilgiris: "west", thenilgiris: "west", karur: "west",
  // Central
  tiruchirappalli: "central", trichy: "central", perambalur: "central", ariyalur: "central",
  pudukkottai: "central", dindigul: "central", theni: "central",
  // Delta / east coast
  cuddalore: "delta", kallakurichi: "delta", villupuram: "delta", viluppuram: "delta",
  thanjavur: "delta", tiruvarur: "delta", thiruvarur: "delta", nagapattinam: "delta", mayiladuthurai: "delta",
  // South
  madurai: "south", sivaganga: "south", sivagangai: "south", ramanathapuram: "south",
  virudhunagar: "south", tirunelveli: "south", tenkasi: "south", thoothukudi: "south",
  tuticorin: "south", kanniyakumari: "south", kanyakumari: "south",
};

const normName = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
function zoneColor(name?: string): string {
  if (!name) return NEUTRAL_FILL;
  const z = DISTRICT_ZONES[normName(name)];
  return z ? ZONE_COLORS[z] : NEUTRAL_FILL;
}
// Deck.gl needs RGB arrays, not hex strings.
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function zoneRGB(name?: string): [number, number, number] {
  return hexToRgb(zoneColor(name));
}
// Diameter of the `.home-marker .home-pin` circle in globals.css (px).
const HOME_PIN_SIZE = 26;

// ── HUD-aware framing ─────────────────────────────────────────────
// The floating HUD covers the map's edges: a ~260px control stack down the
// left, the search bar + filter pills along the top and the FAB bottom-right.
// fitBounds() gets these insets (plus a little breathing room) so the whole
// state — Chennai and Thiruvallur included — lands in the uncovered area.
const HUD_INSETS = { top: 130, left: 280, right: 60, bottom: 60 } as const;

function hudPadding(map: MlMap, breathingRoom = 0): PaddingOptions {
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  const pad = {
    top: HUD_INSETS.top + breathingRoom,
    bottom: HUD_INSETS.bottom + breathingRoom,
    left: HUD_INSETS.left + breathingRoom,
    right: HUD_INSETS.right + breathingRoom,
  };
  // On small viewports the full insets would swallow the map (and MapLibre
  // refuses to fit when padding exceeds the canvas), so shrink them until at
  // least half of each dimension is left for the map itself.
  const scale = Math.min(1, w / 2 / (pad.left + pad.right), h / 2 / (pad.top + pad.bottom));
  return {
    top: pad.top * scale,
    bottom: pad.bottom * scale,
    left: pad.left * scale,
    right: pad.right * scale,
  };
}

export function MapShell() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);

  const spots = useTripStore((s) => s.spots);
  const filters = useTripStore((s) => s.filters);
  const setHovered = useTripStore((s) => s.setHovered);
  const setSelected = useTripStore((s) => s.setSelected);
  const setAddMode = useTripStore((s) => s.setAddMode);
  const addMode = useTripStore((s) => s.addMode);
  const locationMode = useTripStore((s) => s.locationMode);
  const homeAddMode = useTripStore((s) => s.homeAddMode);
  const currentLocation = useTripStore((s) => s.currentLocation);
  const homes = useTripStore((s) => s.homes);
  const activeHomeId = useTripStore((s) => s.activeHomeId);
  const railwayStations = useTripStore((s) => s.railwayStations);
  const loadRailwayStations = useTripStore((s) => s.loadRailwayStations);
  const addSpot = useTripStore((s) => s.addSpot);
  const hoveredId = useTripStore((s) => s.hovered?.id ?? null);
  const flyTarget = useTripStore((s) => s.flyTarget);
  const searchPin = useTripStore((s) => s.searchPin);
  const selectedId = useTripStore((s) => s.selectedId);

  const locationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const homeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);

  // Store the parsed district features so we can re-classify on add
  const districtFeaturesRef = useRef<DistrictFeature[] | null>(null);
  const [districtsLoaded, setDistrictsLoaded] = useState(0);

  // District polygons are rendered with Deck.gl (GPU) instead of a MapLibre
  // GeoJSON source — the MapLibre web worker silently tiles to 0 features under
  // Turbopack, leaving the map blank. Deck.gl draws the polygons directly.
  const [districtGeo, setDistrictGeo] = useState<{ features: DistrictFeature[] } | null>(null);
  const [hoveredDistrict, setHoveredDistrict] = useState<{ name: string; x: number; y: number } | null>(null);

  // One place decides the canvas cursor: a placing mode wins (crosshair), then
  // any hovered pickable — spot pin, station or district — shows a pointer.
  // (Each layer only knows its own hover state, so they report into this ref.)
  const hoverRef = useRef({ spot: false, station: false, district: false });
  const placingRef = useRef(false);
  placingRef.current = addMode || locationMode || homeAddMode;
  const applyCursor = () => {
    const canvas = mapRef.current?.getCanvas();
    if (!canvas) return;
    const h = hoverRef.current;
    canvas.style.cursor = placingRef.current ? "crosshair" : h.spot || h.station || h.district ? "pointer" : "";
  };

  const visibleSpots = useMemo(() => {
    // Resolve selected district polygon (if any) for border-based filtering
    const feats = districtFeaturesRef.current;
    const selectedFeature = filters.district && feats
      ? findFeatureByName(filters.district, feats)
      : undefined;

    return spots.filter((s) => {
      // The spot being edited is always drawn, so its drawer never points at an invisible pin.
      if (s.id === selectedId) return true;
      if (!filters.categories.has(s.category)) return false;
      if (!filters.transports.has(s.transport)) return false;
      if (!filters.showCompleted && s.status === "completed") return false;
      if (filters.district) {
        // Prefer polygon test (always accurate even if spot.district missing/stale)
        if (selectedFeature) return pointInFeature(s.lng, s.lat, selectedFeature);
        return s.district === filters.district;
      }
      return true;
    });
    // districtsLoaded forces a re-eval once features arrive
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, filters, selectedId, districtsLoaded]);

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASEMAP_STYLE_URL,
      center: TN_CENTER,
      zoom: 6.4,
      minZoom: 5.5,
      maxZoom: 19,
      // Keep the camera over South India. The box is deliberately much wider
      // than the state: MapLibre zooms in whenever the viewport is wider than
      // maxBounds, which on a 16:9 desktop (~12° of longitude at the fitted
      // zoom) would override fitBounds() and push the north under the HUD.
      maxBounds: [[68, 2], [90, 20]],
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
    });
    mapRef.current = map;

    map.on("error", (e) => {
      // Surface tile/style failures that would otherwise be silent. A warning
      // rather than console.error so a flaky tile doesn't raise the dev overlay.
      console.warn("[MapLibre]", e.error?.message || e);
    });

    // Hide the basemap's own labels at state/district zooms — see mapStyle.ts.
    map.on("style.load", () => deferBasemapLabels(map));

    // Any camera move (flyTo / fitBounds / drag) invalidates hover cards: the
    // pointer no longer sits over what it was hovering, and no new hover event
    // arrives until it moves again.
    map.on("movestart", () => {
      const st = useTripStore.getState();
      if (st.hovered) st.setHovered(null);
      setHoveredDistrict((prev) => (prev ? null : prev));
    });
    map.on("load", async () => {
      // 1. Initialise the Deck.gl overlay in NON-interleaved mode. Interleaved
      //    mode shares MapLibre's GL context and silently breaks the GeoJSON
      //    tiler worker, so district polygons render 0 features (blank map).
      //    Non-interleaved renders the spots/markers on a separate canvas ON TOP
      //    of the basemap + districts — exactly the z-order we want — and leaves
      //    the worker alone so districts tile and render normally.
      const overlay = new MapboxOverlay({ interleaved: false, layers: [] });
      map.addControl(overlay as unknown as maplibregl.IControl);
      overlayRef.current = overlay;
      pushLayers();
      map.fitBounds(TN_BOUNDS, { padding: hudPadding(map, 20), duration: 1400, essential: true });

      // 2. Fetch TN district GeoJSON (data only — does not touch the tiler).
      try {
        const res = await fetch(DISTRICTS_URL);
        const ok = res.ok ? res : await fetch(DISTRICTS_URL_FALLBACK);
        if (!ok.ok) throw new Error(`Districts fetch failed: HTTP ${ok.status}`);
        const geo = await ok.json();
        if (!geo?.features?.length) throw new Error("Districts GeoJSON has no features");
        // Tag every feature with its zone fill colour (robust to name spelling)
        for (const f of geo.features as DistrictFeature[]) {
          if (!f.properties) (f as { properties: Record<string, unknown> }).properties = {};
          (f.properties as Record<string, unknown>)._fill = zoneColor(featureName(f));
        }

        // Save features for point-in-polygon lookups + populate the district registry
        districtFeaturesRef.current = (geo.features ?? []) as DistrictFeature[];
        const allNames = extractDistrictNames(districtFeaturesRef.current);
        useTripStore.getState().setDistricts(allNames);
        useTripStore.getState().setDistrictFeatures(districtFeaturesRef.current);

        // Backfill district on existing spots that don't have one
        const { spots: currentSpots, updateSpot } = useTripStore.getState();
        currentSpots.forEach((s) => {
          if (!s.district) {
            const d = findDistrictName(s.lng, s.lat, districtFeaturesRef.current!);
            if (d) updateSpot(s.id, { district: d });
          }
        });

        // 3. Hand the polygons to Deck.gl (rendered in pushLayers). This avoids
        //    MapLibre's GeoJSON worker entirely, which is what was rendering blank.
        setDistrictGeo({ features: districtFeaturesRef.current });
        setDistrictsLoaded((n) => n + 1);
      } catch (err) {
        console.warn("[MapShell] failed to load districts geojson", err);
      }
    });

    // Map click: placing modes drop things; otherwise a click on the open map
    // is the drawer's "outside click".
    map.on("click", (e) => {
      const st = useTripStore.getState();
      const { lng, lat } = e.lngLat;

      if (st.locationMode) {
        st.setCurrentLocation({ lng, lat });
        return;
      }

      if (st.homeAddMode) {
        const n = st.homes.length + 1;
        st.addHome({ name: `Home ${n}`, lng, lat });
        return;
      }

      if (!st.addMode) {
        // Close the drawer — unless the click landed on a pin, which Deck.gl's
        // own onClick turns into a selection.
        if (st.selectedId) {
          const hit = overlayRef.current?.pickObject({ x: e.point.x, y: e.point.y, radius: 6, layerIds: ["spots"] });
          if (!hit) st.setSelected(null);
        }
        return;
      }

      const district = districtFeaturesRef.current
        ? findDistrictName(lng, lat, districtFeaturesRef.current)
        : undefined;
      const id = crypto.randomUUID();
      addSpot({
        id,
        name: "New Spot",
        lng, lat,
        category: DEFAULT_SPOT_CATEGORY,
        transport: DEFAULT_SPOT_TRANSPORT,
        status: "pending",
        district,
      });
      setAddMode(false);
      openNewSpot(id); // open its drawer right away; warn if the filters would hide it
    });

    return () => { map.remove(); mapRef.current = null; overlayRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push spot layer whenever data changes
  const pushLayers = () => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    // ── District choropleth (Deck.gl GPU polygons + GPU text labels) ──────
    const districtLayers: Layer[] = [];
    if (districtGeo) {
      const hoveredName = hoveredDistrict?.name ?? null;
      const selected = filters.district;
      // While dropping a spot / location / home, fade the district fills right
      // back so the basemap and existing pins stay clearly visible underneath.
      const placing = addMode || locationMode || homeAddMode;
      districtLayers.push(
        new GeoJsonLayer({
          id: "districts",
          data: districtGeo.features as unknown as GeoJSON.Feature[],
          pickable: true,
          stroked: true,
          filled: true,
          // Don't write depth — otherwise the filled polygons occlude the spot
          // icons in Deck.gl's shared picking buffer and steal their clicks.
          parameters: { depthTest: false },
          // Soft pastel zone fill — brighter when hovered, dimmed when another
          // district is selected via the filter.
          getFillColor: (f) => {
            const name = featureName(f as unknown as DistrictFeature);
            const [r, g, b] = zoneRGB(name);
            let a = hoveredName && name === hoveredName ? 210 : 120;
            if (selected && name !== selected) a = 30;
            // Placing a spot/location/home → almost see-through so the user can
            // read the basemap and pick a precise point.
            if (placing) a = selected && name === selected ? 45 : 22;
            return [r, g, b, a];
          },
          // Thin border that darkens + thickens on hover
          getLineColor: (f) => {
            const name = featureName(f as unknown as DistrictFeature);
            if (placing) return [107, 114, 128, 90];
            return hoveredName && name === hoveredName ? [31, 41, 55, 255] : [107, 114, 128, 200];
          },
          lineWidthUnits: "pixels",
          getLineWidth: (f) => {
            const name = featureName(f as unknown as DistrictFeature);
            return hoveredName && name === hoveredName ? 2.6 : 1;
          },
          lineWidthMinPixels: 1,
          onHover: (info) => {
            const f = info.object as DistrictFeature | undefined;
            const name = f ? featureName(f) : null;
            if (name && info.x != null && info.y != null) {
              setHoveredDistrict((prev) =>
                prev?.name === name && prev.x === info.x && prev.y === info.y
                  ? prev
                  : { name, x: info.x, y: info.y });
            } else {
              setHoveredDistrict((prev) => (prev ? null : prev));
            }
            hoverRef.current.district = !!name;
            applyCursor();
          },
          onClick: (info) => {
            // Don't hijack clicks while placing a spot / location / home.
            if (addMode || locationMode || homeAddMode) return;
            const f = info.object as DistrictFeature | undefined;
            const name = f ? featureName(f) : null;
            if (name) useTripStore.getState().setDistrictFilter(name);
          },
          updateTriggers: {
            getFillColor: [hoveredName, selected, placing],
            getLineColor: [hoveredName, placing],
            getLineWidth: [hoveredName],
          },
        }),
      );

      // Crisp district name labels (with a white halo), anchored at each
      // district's pole of inaccessibility so the text always sits inside it.
      const labelData = districtGeo.features
        .map((f) => {
          const pos = labelAnchor(f);
          const name = featureName(f);
          return pos && name ? { position: pos, name } : null;
        })
        .filter(Boolean) as { position: [number, number]; name: string }[];

      districtLayers.push(
        new TextLayer<{ position: [number, number]; name: string }>({
          id: "district-labels",
          data: labelData,
          pickable: false,
          getPosition: (d) => d.position,
          getText: (d) => d.name,
          getSize: 13,
          sizeUnits: "pixels",
          sizeMinPixels: 10,
          sizeMaxPixels: 18,
          getColor: placing ? [71, 85, 105, 90] : [15, 23, 42, 255],
          outlineWidth: 3,
          outlineColor: placing ? [255, 255, 255, 120] : [255, 255, 255, 255],
          fontSettings: { sdf: true },
          fontWeight: 700,
          getTextAnchor: "middle",
          getAlignmentBaseline: "center",
          characterSet: "auto",
        }),
      );
    }

    const layer = new IconLayer<Spot>({
      id: "spots",
      data: visibleSpots,
      pickable: true,
      // deck.gl accepts any TextureSource (a canvas included) here at runtime; its
      // prop type only names luma's Texture class, hence the cast.
      iconAtlas: buildIconAtlas() as unknown as IconLayerProps["iconAtlas"],
      iconMapping: ICON_MAPPING,
      getIcon: (d) => `${d.category}-${d.status}`,
      getPosition: (d) => [d.lng, d.lat],
      getSize: (d) => {
        const base = d.status === "completed" ? 44 : 52;
        return d.id === hoveredId ? base * 1.35 : base;
      },
      sizeScale: 1,
      sizeUnits: "pixels",
      getColor: (d) => (d.status === "completed" ? [34, 197, 94, 255] : [250, 204, 21, 255]),
      onHover: (info) => {
        if (info.object && info.x != null && info.y != null) {
          setHovered({ id: (info.object as Spot).id, x: info.x, y: info.y });
        } else {
          setHovered(null);
        }
        hoverRef.current.spot = !!info.object;
        applyCursor();
      },
      onClick: (info) => info.object && setSelected((info.object as Spot).id),
      transitions: {
        getPosition: 600,
        getSize: { duration: 220, easing: (t: number) => 1 - Math.pow(1 - t, 3) },
      },
      updateTriggers: {
        getIcon: [visibleSpots.map((s) => s.status).join("|")],
        getSize: [hoveredId],
      },
    });

    // Optional railway-station layer — only when Train filter is on AND a district is selected
    const showStations =
      filters.transports.has("train") && !!filters.district && railwayStations.length > 0;

    // Narrow to selected district's stations via pre-tagged station.district
    let stationData = railwayStations;
    if (showStations && filters.district) {
      const sel = filters.district;
      stationData = railwayStations.filter((s) => s.district === sel);
      // Fallback: if stations weren't tagged yet (district features arrived after), polygon test once
      if (stationData.length === 0 && districtFeaturesRef.current) {
        const feat = findFeatureByName(sel, districtFeaturesRef.current);
        if (feat) stationData = railwayStations.filter((s) => pointInFeature(s.lng, s.lat, feat));
      }
    }

    const stationLayer = showStations
      ? new ScatterplotLayer<typeof railwayStations[number]>({
          id: "stations",
          data: stationData,
          pickable: true,
          radiusUnits: "pixels",
          getPosition: (d) => [d.lng, d.lat],
          getRadius: 4,
          getFillColor: [16, 185, 129, 220],  // emerald
          getLineColor: [255, 255, 255, 255],
          lineWidthUnits: "pixels",
          getLineWidth: 1.2,
          stroked: true,
          radiusMinPixels: 3,
          radiusMaxPixels: 7,
          onHover: (info) => {
            hoverRef.current.station = !!info.object;
            applyCursor();
          },
        })
      : null;

    overlay.setProps({
      layers: [
        ...districtLayers,
        ...(stationLayer ? [stationLayer] : []),
        layer,
      ],
    });
  };

  // Re-push on data change. pushLayers() is recreated every render and reads
  // the latest state through its closure, so the trigger list is the data it
  // draws rather than the function itself.
  useEffect(() => {
    pushLayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleSpots, hoveredId, railwayStations, filters, districtGeo, hoveredDistrict, addMode, locationMode, homeAddMode]);

  // Update cursor when a placing mode toggles
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { applyCursor(); }, [addMode, locationMode, homeAddMode]);

  // A spot that just got filtered out must not leave its hover card frozen on screen.
  useEffect(() => {
    const h = useTripStore.getState().hovered;
    if (h && !visibleSpots.some((s) => s.id === h.id)) setHovered(null);
  }, [visibleSpots, setHovered]);

  // Load railway stations once, but off the critical path: the 4 MB file is
  // parsed during browser idle time so it never competes with the first map
  // paint. (Used for the Train filter + per-district station counts.)
  useEffect(() => {
    const ric =
      (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
        .requestIdleCallback;
    if (ric) {
      const id = ric(() => loadRailwayStations(), { timeout: 3000 });
      return () => (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(id);
    }
    const t = setTimeout(loadRailwayStations, 1200);
    return () => clearTimeout(t);
  }, [loadRailwayStations]);

  // Render / update the "You are here" marker
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;

    if (!currentLocation) {
      locationMarkerRef.current?.remove();
      locationMarkerRef.current = null;
      return;
    }

    if (!locationMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "current-location-marker";
      el.innerHTML = `
        <div class="cl-pulse"></div>
        <div class="cl-pulse cl-pulse-2"></div>
        <div class="cl-pin">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="9" r="3.2" />
            <path d="M5 20.5c0-3.5 3.1-6 7-6s7 2.5 7 6" />
          </svg>
        </div>
      `;
      locationMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([currentLocation.lng, currentLocation.lat])
        .addTo(m);
    } else {
      locationMarkerRef.current.setLngLat([currentLocation.lng, currentLocation.lat]);
    }
  }, [currentLocation]);

  // Render / update home markers (house icon, "active" gets gold ring)
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;

    const liveIds = new Set(homes.map((h) => h.id));

    // Remove markers for deleted homes
    for (const [id, marker] of homeMarkersRef.current) {
      if (!liveIds.has(id)) {
        marker.remove();
        homeMarkersRef.current.delete(id);
      }
    }

    // Add / update markers for each home
    for (const h of homes) {
      const isActive = h.id === activeHomeId;
      let marker = homeMarkersRef.current.get(h.id);
      if (!marker) {
        const el = document.createElement("div");
        el.className = "home-marker";
        el.title = h.name;
        el.innerHTML = `
          <div class="home-pin">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>
            </svg>
          </div>
          <div class="home-label"></div>
        `;
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          useTripStore.getState().setActiveHome(h.id);
        });
        // The element is a column (pin circle, then the name label), so anchor
        // its top edge and lift it by half the pin: the circle's centre — not
        // the label's bottom edge — then sits on the coordinate.
        marker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, -HOME_PIN_SIZE / 2] })
          .setLngLat([h.lng, h.lat])
          .addTo(m);
        homeMarkersRef.current.set(h.id, marker);
      } else {
        marker.setLngLat([h.lng, h.lat]);
      }

      const el = marker.getElement();
      el.classList.toggle("active", isActive);
      const label = el.querySelector(".home-label");
      if (label) label.textContent = h.name;
    }
  }, [homes, activeHomeId]);

  // Fly the map wherever a search result asks us to.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !flyTarget) return;
    m.flyTo({ center: [flyTarget.lng, flyTarget.lat], zoom: flyTarget.zoom ?? 13, duration: 1200, essential: true });
  }, [flyTarget]);

  // Show / move / remove the search-result marker. (All MapLibre markers and
  // popups are lifted above the deck.gl overlay by a rule in globals.css.)
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (!searchPin) {
      searchMarkerRef.current?.remove();
      searchMarkerRef.current = null;
      return;
    }
    if (!searchMarkerRef.current) {
      searchMarkerRef.current = new maplibregl.Marker({ color: "#f59e0b" })
        .setLngLat([searchPin.lng, searchPin.lat])
        .setPopup(new maplibregl.Popup({ offset: 26, closeButton: false, closeOnClick: false }).setText(searchPin.label))
        .addTo(m);
      searchMarkerRef.current.togglePopup();
    } else {
      searchMarkerRef.current.setLngLat([searchPin.lng, searchPin.lat]);
      searchMarkerRef.current.getPopup()?.setText(searchPin.label);
    }
  }, [searchPin]);

  // React to district filter changes: fly to the selected district (the visual
  // dimming of non-selected districts is handled in the Deck.gl fill colour).
  const districtFilter = filters.district;
  useEffect(() => {
    const m = mapRef.current;
    const feats = districtFeaturesRef.current;
    if (!m || !feats) return;

    if (!districtFilter) {
      m.fitBounds(TN_BOUNDS, { padding: hudPadding(m, 20), duration: 1000, essential: true });
      return;
    }

    const nameKeys = ["district", "DISTRICT", "Dist_Name", "NAME_2", "dtname"];
    // Compute bbox of the selected district and fly to it
    const target = feats.find((f) => nameKeys.some((k) => f.properties[k] === districtFilter));
    if (target) {
      const [[minX, minY], [maxX, maxY]] = bboxOfFeature(target);
      m.fitBounds([[minX, minY], [maxX, maxY]], { padding: hudPadding(m, 40), duration: 1100, essential: true, maxZoom: 11 });
    }
  }, [districtFilter]);

  return (
    <>
      <div
        ref={containerRef}
        aria-label="Tamil Nadu interactive map"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 0, background: "#f4f1ea" }}
      />
      {hoveredDistrict && (
        <div
          className="pointer-events-none absolute z-10 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-gray-800 shadow-lg ring-1 ring-black/5 backdrop-blur"
          style={{ left: hoveredDistrict.x + 14, top: hoveredDistrict.y - 10 }}
        >
          <span>{hoveredDistrict.name}</span>
          {(() => {
            const c = spots.filter((s) => s.district === hoveredDistrict.name).length;
            return c ? (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700">
                {c} spot{c === 1 ? "" : "s"}
              </span>
            ) : null;
          })()}
        </div>
      )}
    </>
  );
}

function bboxOfFeature(f: DistrictFeature): [[number, number], [number, number]] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const visit = (ring: [number, number][]) => {
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  };
  if (f.geometry.type === "Polygon") {
    (f.geometry.coordinates as [number, number][][]).forEach(visit);
  } else {
    (f.geometry.coordinates as [number, number][][][]).forEach((poly) => poly.forEach(visit));
  }
  return [[minX, minY], [maxX, maxY]];
}
