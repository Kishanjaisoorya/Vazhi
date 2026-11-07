# Vazhi · வழி

> **A map-first trip planner for Tamil Nadu** — drop spots, plan routes, track distances from home, filter by district and transport, and review every journey with photos and ratings.

Built with **Next.js 15 (App Router) · React 19 · MapLibre GL · Deck.gl 9 · Tailwind v4 · Framer Motion · Zustand · TypeScript**.

---

## ✨ What's new

- **Keyless vector basemap** — the map uses [OpenFreeMap](https://openfreemap.org)'s Positron style (OpenStreetMap data, no API key), so roads, towns and street names render everywhere. The basemap's own labels only appear from zoom 9, keeping the district labels as the primary text at state level.
- **Place search (TN-only, district-aware)** — a search bar at the top-center finds any place in Tamil Nadu via OpenStreetMap. Select a district first and the search is automatically limited to that district. Picking a result flies the map there, drops a labeled pin, and offers a one-tap **Add** to save it as a trip spot.
- **Much faster map load** — the district geometry is pre-simplified (8.45 MB → 0.38 MB), so the map appears almost instantly instead of taking ~1 minute.
- **Clearer placing experience** — while dropping a spot / home / location, district fills and labels fade back so the basemap and existing pins stay readable.
- **Pins always on top** — the search pin now renders above the district color layer (no more pins hidden under a selected district's tint).

---

## 📖 About the project

Most trip planners are list-first — endless forms, dropdowns, and tables. **Vazhi flips that around.** The map *is* the app: the entire screen is an interactive Tamil Nadu map, and every action (adding a destination, picking your home, checking the distance to a temple) happens directly on it.

It was built to solve a real, everyday problem: planning weekend trips around Tamil Nadu when you have *multiple homes* (parents' place, in-laws, rental), care about *district-level filtering* (you don't want to see Madurai spots when you're planning a Coimbatore weekend), and want to *remember and review* the places you've already visited.

### What you can do with it

- 🗺️ **See all 38 TN districts** with clear colored borders, click to focus
- � **Search any place in Tamil Nadu** with a Google-Maps-style search bar — results are restricted to TN, and when a district is selected they're narrowed to *just that district*. Pick a result to fly there, drop a pin, and add it straight to your trip
- 📍 **Drop spots** anywhere on the map — temples, restaurants, hill stations, shopping
- 📝 **Plan each spot** with photos, dates, budget (₹), notes, packing list, and a per-place todo list
- 🏠 **Manage multiple homes** and pick one as "active" — all distances are measured from it
- 🧭 **Set your current location** four ways: place search, lat/lng input, click on the map, or "My GPS"
- 🚆 **Toggle South India railway stations** — when a district is selected, see every station in that district as a green dot
- 🔍 **Filter by district + category + transport** — borders are used for accurate point-in-polygon filtering
- 🫥 **Distraction-free placing** — while you're dropping a spot, home, or location, the district fills fade back so the roads and pins underneath stay clearly visible
- ⭐ **Review completed trips** with star ratings and a photo gallery
- 💾 **Export / import** your full trip as a JSON file (Merge or Replace)

### Why these tech choices

- **MapLibre GL** — open-source, no API keys, smooth 60 fps panning at any zoom.
- **Deck.gl** — GPU-accelerated icon and scatterplot layers, so thousands of stations render instantly.
- **Zustand** — single tiny store, no boilerplate, no providers.
- **Tailwind v4** — `@theme` and `@utility` make the glassmorphism UI a one-liner.
- **Local railway data** — no rate-limited API call; all 8,700 stations ship with the app.
- **Pre-simplified district polygons** — the TN district geometry is simplified at build time (8.45 MB → 0.38 MB, ~96% smaller) so the map loads in a fraction of the time with no visible quality loss.

---

## 🚀 Install on a new system

### Prerequisites

| Tool | Version | Why |
|---|---|---|
| **Node.js** | 18.18+ (20 LTS recommended) | Required by Next.js 15 |
| **npm** | 9+ (ships with Node) | Package manager |
| **Git** | any recent | To clone the repo |
| Browser | Chrome / Edge / Firefox / Safari (modern) | App runs in-browser |

Check what you have:

```bash
node -v   # should print v18.18 or newer
npm -v
git --version
```

If Node is missing, install it from <https://nodejs.org> (pick the LTS installer) or via a version manager:

- **Windows:** `winget install OpenJS.NodeJS.LTS`
- **macOS:** `brew install node@20`
- **Linux:** [NodeSource setup script](https://github.com/nodesource/distributions)

### Step-by-step

```bash
# 1. Clone the repo
git clone https://github.com/<your-username>/vazhi.git
cd vazhi

# 2. Install dependencies
#    React 19 is still RC, so legacy peer ranges are required
npm install --legacy-peer-deps

# 3. Start the dev server (Turbopack)
npm run dev
```

Open <http://localhost:3000> in your browser. You should see the Tamil Nadu map with five sample spots already dropped (Meenakshi Temple, Marina Beach, Ooty, etc.).

### Common install issues

| Problem | Fix |
|---|---|
| `ERESOLVE could not resolve` on `npm install` | You forgot `--legacy-peer-deps`. React 19 RC needs it. |
| `Error: Cannot find module 'next'` | `node_modules` is missing — re-run install. |
| Map is blank | Check the browser console for `[MapLibre]` warnings. Most often it's a network block on `tiles.openfreemap.org` (corporate proxy). |
| Geolocation never returns | The page must be served over **HTTPS** or from **localhost**. `http://192.168.x.x:3000` won't work — Chrome blocks it. |
| `railway_status: "error"` in console | Make sure `public/india_railway_stations.geojson` (~4 MB) is present. It ships with the repo. |

### Production build

```bash
npm run build       # compile
npm start           # serve the production build on :3000
```

### Other scripts

| Script | What it does |
|---|---|
| `npm run dev` | Next dev server with Turbopack (hot reload) |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (no emit, type check only) |

> **Maintenance script:** `node scripts/simplify-districts.mjs` regenerates the simplified `public/tn_districts.geojson` from the full-resolution source (`public/tn_districts.full.geojson`). Only needed if you replace the district source data.

---

## 📦 Tech stack

| Layer | Tech |
|---|---|
| Framework | Next.js 15 (App Router) + React 19 RC |
| Map engine | MapLibre GL 4 + Deck.gl 9 (`MapboxOverlay`, `IconLayer`, `ScatterplotLayer`) |
| State | Zustand 5 |
| Styling | Tailwind v4 beta (`@theme`, `@utility`) |
| Animations | Framer Motion 11, GSAP 3 |
| Dates / forms | react-day-picker 9, date-fns 4 |
| Icons | Lucide React |
| Validation | Zod 3 |
| Geocoding | Nominatim (OpenStreetMap) — bounded to TN bbox |

---

## 🗂️ Project structure

```
vazhi/
├─ public/
│  └─ india_railway_stations.geojson   # ~4 MB, ~8,700 stations
├─ src/
│  ├─ app/                  # Next.js App Router entry + globals.css
│  ├─ components/
│  │  ├─ map/               # MapShell, iconAtlas
│  │  └─ hud/               # Floating UI: filters, drawers, modals, DataIO, PlaceSearch
│  └─ lib/
│     ├─ store.ts           # Zustand store
│     ├─ types.ts           # Zod schemas
│     ├─ geo.ts             # Point-in-polygon helpers
│     ├─ geocode.ts         # Nominatim place search, bounded to Tamil Nadu
│     ├─ distance.ts        # Haversine
│     ├─ railway.ts         # Local stations loader
│     └─ mapStyle.ts        # Basemap style URL + label zoom rule
├─ scripts/
│  └─ simplify-districts.mjs  # One-off: shrink the district GeoJSON (Douglas–Peucker)
├─ package.json
└─ README.md
```

---

## 📤 Import / export format

Click the **Data** button in the top-left HUD to export. The file looks like this:

```json
{
  "version": 1,
  "exportedAt": "2026-05-25T12:34:56.000Z",
  "spots": [
    {
      "id": "1",
      "name": "Meenakshi Temple",
      "lng": 78.1198,
      "lat": 9.9195,
      "category": "temple",
      "transport": "car",
      "status": "pending",
      "packingList": [],
      "todoList": [],
      "gallery": []
    }
  ],
  "homes": [{ "id": "uuid", "name": "Home 1", "lng": 80.27, "lat": 13.08 }],
  "activeHomeId": "uuid",
  "currentLocation": { "lng": 80.27, "lat": 13.08, "label": "My GPS" }
}
```

- **Merge** (default, safe): adds new entries without touching existing ones (dedup by `id`).
- **Replace**: wipes current data and loads the file. Asks for confirmation.
- Records are validated one by one. A spot or home with an unknown `category`/`transport`, coordinates outside the map, or a missing `id` is skipped and counted in the confirmation toast; the rest of the file still loads.

---

## 🌐 Data sources & credits

- **District polygons** — [`datta07/INDIAN-SHAPEFILES`](https://github.com/datta07/INDIAN-SHAPEFILES) (38 TN districts)
- **Railway stations** — Bundled GeoJSON, filtered to South India (TN, KL, KA, AP, TG, PY, GA)
- **Basemap** — [OpenFreeMap](https://openfreemap.org) Positron style: vector tiles in the [OpenMapTiles](https://www.openmaptiles.org/) schema, data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. No API key, no usage limits.
- **Geocoding** — [Nominatim](https://nominatim.org), bounded to Tamil Nadu

---

## ⚠️ Notes & caveats

- React 19 is still RC — `--legacy-peer-deps` is required.
- Your trip is saved in the browser's **localStorage** (key `vazhi-trip`) and restored on reload. Photos are downscaled to 1280 px JPEGs before saving; if storage still fills up (browsers allow roughly 5 MB), the app tells you instead of silently dropping the change. Clearing site data wipes it, so **Export** now and then.
- Nominatim is rate-limited (~1 req/sec). For heavy use, host your own or proxy via Mapbox.
- Geolocation requires **HTTPS** or `localhost`.

---

## 📄 License

MIT — fork it, ship it, make it yours.
