"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { Map as MlMap } from "maplibre-gl";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { IconLayer, ScatterplotLayer } from "@deck.gl/layers";
import { DARK_STYLE } from "@/lib/mapStyle";
import { TN_BOUNDS, TN_CENTER, type Spot } from "@/lib/types";
import { useTripStore } from "@/lib/store";
import { buildIconAtlas, ICON_MAPPING } from "./iconAtlas";
import { extractDistrictNames, findDistrictName, findFeatureByName, pointInFeature, type DistrictFeature } from "@/lib/geo";

const DISTRICTS_URL =
  "https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/STATES/TAMIL%20NADU/TAMIL%20NADU_DISTRICTS.geojson";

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

  const locationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const homeMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());

  // Store the parsed district features so we can re-classify on add
  const districtFeaturesRef = useRef<DistrictFeature[] | null>(null);
  const [districtsLoaded, setDistrictsLoaded] = useState(0);

  const visibleSpots = useMemo(() => {
    // Resolve selected district polygon (if any) for border-based filtering
    const feats = districtFeaturesRef.current;
    const selectedFeature = filters.district && feats
      ? findFeatureByName(filters.district, feats)
      : undefined;

    return spots.filter((s) => {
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
  }, [spots, filters, districtsLoaded]);

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const el = containerRef.current;
    const rect = el.getBoundingClientRect();
    console.log("[MapShell] init — container size:", rect.width, "x", rect.height);
    if (rect.width === 0 || rect.height === 0) {
      console.error("[MapShell] container has zero size — map will not render. Check parent CSS.");
    }

    const map = new maplibregl.Map({
      container: el,
      style: DARK_STYLE,
      center: TN_CENTER,
      zoom: 6.4,
      minZoom: 5.5,
      maxZoom: 19,
      maxBounds: [[74, 6], [83, 16]],
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
    });
    mapRef.current = map;

    map.on("error", (e) => {
      // Surface tile/style errors that would otherwise be silent
      console.error("[MapLibre]", e.error?.message || e);
    });

    map.on("styledata", () => console.log("[MapLibre] styledata"));
    map.on("load", async () => {
      console.log("[MapLibre] map loaded ✓");
      // 1. Load TN district GeoJSON
      try {
        const res = await fetch(DISTRICTS_URL);
        if (!res.ok) throw new Error(`Districts fetch failed: HTTP ${res.status}`);
        const geo = await res.json();
        if (!geo?.features?.length) throw new Error("Districts GeoJSON has no features");
        map.addSource("tn-districts", { type: "geojson", data: geo, generateId: true });

        // Save features for point-in-polygon lookups + populate the district registry
        districtFeaturesRef.current = (geo.features ?? []) as DistrictFeature[];
        const allNames = extractDistrictNames(districtFeaturesRef.current);
        console.log(`[Districts] loaded ${districtFeaturesRef.current.length} features, ${allNames.length} names`);
        useTripStore.getState().setDistricts(allNames);
        useTripStore.getState().setDistrictFeatures(districtFeaturesRef.current);
        setDistrictsLoaded((n) => n + 1);

        // Backfill district on existing spots that don't have one
        const { spots: currentSpots, updateSpot } = useTripStore.getState();
        currentSpots.forEach((s) => {
          if (!s.district) {
            const d = findDistrictName(s.lng, s.lat, districtFeaturesRef.current!);
            if (d) updateSpot(s.id, { district: d });
          }
        });

        // Soft pastel palette — 12 colors cycled per district id
        const PALETTE = [
          "#FFD8A8", "#B8E0D2", "#F7C6C7", "#C9D8F5",
          "#FFE9A8", "#D8C6F5", "#C7E9B0", "#FBD3B7",
          "#A8D8E0", "#F5C6E0", "#E0D8A8", "#C6E0D2",
        ];
        const fillColorExpr: maplibregl.DataDrivenPropertyValueSpecification<string> = [
          "match",
          ["%", ["to-number", ["id"]], PALETTE.length],
          ...PALETTE.flatMap((c, i) => [i, c]),
          "#E5E7EB",
        ] as unknown as maplibregl.DataDrivenPropertyValueSpecification<string>;

        map.addLayer({
          id: "district-fill",
          type: "fill",
          source: "tn-districts",
          paint: {
            "fill-color": fillColorExpr,
            "fill-opacity": [
              "case",
              ["boolean", ["feature-state", "hover"], false], 0.85,
              0.55,
            ],
          },
        });

        // 1a. White halo line BELOW the dark line — makes the border pop on any fill
        map.addLayer({
          id: "district-line-halo",
          type: "line",
          source: "tn-districts",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#ffffff",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 3, 10, 6, 14, 9],
            "line-opacity": 0.9,
          },
        });
        // 1b. Crisp dark border on top
        map.addLayer({
          id: "district-line",
          type: "line",
          source: "tn-districts",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#111827",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1.4, 10, 2.4, 14, 3.4],
            "line-opacity": 1,
          },
        });

        // District name labels (dark text)
        map.addLayer({
          id: "district-label",
          type: "symbol",
          source: "tn-districts",
          layout: {
            "text-field": [
              "coalesce",
              ["get", "district"],
              ["get", "DISTRICT"],
              ["get", "Dist_Name"],
              ["get", "NAME_2"],
              ["get", "dtname"],
              "",
            ],
            "text-font": ["Open Sans Semibold", "Arial Unicode MS Regular"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 6, 13, 9, 18],
            "text-letter-spacing": 0.08,
            "text-transform": "uppercase",
            "text-anchor": "center",
            "text-allow-overlap": false,
            "text-padding": 2,
          },
          paint: {
            "text-color": "#000000",
            "text-halo-color": "#ffffff",
            "text-halo-width": 2.2,
            "text-halo-blur": 0.2,
          },
        });

        // Hover state on districts
        let hoveredFeatureId: number | string | null = null;
        map.on("mousemove", "district-fill", (e) => {
          if (!e.features?.length) return;
          map.getCanvas().style.cursor = useTripStore.getState().addMode ? "crosshair" : "pointer";
          if (hoveredFeatureId !== null) {
            map.setFeatureState({ source: "tn-districts", id: hoveredFeatureId }, { hover: false });
          }
          hoveredFeatureId = e.features[0].id ?? null;
          if (hoveredFeatureId !== null) {
            map.setFeatureState({ source: "tn-districts", id: hoveredFeatureId }, { hover: true });
          }
        });
        map.on("mouseleave", "district-fill", () => {
          if (hoveredFeatureId !== null) {
            map.setFeatureState({ source: "tn-districts", id: hoveredFeatureId }, { hover: false });
          }
          hoveredFeatureId = null;
          map.getCanvas().style.cursor = "";
        });
      } catch (err) {
        console.warn("[MapShell] failed to load districts geojson", err);
      }

      // 2. Initialise Deck.gl overlay (will be populated by separate effect)
      const overlay = new MapboxOverlay({ interleaved: true, layers: [] });
      map.addControl(overlay as unknown as maplibregl.IControl);
      overlayRef.current = overlay;

      // Trigger initial layer push
      pushLayers();

      // 3. Fit to TN
      map.fitBounds(TN_BOUNDS, { padding: 60, duration: 1400, essential: true });
    });

    // Add-mode click handler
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

      if (!st.addMode) return;
      const district = districtFeaturesRef.current
        ? findDistrictName(lng, lat, districtFeaturesRef.current)
        : undefined;
      addSpot({
        id: crypto.randomUUID(),
        name: "New Spot",
        lng, lat,
        category: "hills",
        transport: "car",
        status: "pending",
        district,
      });
      setAddMode(false);
    });

    return () => { map.remove(); mapRef.current = null; overlayRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push spot layer whenever data changes
  const pushLayers = () => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    const layer = new IconLayer<Spot>({
      id: "spots",
      data: visibleSpots,
      pickable: true,
      iconAtlas: buildIconAtlas(),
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
            const canvas = mapRef.current?.getCanvas();
            if (canvas) canvas.style.cursor = info.object ? "pointer" : (addMode || locationMode || homeAddMode ? "crosshair" : "");
          },
        })
      : null;

    overlay.setProps({ layers: stationLayer ? [stationLayer, layer] : [layer] });
  };

  // Re-push on data change
  useEffect(() => { pushLayers(); /* eslint-disable-next-line */ }, [visibleSpots, hoveredId, railwayStations, filters]);

  // Update cursor when add mode toggles
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    m.getCanvas().style.cursor = addMode || locationMode || homeAddMode ? "crosshair" : "";
  }, [addMode, locationMode, homeAddMode]);

  // Lazy-load railway stations once (used for Train filter + per-district counts)
  useEffect(() => {
    loadRailwayStations();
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
        marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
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

  // React to district filter changes: dim non-selected districts + fly to selected one
  const districtFilter = filters.district;
  useEffect(() => {
    const m = mapRef.current;
    const feats = districtFeaturesRef.current;
    if (!m || !feats) return;
    if (!m.getLayer("district-fill")) return;

    if (!districtFilter) {
      // Reset to default fill opacity expression
      m.setPaintProperty("district-fill", "fill-opacity", [
        "case",
        ["boolean", ["feature-state", "hover"], false], 0.85,
        0.55,
      ]);
      m.fitBounds(TN_BOUNDS, { padding: 60, duration: 1000, essential: true });
      return;
    }

    const nameKeys = ["district", "DISTRICT", "Dist_Name", "NAME_2", "dtname"];
    const matchExpr: maplibregl.DataDrivenPropertyValueSpecification<number> = [
      "case",
      ["any",
        ...nameKeys.map((k) => ["==", ["get", k], districtFilter]),
      ],
      0.92,
      0.08,
    ] as unknown as maplibregl.DataDrivenPropertyValueSpecification<number>;
    m.setPaintProperty("district-fill", "fill-opacity", matchExpr);

    // Compute bbox of the selected district and fly to it
    const target = feats.find((f) => nameKeys.some((k) => f.properties[k] === districtFilter));
    if (target) {
      const [[minX, minY], [maxX, maxY]] = bboxOfFeature(target);
      m.fitBounds([[minX, minY], [maxX, maxY]], { padding: 80, duration: 1100, essential: true, maxZoom: 11 });
    }
  }, [districtFilter]);

  return (
    <div
      ref={containerRef}
      aria-label="Tamil Nadu interactive map"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 0, background: "#f4f1ea" }}
    />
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
