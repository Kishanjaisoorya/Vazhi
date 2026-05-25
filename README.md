# Vazhi · வழி

> **A map-first trip planner for Tamil Nadu** — drop spots, plan routes, track distances from home, filter by district and transport, and review every journey with photos and ratings.

Built with **Next.js 15 (App Router) · React 19 · MapLibre GL · Deck.gl 9 · Tailwind v4 · Framer Motion · Zustand · TypeScript**.

---

## 📖 About the project

Most trip planners are list-first — endless forms, dropdowns, and tables. **Vazhi flips that around.** The map *is* the app: the entire screen is an interactive Tamil Nadu map, and every action (adding a destination, picking your home, checking the distance to a temple) happens directly on it.

It was built to solve a real, everyday problem: planning weekend trips around Tamil Nadu when you have *multiple homes* (parents' place, in-laws, rental), care about *district-level filtering* (you don't want to see Madurai spots when you're planning a Coimbatore weekend), and want to *remember and review* the places you've already visited.

### What you can do with it

- 🗺️ **See all 38 TN districts** with clear colored borders, click to focus
- 📍 **Drop spots** anywhere on the map — temples, restaurants, hill stations, shopping
- 📝 **Plan each spot** with photos, dates, budget (₹), notes, packing list, and a per-place todo list
- 🏠 **Manage multiple homes** and pick one as "active" — all distances are measured from it
- 🧭 **Set your current location** four ways: place search, lat/lng input, click on the map, or "My GPS"
- 🚆 **Toggle South India railway stations** — when a district is selected, see every station in that district as a green dot
- 🔍 **Filter by district + category + transport** — borders are used for accurate point-in-polygon filtering
- ⭐ **Review completed trips** with star ratings and a photo gallery
- 💾 **Export / import** your full trip as a JSON file (Merge or Replace)

### Why these tech choices

- **MapLibre GL** — open-source, no API keys, smooth 60 fps panning at any zoom.
- **Deck.gl** — GPU-accelerated icon and scatterplot layers, so thousands of stations render instantly.
- **Zustand** — single tiny store, no boilerplate, no providers.
- **Tailwind v4** — `@theme` and `@utility` make the glassmorphism UI a one-liner.
- **Local railway data** — no rate-limited API call; all 8,700 stations ship with the app.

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
| Map is blank | Check the browser console for `[MapLibre]` and `[Districts]` logs. Most often it's a network block on `tile.openstreetmap.org` (corporate proxy). |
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
│  │  └─ hud/               # Floating UI: filters, drawers, modals, DataIO
│  └─ lib/
│     ├─ store.ts           # Zustand store
│     ├─ types.ts           # Zod schemas
│     ├─ geo.ts             # Point-in-polygon helpers
│     ├─ distance.ts        # Haversine
│     ├─ railway.ts         # Local stations loader
│     └─ mapStyle.ts        # MapLibre style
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

---

## 🌐 Data sources & credits

- **District polygons** — [`datta07/INDIAN-SHAPEFILES`](https://github.com/datta07/INDIAN-SHAPEFILES) (38 TN districts)
- **Railway stations** — Bundled GeoJSON, filtered to South India (TN, KL, KA, AP, TG, PY, GA)
- **Basemap tiles** — [OpenStreetMap](https://www.openstreetmap.org) (raster, no API key)
- **Geocoding** — [Nominatim](https://nominatim.org), bounded to Tamil Nadu

---

## ⚠️ Notes & caveats

- React 19 is still RC — `--legacy-peer-deps` is required.
- State is **in-memory only** (no localStorage). Use the **Export** button before closing the tab to save your trip — then re-import next time.
- Nominatim is rate-limited (~1 req/sec). For heavy use, host your own or proxy via Mapbox.
- Geolocation requires **HTTPS** or `localhost`.

---

## 📄 License

MIT — fork it, ship it, make it yours.
