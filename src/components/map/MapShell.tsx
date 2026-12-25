"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { Map as MlMap, type PaddingOptions } from "maplibre-gl";
import type { Layer } from "@deck.gl/core";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { IconLayer, ScatterplotLayer, GeoJsonLayer } from "@deck.gl/layers";
import { Maximize, Minus, Plus, TrainFront } from "lucide-react";
import { BASEMAP_STYLE_URL, deferBasemapLabels, warmBasemap } from "@/lib/mapStyle";
import {
  DEFAULT_SPOT_CATEGORY, DEFAULT_SPOT_TRANSPORT, MAP_MAX_BOUNDS, NEW_SPOT_NAME, TN_BOUNDS, TN_CENTER, type Spot,
} from "@/lib/types";
import { nextHomeName, useTripStore } from "@/lib/store";
import { openNewSpot } from "@/lib/revealSpot";
import { filterSpots } from "@/lib/spotFilter";
import { newId } from "@/lib/id";
import { mapClickSwallowed } from "@/lib/mapClickGuard";
import { labelFontSize, placeLabels, type MapLabel, type Obstacle } from "@/lib/labels";
import type { RailwayStation } from "@/lib/railway";
import {
  bboxOfFeature, extractDistrictNames, featureArea, featureName, findDistrictName,
  findFeatureByName, labelAnchor, type DistrictFeature,
} from "@/lib/geo";
import { buildIconAtlas, ICON_MAPPING } from "./iconAtlas";

// Served from /public for instant, offline-friendly loading. Falls back to the
// upstream GitHub copy only if the local file is missing.
const DISTRICTS_URL = "/tn_districts.geojson";
const DISTRICTS_URL_FALLBACK =
  "https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/STATES/TAMIL%20NADU/TAMIL%20NADU_DISTRICTS.geojson";

// ── Colours (deck.gl wants RGB arrays) ────────────────────────────
// The districts are one quiet sand tone that sets the state apart from its
// neighbours; colour is kept for the pins and for what is hovered or selected.
type RGB = [number, number, number];
const DISTRICT_FILL: RGB = [196, 166, 120];
const DISTRICT_LINE: RGB = [143, 122, 92];
const BRAND: RGB = [168, 55, 31];
const INK: RGB = [31, 28, 24];
const SEARCH_PIN_COLOR = "#1f1c18";

// The district names are set in the interface font (see .district-label in globals.css).
const LABEL_FONT = '600 100px "Figtree Variable"';

// Pin heights on screen (px). A hovered or open place is drawn a little larger.
const PIN_SIZE = 50;
const PIN_SIZE_VISITED = 44;
const PIN_EMPHASIS = 1.2;

// Diameter of the `.home-marker .home-pin` tile in globals.css (px).
const HOME_PIN_SIZE = 26;

// Keep-out boxes — px offsets [left, top, right, bottom] from a marker's
// coordinate — that district labels stay clear of. They cover the solid part
// of each marker, not its shadow or the empty corners around a round head.
const PIN_BOX: Obstacle["box"] = [-14, -41, 14, 7];       // trip pin: tip on the coordinate, head above it
const HOME_BOX: Obstacle["box"] = [-26, -14, 26, 30];     // home tile with its name underneath
const LOCATION_BOX: Obstacle["box"] = [-18, -18, 18, 18]; // "you are here" dot and halo

// How precisely a label's anchor is searched for, in degrees (~1 km). Finer
// than this is invisible at label scale and several times slower to compute.
const LABEL_ANCHOR_PRECISION = 0.01;

/** Zoom rounded to quarter steps: fine enough for label placement, coarse enough not to re-render on every frame of a zoom. */
const quantize = (zoom: number) => Math.round(zoom * 4) / 4;

// Districts are the subject at state level and only context at street level:
// past this zoom they stop reacting to the pointer (no tooltip, no highlight,
// and a click no longer selects one and flies back out)…
const DISTRICT_INTERACT_MAX_ZOOM = 10.5;
// …and their tint thins out so the basemap's streets read clearly.
const districtTint = (zoom: number) => Math.max(0.2, Math.min(1, (11.5 - zoom) / 3.5));

