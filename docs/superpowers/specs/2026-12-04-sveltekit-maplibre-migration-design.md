# Minu15: migration to SvelteKit + MapLibre GL — design

Date: 2026-12-04 · Branch base: `redesign-ui`

## Intent

Minu15 shows what is reachable in 5–30 minutes (walk, bike, car) from any point in Portugal, counts the OSM services inside that area and scores the place 0–100. It is a **course project that will be demoed**; all three tools must work in the demo. The migration replaces PHP + jQuery + Leaflet with one SvelteKit (TypeScript) app on MapLibre GL, keeping PostGIS (osm2pgsql tables) as the data layer, so the app is typed end to end, renders POIs on the GPU, and matches the new visual design.

## Goals

- One SvelteKit app (`adapter-node`): pre-rendered landing page + three tool routes + `+server.ts` API routes.
- MapLibre via `svelte-maplibre` with a vector basemap styled to the palette (bg `#f7f9fa`, ink `#1f3038`, action `#0d7480`, Geist).
- One shared typed module for POI types, OSM tag filters, default weights, labels and both score formulas.
- Same UX as today, new visual design, Portuguese copy unchanged.
- Fresh clone → documented setup → running app, via `docker compose`.

## Non-goals

- Side-by-side PHP/SvelteKit behind a reverse proxy (it's a demo; a branch is enough).
- Vector tiles for POIs (Martin / ST_AsMVT), whole-country POI browsing.
- Redis or any new cache service; the admin cache page.
- Offline basemap (PMTiles) — possible later, not now.
- Rate limiting, CI, production hosting/HTTPS.

## Anti-goals

- Any new paid service, or any API key reaching the browser.
- Regressing a feature the PHP version demos today.
- Leaving the app runnable only on the author's machine.

## Constraints

- Portugal only; Portuguese UI.
- External services stay free: OpenRouteService (key on server; current URL `https://api.heigit.org/openrouteservice`), Photon (`photon.komoot.io`, place search/autocomplete, bbox limited to Portugal), GeoAPI.pt, OpenFreeMap.
- Data: Geofabrik `portugal-latest.osm.pbf` imported with osm2pgsql and `scripts/common/default.style` into `planet_osm_point` / `planet_osm_polygon` (EPSG:3857).

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | `svelte-maplibre` components; logic in server routes; grid scoring in SQL | One more dependency; occasionally reach for the raw `map` instance | **Chosen** — least code; reactivity syncs layers to data |
| B | Raw MapLibre behind one hand-written `Map.svelte` | No wrapper dep, but ~300 more lines of imperative add/remove/sync, same style as today's `map.js` | Rejected |
| C | Ideal-finder grid scored in the browser | Ships tens of thousands of points to the client, blocks main thread on a demo laptop | Rejected |
| — | Static frontend + separate API | Two deploys + CORS, no benefit for a demo | Dropped |

Also decided (user chose "course project / demo", which picks the simpler option in each row):
- **Migration:** full rewrite on a new branch off `redesign-ui`; PHP remains until parity, then is deleted in the final slice.
- **Basemap:** OpenFreeMap vector tiles, custom style JSON in the repo.
- **POIs:** GeoJSON per request, clustered GeoJSON source.
- **Cache:** `api_cache` table in the same PostGIS DB + HTTP `Cache-Control` on GeoAPI routes.
- **Admin page:** dropped; `npm run cache:clear` instead.
- **Deploy:** `docker compose up` (PostGIS + Node app).
- **Tests:** Vitest on the shared module and validation; one Playwright happy path per tool.

## Architecture

```
src/lib/poi.ts                 shared: types, categories, tags, weights, labels, scores
src/lib/server/db.ts           postgres client, poi SQL builder, area helpers
src/lib/server/cache.ts        api_cache get/set with stale fallback
src/lib/server/validate.ts     lat/lng, polygon GeoJSON, enums (ported from common.php)
src/lib/map/style.json         OpenFreeMap-based style in the project palette
src/routes/+page.svelte        landing (prerender = true)
src/routes/mapa/               interactive map
src/routes/localizador/        ideal location finder
src/routes/censos/             census explorer (map + sidebar)
src/routes/censos/[tipo]/[id]/ full census report (shareable URL)
src/routes/api/isocrona        ← proxy_ors.php
src/routes/api/pesquisa        ← proxy_nominatim.php (now Photon)
src/routes/api/geoapi/[...p]   ← geoapi_proxy.php + fetch_location_data.php
src/routes/api/pois            ← fetch_pois.php
src/routes/api/estatisticas    ← fetch_statistics.php
src/routes/api/localizador     ← fetch_ideal_locations.php
scripts/                       import + db init + cache:clear (Node, cross-platform)
docker-compose.yml, Dockerfile, .env.example, README.md
```

Env (`$env/static/private` or `$env/dynamic/private`): `DATABASE_URL`, `ORS_API_URL`, `ORS_API_KEY`, `GEOAPI_URL`. Nothing else.

### Shared module `src/lib/poi.ts`

- **The 22 checkboxes the PHP map shows today, in 6 categories, with the police duplicate merged → 21 types** (user decision: "22 + fix"). Today `police` and `police_stations` are two checkboxes for the same tag (`amenity='police'`); they become one type `police`.
  - saúde: hospitals, health_centers, pharmacies, dentists
  - educação: schools, universities, kindergartens, libraries
  - comércio: supermarkets, malls, restaurants, atms
  - segurança: police, fire_stations, civil_protection
  - administração: city_halls, post_offices
  - lazer: museums, theaters, sports, parks
- Dropped from the code: `bus_stops`, `train_stations`, `subway_stations`, `parking`, `parish_councils` (defined in `common.php`, never exposed in the UI). Both tools offer the same 21 types.
- Each type: `id`, `category`, Portuguese `label`, icon/colour, `defaultWeight`, and its OSM filter as **data** (column → allowed values, plus the two compound rules: `parish_councils` = townhall with admin_level 9/10; `malls` = `shop=mall` OR `amenity=marketplace`). The server builds parameter-safe SQL from this; the client never sends SQL fragments, only type ids validated against the list.
- `accessibilityScore(counts, selectedTypes, weights, minutes)` — port of `map.js` `calculateAccessibilityScore` **with two fixes** (user decision; scores will differ slightly from the PHP version and tests assert the corrected formula, not old outputs): diversity bonus divides by the **6** categories that exist (was 7, capping the bonus at 17/20), and police counts once with its own weight (today only `police_stations` had a weight, so the `police` checkbox never scored). Formula: per selected type `weight × min(count,3)` over `weight × 3` → ×80, + diversity bonus `(categoriesPresent/6)×20`, × time factor (`<15`: up to +30%, `>15`: up to −20%, linear), clamp 0–100, ×0.8 if essential services missing (health ∧ food ∧ education). `scoreLabel(score)` keeps the ten Portuguese labels.
- `idealCellScore(nearestDistances, importances, maxDistance)` — port of the PHP linear decay: per type `importance×25 × (maxD−d)/maxD` (0 if none within maxD), normalised to 0–100.
- Mode speeds (m/min): walk 80, bike 250, car 500.

### Map tool `/mapa`

Search (Photon via `/api/pesquisa`, debounced autocomplete, cached — **my call**: Nominatim's usage policy forbids autocomplete on its public server) or click → isochrone from ORS via `/api/isocrona` (profile + seconds, clamped 60–3600, coords rounded to 5 dp for cache keys) → fill/line layer; on ORS failure, fall back to a circle of `speed × minutes` and say so. Then `/api/pois` (GeoJSON FeatureCollection, clustered source, per-type colour, popups with name + "Direções" link) and `/api/estatisticas` (area km² via geography + counts). Score panel uses `accessibilityScore`. Weights panel keeps localStorage keys `weight-<type>`. Municipality/parish info for the clicked point via `/api/geoapi`.

### Ideal finder `/localizador`

Inputs: needed types with importance 1–5, mode, time, start location. Output: native MapLibre heatmap layer + top-5 list with per-type breakdown, flyTo on click. Distance stays **straight-line** (ORS per grid cell would be thousands of calls); the UI states it is an estimate. Grid scoring runs **in one PostGIS query**: `generate_series` grid over ~20 km around the point (resolution 10–150, default 75), per cell and type a KNN `LATERAL … ORDER BY way <-> cell LIMIT 1`, true distance via `ST_DistanceSphere` / geography (3857 distances are ~1.3× inflated at Portugal's latitude), final scoring via the same formula as `idealCellScore` (SQL and TS must agree — a test feeds the same fixture to both). Target: < 3 s for 75×75 × 5 types on the demo machine; if missed, the builder may lower the default resolution.

### Census `/censos`

One route replaces `location.php` + `location_data.php`. Selection by distrito → município → freguesia lists, or map click (GPS lookup). Sidebar: summary stats + mini charts. Full report at `/censos/[tipo]/[id]` (`tipo` ∈ distrito, municipio, freguesia, gps; freguesia also needs `?municipio=`), server-loaded, sections: Dados Demográficos (género, idade), Características da Habitação (tipo de residência, regime de propriedade), Características dos Edifícios (idade, altura), Comparação Censos 2011–2021, Dados Administrativos. Parish/municipality boundary drawn on the map. Chart.js, loaded only here. The 2011 normalisation (`normalizeCensus2011`) and `formatDemographicData` logic are ported to TS. Dropped: guided tutorial, click animations, basemap style switcher (all tools).

### Cache

Table `api_cache(key text primary key, value jsonb, expires_at timestamptz)`. Keys as today (ORS by profile+coords+range, Nominatim by term+limit, GeoAPI by URL). TTL 30 days. On upstream failure return the stale row if any (current GeoAPI behaviour). Created by the DB init script. `npm run cache:clear` truncates it.

### Landing page

`index.html` + `assets/` + `css/theme.css` move into the app: assets to `static/`, markup to `src/routes/+page.svelte` with `prerender = true`; links change from `app.php` / `ideal_finder.php` / `location.php` to `/mapa` / `/localizador` / `/censos`. Its `assets/` JS kit stays as-is (loaded as static modules), not rewritten in Svelte.

### Data & setup

`docker-compose.yml`: `postgis/postgis` + app. `npm run db:init` (extensions postgis + hstore, indexes from `init_database.php`, `api_cache`), `npm run osm:import` (download Geofabrik PBF if missing, run osm2pgsql with `default.style` inside a container so Windows and Linux use one path — **my call**: there is no official osm2pgsql image, so a small compose service installs it from Debian apt and runs against the `db` service). Scheduled updates: documented command, no scheduler. README covers: prerequisites, `.env`, compose up, import, dev server, tests.

## Slices and "done"

Each slice is merged only when its "done" holds.

1. **Foundation** — SvelteKit + TS scaffold, compose, env, `db:init`, `osm:import`, `poi.ts` with Vitest (tag mapping, both scores vs. values computed from the PHP/JS originals, validation), landing page pre-rendered at `/`, styled basemap renders. *Done:* fresh clone + README steps → landing at `/`, empty styled map renders, `npm test` green.
2. **Map tool** — all `/mapa` behaviour above + its API routes + cache table. *Done:* Playwright: click Lisbon point → isochrone drawn → POI counts shown → score shown; ORS-failure fallback verified by hand.
3. **Ideal finder** — `/localizador` + SQL grid. *Done:* Playwright: pick 3 types → heatmap + 5 results; SQL/TS score parity test green; < 3 s on demo machine.
4. **Census** — `/censos` + report route. *Done:* Playwright: pick a freguesia → boundary + summary → open report with 2011–2021 comparison.
5. **Cut-over** — delete PHP, `js/`, `config/*.php`, old scripts and `cache/`; README final. *Done:* repo has no PHP; all tests green; demo walkthrough of all three tools on a fresh clone.

## Calls made during write-up (not user decisions)

- Photon instead of Nominatim for search (usage policy).
- Map labels keep OpenFreeMap's Noto glyphs (Geist glyph PBFs aren't served); all UI text is Geist.
- osm2pgsql runs in a Debian-based compose service.
- `css/theme.css` and `assets/` are **copied** into the app in slice 1 and the originals deleted only at cut-over, so the PHP pages keep working until then.
- Ideal-finder KNN uses `ST_PointOnSurface` for polygon POIs, matching today's `poi_union_sql`.

## Left to the builder

- Component breakdown inside each route, store/rune structure.
- Exact style JSON tweaks for the palette; POI icons vs. coloured circles.
- `postgres` connection pooling settings; `$env/static` vs `$env/dynamic`.
- Playwright strategy for external APIs (live calls vs. recorded fixtures) — prefer fixtures so tests run without an ORS key.
- Whether to use `svelte-maplibre`'s `HeatmapLayer` or raw layer spec where the wrapper falls short.
