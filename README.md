# Vazhi · வழி

A map-first trip planner for Tamil Nadu. Save the places you want to see, plan each visit, see how far each one is from home, and keep a record of the ones you have been to.

*Vazhi* (வழி) is Tamil for "the way".

Built with Next.js 15, React 19, MapLibre GL, deck.gl, Tailwind CSS 4, Zustand and TypeScript.

## What it does

- **A map of the whole state.** All 38 districts, drawn and labelled. Click one to narrow the map, the list and the search to it.
- **Places.** Add a place by clicking the map or by searching for it. Each one has a category (temple, food, hills, shopping), how you will get there, a date, who you are going with, a budget, notes, a packing list, a to-do list and a photo.
- **A list beside the map.** Places still to visit come first, soonest date on top, then the ones you have visited. Hovering a row picks out its pin; clicking it opens the place.
- **Search.** Finds places inside Tamil Nadu as you type (or inside the selected district). Press `/` to jump to it, Enter to see a result on the map, Ctrl + Enter to add it.
- **Filters.** By category, by transport and by visited or not. The category filters are also the map's legend.
- **Distances.** Set where you are (search, coordinates, a click on the map, or GPS) and save one or more homes. Every place shows its straight-line distance from you, or from the home you select.
- **Railway stations.** With a district selected and Train switched on, its stations appear on the map.
- **Reviews.** Mark a place as visited and give it a rating, a few words and photos.
- **Backup.** Save the trip to a JSON file and load it again, added to or in place of the current trip. Deletes and imports can be undone.
- **Phones.** Under 1024 px the panel becomes a drawer, the search moves onto the map and an open place is a bottom sheet.

The trip is stored in the browser (localStorage). There is no account and no server.

## Getting started

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. On a first visit the map shows five sample places.

For a production build:

```bash
npm run build
npm start
```

### Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server (Turbopack) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no output |
| `npm run data:districts` | Rebuild `public/tn_districts.geojson` from the full-resolution source |
| `npm run data:stations` | Rebuild `public/tn_railway_stations.json` from the all-India source |

### If something goes wrong

| Problem | Likely cause |
|---|---|
| The map is blank | `tiles.openfreemap.org` is blocked (a corporate proxy, usually). The browser console shows `[MapLibre]` warnings. |
| Search finds nothing | `photon.komoot.io` is unreachable. The app falls back to Nominatim; if both are blocked, search stays empty. |
| GPS does nothing | Browsers only share a location with pages on HTTPS or `localhost`. `http://192.168.x.x:3000` will not work. |

## How it is built

| Layer | Used |
|---|---|
| Framework | Next.js 15 (App Router), React 19 |
| Map | MapLibre GL 5 for the basemap, deck.gl 9 for districts, pins and stations |
| State | Zustand 5, persisted to localStorage |
| Styling | Tailwind CSS 4, with a small set of component classes in `globals.css` |
| Type | Figtree (interface) and Fraunces (names and titles), self-hosted through Fontsource |
| Icons | Lucide |
| Dates | react-day-picker 9, date-fns 4 |
| Validation | Zod 4 |
| Motion | Framer Motion 11 |

### Project structure

```
vazhi/
├─ data/                       # Source data, not served
│  ├─ tn_districts.full.geojson
│  └─ india_railway_stations.geojson
├─ public/                     # Generated from data/ by the scripts below
│  ├─ tn_districts.geojson     # 38 districts, simplified (about 0.4 MB)
│  └─ tn_railway_stations.json # 536 stations, tagged with their district
├─ scripts/
│  ├─ simplify-districts.mjs
│  └─ build-stations.mjs
└─ src/
   ├─ app/                     # Layout, page, globals.css, icon
   ├─ components/
   │  ├─ AppShell.tsx          # Side panel beside the map; drawer and sheet on phones
   │  ├─ Brand.tsx
   │  ├─ TripPersistence.tsx   # Restores the saved trip, shows storage notices
   │  ├─ map/                  # MapShell (map, layers, markers), iconAtlas (pins)
   │  └─ hud/                  # Everything in the panel: search, filters, list,
   │                           # place editor, review, location, homes, backup
   └─ lib/
      ├─ store.ts              # The trip: state, actions, persistence
      ├─ types.ts              # Zod schemas and shared constants
      ├─ catalog.ts            # Category and transport labels, colours, icons
      ├─ spotFilter.ts         # One filter for both the map and the list
      ├─ geo.ts                # Point-in-polygon, label anchors, bounding boxes
      ├─ labels.ts             # Which district names fit at a given zoom
      ├─ geocode.ts            # Place search (Photon, Nominatim as fallback)
      ├─ mapStyle.ts           # Basemap style, tints and label rules
      └─ …                     # Distance, images, ids, hooks, storage adapter
```

### Design

The interface is deliberately quiet: warm paper panels, near-black ink and a single accent (a kumkum red). Colour otherwise belongs to the map. Each category has one colour and one glyph, and the pin, the legend, the list and the editor all take them from `src/lib/catalog.ts`. A pin is filled while a place is still to visit and hollow with a tick once it has been visited.

The colours and the component classes (`.btn`, `.field`, `.chip`, `.panel` and so on) live in `src/app/globals.css`.

## Backup file format

**Backup → Save to a file** writes a file like this:

```json
{
  "version": 1,
  "exportedAt": "2026-12-25T12:34:56.000Z",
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
  "currentLocation": { "lng": 80.27, "lat": 13.08, "label": "Chennai" }
}
```

When loading a file:

- **Add to my trip** adds the places and homes you do not have yet (matched by `id`). Nothing is removed.
- **Replace my trip** swaps the whole trip for the file.
- Either one can be undone from the notice that follows.
- Records are checked one by one. A place or home with an unknown `category` or `transport`, coordinates off the map, or no `id` is skipped and counted in the notice; the rest of the file still loads.

## Data and credits

- **District boundaries:** [datta07/INDIAN-SHAPEFILES](https://github.com/datta07/INDIAN-SHAPEFILES), simplified by `scripts/simplify-districts.mjs`.
- **Railway stations:** an all-India station list, reduced by `scripts/build-stations.mjs` to the stations inside a Tamil Nadu district.
- **Basemap:** [OpenFreeMap](https://openfreemap.org) Positron style, vector tiles in the [OpenMapTiles](https://www.openmaptiles.org/) schema, data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. No API key.
- **Place search:** [Photon](https://photon.komoot.io) by Komoot, with [Nominatim](https://nominatim.org) as a fallback. Both use OpenStreetMap data.
- **Icons:** [Lucide](https://lucide.dev). **Type:** [Figtree](https://fonts.google.com/specimen/Figtree) and [Fraunces](https://fonts.google.com/specimen/Fraunces), both under the SIL Open Font License.

## Good to know

- Distances are straight lines, not routes. The app does not plan a route between places.
- The trip lives in this browser only (localStorage key `vazhi-trip`). Clearing site data removes it, so save a backup file now and then. Photos are scaled down to 1280 px JPEGs before they are stored; if storage still fills up (browsers allow about 5 MB), the app says so instead of dropping the change.
- The public search services are shared and free. They are fine for personal use; for anything heavier, run your own Photon instance.

## License

MIT