// ── Framing ───────────────────────────────────────────────────────
// What sits on top of the map's edges, so fitBounds() lands the area of
// interest in the part that is actually clear.
//   wide (side panel beside the map): zoom buttons right, attribution below.
//   narrow (phones, tablets):         search bar on top, add button below.
const INSETS_WIDE = { top: 24, left: 24, right: 64, bottom: 32 } as const;
const INSETS_NARROW = { top: 72, left: 10, right: 10, bottom: 104 } as const;
const isWideLayout = () => window.matchMedia("(min-width: 1024px)").matches;

function framePadding(map: MlMap, breathingRoom = 0): PaddingOptions {
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  const inset = isWideLayout() ? INSETS_WIDE : INSETS_NARROW;
  const pad = {
    top: inset.top + breathingRoom,
    bottom: inset.bottom + breathingRoom,
    left: inset.left + breathingRoom,
    right: inset.right + breathingRoom,
  };
  // MapLibre refuses to fit when padding exceeds the canvas, so on a very small
  // viewport shrink the insets until half of each dimension is left for the map.
  const scale = Math.min(1, w / 2 / (pad.left + pad.right), h / 2 / (pad.top + pad.bottom));
  return { top: pad.top * scale, bottom: pad.bottom * scale, left: pad.left * scale, right: pad.right * scale };
}

// On phones an open place is a bottom sheet over the lower two thirds of the
// map (max-h-[68dvh] in SpotDetail); this share of the map's height lifts a
// target into the strip left above it.
const SHEET_LIFT = 0.31;

/** The search result's popup: its name, and a button that keeps it. */
function searchPopupContent(label: string): HTMLElement {
  const root = document.createElement("div");
  root.className = "search-popup";
  const name = document.createElement("strong");
  name.textContent = label;
  name.title = label;
  const add = document.createElement("button");
  add.type = "button";
  add.className = "btn btn-solid btn-sm";
  add.textContent = "Add to trip";
  add.addEventListener("click", (e) => {
    e.stopPropagation();
    const st = useTripStore.getState();
    const pin = st.searchPin;
    if (!pin) return;
    const id = newId();
    st.addSpot({
      id,
      name: pin.label,
      lng: pin.lng,
      lat: pin.lat,
      category: DEFAULT_SPOT_CATEGORY,
      transport: DEFAULT_SPOT_TRANSPORT,
      district: pin.district ?? findDistrictName(pin.lng, pin.lat, st.districtFeatures),
    });
    st.setSearchPin(null);
    openNewSpot(id);
  });
  root.append(name, add);
  return root;
}

/** What the pointer is over, for the small tooltip that follows it. */
type Tip =
  | { kind: "district"; name: string }
  | { kind: "station"; name: string; code?: string };

export function MapShell() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  const spots = useTripStore((s) => s.spots);
  const filters = useTripStore((s) => s.filters);
  const districtFeatures = useTripStore((s) => s.districtFeatures);
  const setHovered = useTripStore((s) => s.setHovered);
  const addMode = useTripStore((s) => s.addMode);
  const locationMode = useTripStore((s) => s.locationMode);
  const homeAddMode = useTripStore((s) => s.homeAddMode);
  const currentLocation = useTripStore((s) => s.currentLocation);
  const homes = useTripStore((s) => s.homes);
  const activeHomeId = useTripStore((s) => s.activeHomeId);
  const railwayStations = useTripStore((s) => s.railwayStations);
  const loadRailwayStations = useTripStore((s) => s.loadRailwayStations);
  const hoveredId = useTripStore((s) => s.hovered?.id ?? null);
  const peekId = useTripStore((s) => s.peekId);
  const flyTarget = useTripStore((s) => s.flyTarget);
  const searchPin = useTripStore((s) => s.searchPin);
  const selectedId = useTripStore((s) => s.selectedId);

  const locationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const homeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const labelMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());

  const [tip, setTip] = useState<Tip | null>(null);
  const [zoom, setZoom] = useState(() => quantize(6.25));
  const [fontReady, setFontReady] = useState(false);
  const hoveredDistrict = tip?.kind === "district" ? tip.name : null;
  // While dropping a place / location / home the next map click places it.
  const placing = addMode || locationMode || homeAddMode;

  // One place decides the canvas cursor: a placing mode wins (crosshair), then
  // any hovered pickable — pin, station or district — shows a pointer.
  // (Each layer only knows its own hover state, so they report into this ref.)
  const hoverRef = useRef({ spot: false, station: false, district: false });
  const placingRef = useRef(false);
  placingRef.current = placing;
  const applyCursor = () => {
    const canvas = mapRef.current?.getCanvas();
    if (!canvas) return;
    const h = hoverRef.current;
    canvas.style.cursor = placingRef.current ? "crosshair" : h.spot || h.station || h.district ? "pointer" : "";
  };

  // The tooltip follows the pointer by direct DOM writes, not React state, so
  // moving the mouse over the map never re-renders it or rebuilds its layers.
  const moveTip = (x: number, y: number) => {
    const el = tipRef.current;
    const container = containerRef.current;
    if (!el || !container) return;
    const flip = x + 14 + el.offsetWidth > container.clientWidth - 8;
    el.style.left = `${flip ? x - 14 - el.offsetWidth : x + 14}px`;
    el.style.top = `${Math.max(8, y - 10)}px`;
  };

  // A click that closes an open place must not also select the district under it.
  const skipDistrictClickRef = useRef(false);

  // The place being edited is always drawn, so its editor never points at an invisible pin.
  const visibleSpots = useMemo(
    () => filterSpots(spots, filters, districtFeatures, selectedId),
    [spots, filters, districtFeatures, selectedId],
  );

  // District names, each anchored at its polygon's pole of inaccessibility so
  // the text sits inside the shape. Computed once — the search is not cheap.
  const anchors = useMemo<MapLabel[]>(
    () =>
      districtFeatures.flatMap((f) => {
        const name = featureName(f);
        const position = labelAnchor(f, LABEL_ANCHOR_PRECISION);
        return name && position ? [{ name, position, priority: featureArea(f) }] : [];
      }),
    [districtFeatures],
  );

  // Once the font is in, each name's real width replaces the estimate used to space the labels.
  const labels = useMemo<MapLabel[]>(() => {
    if (!fontReady) return anchors;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return anchors;
    ctx.font = LABEL_FONT;
    return anchors.map((l) => ({ ...l, widthEm: ctx.measureText(l.name).width / 100 }));
  }, [anchors, fontReady]);

  // Which of them fit at this zoom without running into each other or a marker
  // (name → vertical nudge in px, for a label that slid out from under a pin).
  const shownLabels = useMemo(() => {
    const at = (lng: number, lat: number, box: Obstacle["box"]): Obstacle => ({ position: [lng, lat], box });
    return placeLabels(labels, zoom, [
      ...visibleSpots.map((s) => at(s.lng, s.lat, PIN_BOX)),
      ...homes.map((h) => at(h.lng, h.lat, HOME_BOX)),
      ...(currentLocation ? [at(currentLocation.lng, currentLocation.lat, LOCATION_BOX)] : []),
    ]);
  }, [labels, zoom, visibleSpots, homes, currentLocation]);

  // Railway stations: only for a selected district, and only while Train is on.
  const stationData = useMemo(
    () =>
      filters.district && filters.transports.has("train")
        ? railwayStations.filter((s) => s.district === filters.district)
        : [],
    [railwayStations, filters],
  );

  // Rebuilds the deck.gl layers from the latest state.
  const pushLayers = () => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const nameOf = (f: unknown) => featureName(f as DistrictFeature);

    // ── Districts: fill, and the outline of the hovered / selected one ─────
    // (their names are DOM labels — see the effects below)
    const districtLayers: Layer[] = [];
    if (districtFeatures.length) {
      const selected = filters.district;
      const tint = districtTint(zoom);
      districtLayers.push(
        new GeoJsonLayer({
          id: "districts",
          data: districtFeatures as unknown as GeoJSON.Feature[],
          pickable: zoom < DISTRICT_INTERACT_MAX_ZOOM,
          stroked: true,
          filled: true,
          // Don't write depth — otherwise the filled polygons occlude the pins
          // in Deck.gl's shared picking buffer and steal their clicks.
          parameters: { depthTest: false },
          getFillColor: (f) => {
            const name = nameOf(f);
            const isSelected = !!selected && name === selected;
            // Placing something → almost see-through, so the basemap can be read
            // and a precise point picked.
            if (placing) return [...DISTRICT_FILL, isSelected ? 30 : 14];
            if (hoveredDistrict && name === hoveredDistrict) return [...BRAND, Math.round(52 * tint)];
            if (isSelected) return [...BRAND, Math.round(26 * tint)];
            // With a district selected, the rest of the state steps back.
            return [...DISTRICT_FILL, Math.round((selected ? 24 : 78) * tint)];
          },
          getLineColor: [...DISTRICT_LINE, placing ? 90 : selected ? 120 : 190],
          lineWidthUnits: "pixels",
          getLineWidth: 1,
          lineWidthMinPixels: 1,
          onHover: (info) => {
            const name = info.object ? nameOf(info.object) : undefined;
            if (name && info.x != null && info.y != null) {
              moveTip(info.x, info.y);
              setTip((prev) => (prev?.kind === "district" && prev.name === name ? prev : { kind: "district", name }));
            } else {
              setTip((prev) => (prev?.kind === "district" ? null : prev));
            }
            hoverRef.current.district = !!name;
            applyCursor();
          },
          onClick: (info) => {
            // Not while placing something, and not for the click that just closed
            // an open place or dismissed a dropdown.
            if (placingRef.current || skipDistrictClickRef.current || mapClickSwallowed()) return;
            const name = info.object ? nameOf(info.object) : undefined;
            if (name) useTripStore.getState().setDistrictFilter(name);
          },
          updateTriggers: {
            getFillColor: [hoveredDistrict, selected, placing, tint],
            getLineColor: [placing, selected],
          },
        }),
      );

      // Drawn as its own layer, on top: inside the fill layer a neighbour's
      // thin border would be painted over half of the highlighted one.
      const outlined = placing
        ? []
        : districtFeatures.filter((f) => {
            const name = featureName(f);
            return !!name && (name === selected || name === hoveredDistrict);
          });
      if (outlined.length) {
        districtLayers.push(
          new GeoJsonLayer({
            id: "district-outline",
            data: outlined as unknown as GeoJSON.Feature[],
            pickable: false,
            stroked: true,
            filled: false,
            parameters: { depthTest: false },
            getLineColor: (f) => (nameOf(f) === selected ? [...BRAND, 255] : [...INK, 215]),
            lineWidthUnits: "pixels",
            getLineWidth: (f) => (nameOf(f) === selected ? 2.2 : 1.6),
            lineJointRounded: true,
            updateTriggers: { getLineColor: [selected], getLineWidth: [selected] },
          }),
        );
      }
    }

    // ── Railway stations ─────────────────────────────────────────────────
    const stationLayer = stationData.length
      ? new ScatterplotLayer<RailwayStation>({
          id: "stations",
          data: stationData,
          pickable: true,
          radiusUnits: "pixels",
          getPosition: (d) => [d.lng, d.lat],
          getRadius: 4,
          getFillColor: [...INK, 235],
          getLineColor: [255, 255, 255, 255],
          lineWidthUnits: "pixels",
          getLineWidth: 1.5,
          stroked: true,
          onHover: (info) => {
            const station = info.object as RailwayStation | undefined;
            if (station && info.x != null && info.y != null) {
              moveTip(info.x, info.y);
              setTip((prev) =>
                prev?.kind === "station" && prev.name === station.name
                  ? prev
                  : { kind: "station", name: station.name, code: station.code });
            } else {
              setTip((prev) => (prev?.kind === "station" ? null : prev));
            }
            hoverRef.current.station = !!station;
            applyCursor();
          },
        })
      : null;

    // ── The open place: a ring on the ground, under its pin's tip ─────────
    const openSpot = selectedId ? visibleSpots.find((s) => s.id === selectedId) : undefined;
    const ringLayer = openSpot
      ? new ScatterplotLayer<Spot>({
          id: "open-place",
          data: [openSpot],
          pickable: false,
          radiusUnits: "pixels",
          getPosition: (d) => [d.lng, d.lat],
          getRadius: 7,
          getFillColor: [...INK, 36],
          getLineColor: [...INK, 215],
          lineWidthUnits: "pixels",
          getLineWidth: 1.5,
          stroked: true,
        })
      : null;

    // ── Trip pins (on top) ───────────────────────────────────────────────
    const spotLayer = new IconLayer<Spot>({
      id: "spots",
      data: visibleSpots,
      pickable: true,
      iconAtlas: buildIconAtlas(),
      iconMapping: ICON_MAPPING,
      getIcon: (d) => `${d.category}-${d.status}`,
      getPosition: (d) => [d.lng, d.lat],
      getSize: (d) => {
        const base = d.status === "completed" ? PIN_SIZE_VISITED : PIN_SIZE;
        return d.id === hoveredId || d.id === peekId || d.id === selectedId ? base * PIN_EMPHASIS : base;
      },
      sizeUnits: "pixels",
      onHover: (info) => {
        if (info.object && info.x != null && info.y != null) {
          setHovered({ id: (info.object as Spot).id, x: info.x, y: info.y });
        } else {
          setHovered(null);
        }
        hoverRef.current.spot = !!info.object;
        applyCursor();
      },
      onClick: (info) => {
        const spot = info.object as Spot | undefined;
        if (!spot || placingRef.current || mapClickSwallowed()) return;
        const st = useTripStore.getState();
        st.setSelected(spot.id);
        // On phones the sheet that opens would cover the pin: slide it into view.
        const m = mapRef.current;
        if (m && !isWideLayout()) st.flyTo(spot.lng, spot.lat, m.getZoom());
      },
      transitions: {
        getSize: { duration: 180, easing: (t: number) => 1 - Math.pow(1 - t, 3) },
      },
      updateTriggers: { getSize: [hoveredId, peekId, selectedId] },
    });

    overlay.setProps({
      layers: [...districtLayers, ...(stationLayer ? [stationLayer] : []), ...(ringLayer ? [ringLayer] : []), spotLayer],
    });
  };

  // The map's own event handlers are registered once, so they reach the latest
  // pushLayers through this ref.
  const pushLayersRef = useRef(pushLayers);
  pushLayersRef.current = pushLayers;

  // Create the map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const [west, south, east, north] = MAP_MAX_BOUNDS;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASEMAP_STYLE_URL,
      center: TN_CENTER,
      zoom: 6.4,
      minZoom: 5.5,
      maxZoom: 19,
      maxBounds: [[west, south], [east, north]],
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

    // Re-tint the basemap, and hide its own labels at state/district zooms — see mapStyle.ts.
    map.on("style.load", () => {
      warmBasemap(map);
      deferBasemapLabels(map);
    });

    // Label placement depends on the zoom level.
    map.on("zoom", () => setZoom(quantize(map.getZoom())));

    // Any camera move (flyTo / fitBounds / drag) invalidates hover state: the
    // pointer no longer sits over what it was hovering, and no new hover event
    // arrives until it moves again.
    map.on("movestart", () => {
      const st = useTripStore.getState();
      if (st.hovered) st.setHovered(null);
      setTip(null);
    });

    map.on("load", async () => {
      // deck.gl draws on its own canvas above the basemap (non-interleaved).
      const overlay = new MapboxOverlay({ interleaved: false, layers: [], pickingRadius: 4 });
      map.addControl(overlay as unknown as maplibregl.IControl);
      overlayRef.current = overlay;
      pushLayersRef.current();
      setZoom(quantize(map.getZoom()));

      // Frame the whole state — unless a saved district filter is about to be
      // framed instead, once its polygon has loaded (see the effect below).
      if (!useTripStore.getState().filters.district) {
        map.fitBounds(TN_BOUNDS, { padding: framePadding(map, 20), duration: 1400, essential: true });
      }

      try {
        const local = await fetch(DISTRICTS_URL);
        const res = local.ok ? local : await fetch(DISTRICTS_URL_FALLBACK);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const geo = (await res.json()) as { features?: DistrictFeature[] };
        const features = (geo.features ?? []).map((f) => (f.properties ? f : { ...f, properties: {} }));
        if (!features.length) throw new Error("the file has no features");

        const st = useTripStore.getState();
        st.setDistricts(extractDistrictNames(features));
        st.setDistrictFeatures(features);
        // Places saved before the polygons were available get their district now.
        for (const s of st.spots) {
          if (s.district) continue;
          const district = findDistrictName(s.lng, s.lat, features);
          if (district) st.updateSpot(s.id, { district });
        }
      } catch (err) {
        console.warn("[MapShell] could not load the district boundaries", err);
        useTripStore.getState().showToast("Couldn't load the district boundaries. Check your connection and reload.", { tone: "error" });
      }
    });

    // Placing modes drop things; otherwise a click on the open map closes the
    // place that is open.
    map.on("click", (e) => {
      if (mapClickSwallowed()) return; // this press only dismissed a dropdown
      const st = useTripStore.getState();
      const { lng, lat } = e.lngLat;

      if (st.locationMode) {
        st.setCurrentLocation({ lng, lat });
        return;
      }

      if (st.homeAddMode) {
        st.addHome({ name: nextHomeName(st.homes), lng, lat });
        return;
      }

      if (!st.addMode) {
        // Close the open place — unless the click landed on a pin, which
        // Deck.gl's own onClick turns into a selection.
        if (st.selectedId) {
          const hit = overlayRef.current?.pickObject({ x: e.point.x, y: e.point.y, radius: 6, layerIds: ["spots"] });
          if (!hit) {
            st.setSelected(null);
            // Deck.gl handles this same click right after us; tell the district
            // layer to sit it out so closing a place doesn't switch district.
            skipDistrictClickRef.current = true;
            setTimeout(() => { skipDistrictClickRef.current = false; }, 0);
          }
        }
        return;
      }

      const id = newId();
      st.addSpot({
        id,
        name: NEW_SPOT_NAME,
        lng, lat,
        category: DEFAULT_SPOT_CATEGORY,
        transport: DEFAULT_SPOT_TRANSPORT,
        district: findDistrictName(lng, lat, st.districtFeatures),
      });
      openNewSpot(id); // straight into its editor; warns if the filters would hide it
    });

    return () => { map.remove(); mapRef.current = null; overlayRef.current = null; };
  }, []);

  // Re-draw whenever something the layers show has changed. pushLayers() reads
  // the latest state through its closure, so the trigger list is the data it
  // draws rather than the function itself.
  useEffect(() => {
    pushLayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleSpots, hoveredId, peekId, selectedId, stationData, filters.district, districtFeatures, zoom, hoveredDistrict, placing]);

  // ── District names ────────────────────────────────────────────────────
  // Real text rather than a deck.gl text layer: the browser shapes and spaces
  // it properly (deck.gl's glyph atlas clips letters that overhang their cell,
  // such as "j"), and labels can fade in and out as the zoom changes.
  useEffect(() => {
    let alive = true;
    document.fonts?.load(LABEL_FONT).then(
      (faces) => { if (alive && faces.length) setFontReady(true); },
      () => { /* keep the estimated widths */ },
    );
    return () => { alive = false; };
  }, []);

  // One label per district, created when the polygons arrive.
  useEffect(() => {
    const m = mapRef.current;
    const markers = labelMarkersRef.current;
    for (const marker of markers.values()) marker.remove();
    markers.clear();
    if (!m) return;
    for (const l of anchors) {
      const el = document.createElement("div");
      el.className = "district-label";
      // The text sits in a child: MapLibre owns the marker element's own transform and opacity.
      const text = document.createElement("span");
      text.className = "is-hidden";
      text.textContent = l.name;
      el.append(text);
      markers.set(l.name, new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(l.position).addTo(m));
    }
  }, [anchors]);

  // Show the ones that fit at this zoom, at their size and nudge.
  useEffect(() => {
    const size = labelFontSize(zoom);
    for (const [name, marker] of labelMarkersRef.current) {
      const text = marker.getElement().firstElementChild as HTMLElement | null;
      if (!text) continue;
      const nudge = shownLabels.get(name);
      text.classList.toggle("is-hidden", nudge === undefined);
      text.style.fontSize = `${size}px`;
      if (nudge !== undefined) marker.setOffset([0, nudge]);
    }
  }, [shownLabels, zoom, anchors]);

  // While something is being placed, the labels step back with the district tint.
  useEffect(() => {
    containerRef.current?.classList.toggle("is-placing", placing);
  }, [placing]);

  // Update cursor when a placing mode toggles
  useEffect(() => { applyCursor(); }, [placing]);

  // A place that just got filtered out must not leave its hover card frozen on screen.
  useEffect(() => {
    const h = useTripStore.getState().hovered;
    if (h && !visibleSpots.some((s) => s.id === h.id)) setHovered(null);
  }, [visibleSpots, setHovered]);

  // Past the interaction zoom the district layer reports no more hover events,
  // so drop whatever district state the last one left behind.
  const districtsInteractive = zoom < DISTRICT_INTERACT_MAX_ZOOM;
  useEffect(() => {
    if (districtsInteractive) return;
    hoverRef.current.district = false;
    setTip((prev) => (prev?.kind === "district" ? null : prev));
    applyCursor();
  }, [districtsInteractive]);

  // Likewise a station tooltip, once its dot is no longer drawn.
  useEffect(() => {
    setTip((prev) => (prev?.kind === "station" && !stationData.some((s) => s.name === prev.name) ? null : prev));
  }, [stationData]);

  // Station list for the Train filter and the per-district counts (~50 KB).
  useEffect(() => { void loadRailwayStations(); }, [loadRailwayStations]);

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
      el.className = "you-marker";
      el.title = "You are here";
      el.innerHTML = `<span class="you-halo"></span><span class="you-dot"></span>`;
      locationMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([currentLocation.lng, currentLocation.lat])
        .addTo(m);
    } else {
      locationMarkerRef.current.setLngLat([currentLocation.lng, currentLocation.lat]);
    }
  }, [currentLocation]);

  // Render / update home markers (a house tile; the active one is filled)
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
      let marker = homeMarkersRef.current.get(h.id);
      if (!marker) {
        const el = document.createElement("div");
        el.className = "home-marker";
        el.innerHTML = `
          <div class="home-pin">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>
            </svg>
          </div>
          <div class="home-label"></div>
        `;
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (!placingRef.current && !mapClickSwallowed()) useTripStore.getState().setActiveHome(h.id);
        });
        // The element is a column (tile, then the name), so anchor its top edge
        // and lift it by half the tile: the tile's centre — not the label's
        // bottom edge — then sits on the coordinate.
        marker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, -HOME_PIN_SIZE / 2] })
          .setLngLat([h.lng, h.lat])
          .addTo(m);
        homeMarkersRef.current.set(h.id, marker);
      } else {
        marker.setLngLat([h.lng, h.lat]);
      }

      const el = marker.getElement();
      el.classList.toggle("active", h.id === activeHomeId);
      el.title = h.id === activeHomeId ? `${h.name}: distances are measured from here` : `${h.name}: click to measure distances from here`;
      const label = el.querySelector(".home-label");
      if (label) label.textContent = h.name;
    }
  }, [homes, activeHomeId]);

  // Fly the map wherever the search or the list asks us to.
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !flyTarget) return;
    const zoomTo = flyTarget.zoom ?? 13;
    // On phones, land above the sheet of the place that is open.
    const lift = !isWideLayout() && useTripStore.getState().selectedId
      ? Math.round(m.getContainer().clientHeight * SHEET_LIFT)
      : 0;
    m.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom: zoomTo,
      offset: [0, -lift],
      duration: Math.abs(zoomTo - m.getZoom()) < 0.5 ? 600 : 1200, // a short hop when it is only a pan
      essential: true,
    });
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
      searchMarkerRef.current = new maplibregl.Marker({ color: SEARCH_PIN_COLOR, scale: 0.9 })
        .setLngLat([searchPin.lng, searchPin.lat])
        .setPopup(new maplibregl.Popup({ offset: 32, closeButton: false, closeOnClick: false, maxWidth: "340px" }))
        .addTo(m);
      searchMarkerRef.current.togglePopup();
    } else {
      searchMarkerRef.current.setLngLat([searchPin.lng, searchPin.lat]);
    }
    searchMarkerRef.current.getPopup()?.setDOMContent(searchPopupContent(searchPin.label));
  }, [searchPin]);

  /** Fit the selected district — or, with none selected, the whole state — in the clear part of the map. */
  const frame = (district: string | null, duration: number) => {
    const m = mapRef.current;
    if (!m) return;
    const target = district ? findFeatureByName(district, useTripStore.getState().districtFeatures) : undefined;
    if (target) {
      const [minX, minY, maxX, maxY] = bboxOfFeature(target);
      m.fitBounds([[minX, minY], [maxX, maxY]], { padding: framePadding(m, 40), duration, essential: true, maxZoom: 11 });
    } else {
      m.fitBounds(TN_BOUNDS, { padding: framePadding(m, 20), duration, essential: true });
    }
  };

  // Frame the selected district; go back to the whole state when the filter is
  // cleared. Also runs when the polygons arrive, so a filter restored from the
  // saved trip is framed too (the camera can only move once its shape is known).
  const districtFilter = filters.district;
  const framedDistrictRef = useRef<string | null>(null);
  useEffect(() => {
    if (!mapRef.current) return;

    if (!districtFilter) {
      // Only when a filter was just cleared; the first view is framed on load.
      if (framedDistrictRef.current) frame(null, 1000);
      framedDistrictRef.current = null;
      return;
    }

    if (!districtFeatures.length || framedDistrictRef.current === districtFilter) return;
    if (!findFeatureByName(districtFilter, districtFeatures)) {
      // A saved filter naming a district the map does not have: drop it.
      useTripStore.getState().setDistrictFilter(null);
      frame(null, 1000);
      return;
    }
    framedDistrictRef.current = districtFilter;
    frame(districtFilter, 1100);
  }, [districtFilter, districtFeatures]);

  const placesInHoveredDistrict = hoveredDistrict ? spots.filter((s) => s.district === hoveredDistrict).length : 0;

  return (
    <>
      {/* Positioned inline: MapLibre's own stylesheet sets `position: relative` on
          its container and, being unlayered, would beat a utility class. */}
      <div
        ref={containerRef}
        aria-label="Map of Tamil Nadu"
        style={{ position: "absolute", inset: 0, zIndex: 0, background: "var(--color-canvas)" }}
      />

      {/* Zoom and fit. Phones pinch to zoom, so they only get "fit", out of the search bar's way. */}
      <div className="absolute bottom-9 left-3 z-10 flex flex-col gap-2 lg:bottom-auto lg:left-auto lg:right-3 lg:top-3">
        <div className="panel hidden flex-col overflow-hidden rounded-[10px] lg:flex">
          <button type="button" onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in" title="Zoom in" className="map-btn">
            <Plus className="size-4" />
          </button>
          <span className="h-px bg-line" />
          <button type="button" onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out" title="Zoom out" className="map-btn">
            <Minus className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => frame(districtFilter, 900)}
          aria-label={districtFilter ? `Show all of ${districtFilter}` : "Show the whole state"}
          title={districtFilter ? `Show all of ${districtFilter}` : "Show the whole state"}
          className="panel map-btn rounded-[10px]">
          <Maximize className="size-4" />
        </button>
      </div>

      {/* Pointer tooltip: always mounted so moveTip() can position it before it shows. */}
      <div
        ref={tipRef}
        role="tooltip"
        className={`pointer-events-none absolute z-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-white shadow-[0_4px_12px_-4px_rgb(31_28_24/0.5)] ${
          tip ? "flex" : "hidden"
        }`}>
        {tip?.kind === "station" && (
          <>
            <TrainFront className="size-3.5 text-white/70" />
            <span>{tip.name}</span>
            {tip.code && <span className="font-normal text-white/60">{tip.code}</span>}
          </>
        )}
        {tip?.kind === "district" && (
          <>
            <span>{tip.name}</span>
            {placesInHoveredDistrict > 0 && (
              <span className="font-normal text-white/60">
                {placesInHoveredDistrict} {placesInHoveredDistrict === 1 ? "place" : "places"}
              </span>
            )}
          </>
        )}
      </div>
    </>
  );
}
