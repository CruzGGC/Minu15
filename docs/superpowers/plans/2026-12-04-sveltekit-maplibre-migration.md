# Minu15 SvelteKit + MapLibre Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the PHP + jQuery + Leaflet app with one SvelteKit (TypeScript) app on MapLibre GL, keeping PostGIS/osm2pgsql as the data layer, shipped in five slices.

**Architecture:** One SvelteKit app (`adapter-node`) at the repo root, next to the PHP files until the cut-over. Shared domain logic lives in `src/lib/poi.ts` (types, filters, weights, scores) and `src/lib/geo.ts`; server code in `src/lib/server/*` (postgres client, SQL, cache, validation, upstream clients); API in `src/routes/api/*/+server.ts`; maps via `svelte-maplibre`. PostGIS + app run with `docker compose`.

**Tech Stack:** Node 22 LTS, SvelteKit 2, Svelte 5 (runes), TypeScript, `@sveltejs/adapter-node`, `svelte-maplibre` + `maplibre-gl` 5, `postgres` (porsager) 3, Chart.js 4, Vitest, Playwright, Docker (`postgis/postgis:17-3.5`).

**Spec:** `docs/superpowers/specs/2026-12-04-sveltekit-maplibre-migration-design.md`

## Global Constraints

- Portugal only; all UI copy in Portuguese, copied from the PHP pages where it exists.
- No new paid services. External: ORS (`ORS_API_URL` default `https://api.heigit.org/openrouteservice`), Photon (`https://photon.komoot.io/api/`), GeoAPI.pt (`GEOAPI_URL` default `https://json.geoapi.pt`), OpenFreeMap tiles.
- Server env only, read with `$env/dynamic/private` (runtime env in Docker): `DATABASE_URL`, `ORS_API_URL`, `ORS_API_KEY`, `GEOAPI_URL`. No key ever reaches the browser.
- Palette: bg `#f7f9fa`, ink `#1f3038`, action `#0d7480`; UI font Geist; map labels keep OpenFreeMap's Noto glyphs.
- 21 POI types in 6 categories (list in Task 2); police counted once.
- Cache TTL 30 days; on upstream failure serve stale cache if present.
- PHP files keep working until Task 11; `css/theme.css` and `assets/` are copied, not moved.
- Commit messages in Portuguese, no attribution lines. **Prerequisite:** git `user.name`/`user.email` must be set on this machine (they are not today); the staged spec goes into the first commit.
- Work on branch `sveltekit` created from `redesign-ui`.

## Review Focus

1. **Click in the sea or outside Portugal** — ORS errors or returns nothing; expect a Portuguese message, the circle fallback, counts of 0 and score 0, never a stuck spinner. Pinned in Task 5 (`isocrona` maps ORS 4xx/5xx to 502 + message) and Task 6 (e2e fallback test).
2. **Malformed or oversized area from the client** (not GeoJSON, Point, > 2 MB, coords out of range) — expect 400 with the PHP's Portuguese message, no SQL error leak. Pinned in Task 5 (`validate.test.ts`).
3. **GeoAPI.pt down** — expect stale cached data if any, else a Portuguese error in the census sidebar. Pinned in Task 3 (`cache.test.ts` stale fallback).
4. **Place names with accents, apostrophes, spaces, slashes** ("União das freguesias de Lisboa e Sé", "Vila Real de Santo António", "Ponte de Lima") — expect correct encoding of each path segment and rejection of `..`. Pinned in Task 9 (`geoapi.test.ts`).
5. **Corrupt localStorage weights** ("abc", "0", "99", missing) — expect fall back to default, clamp to 1–10. Pinned in Task 2 (`parseWeights` test).

---

## File Structure

```
package.json, svelte.config.js, vite.config.ts, tsconfig.json, playwright.config.ts
Dockerfile, docker-compose.yml, .env.example, .dockerignore
db/init.sql                         extensions, indexes, api_cache
docker/osm2pgsql.Dockerfile         debian + osm2pgsql
scripts/default.style               copied from scripts/common/default.style
scripts/osm-import.mjs              download PBF if missing, run osm service
scripts/cache-clear.mjs             TRUNCATE api_cache
src/app.html, src/app.css           theme tokens (from css/theme.css)
src/lib/poi.ts                      POI types, filters, weights, scores, labels
src/lib/geo.ts                      circlePolygon, mode speeds
src/lib/census.ts                   normalizeCensus2011, summary helpers
src/lib/map/style.json              OpenFreeMap positron recoloured
src/lib/map/BaseMap.svelte          MapLibre with our style, Portugal bounds
src/lib/server/db.ts                postgres client, poisInArea, statsInArea, nearestDistances
src/lib/server/cache.ts             cached()
src/lib/server/validate.ts          request parsing / validation
src/lib/server/geoapi.ts            GeoAPI client (cached)
src/routes/+page.svelte (+page.ts prerender)    landing
src/routes/mapa/+page.svelte (+ components in src/routes/mapa/*.svelte)
src/routes/localizador/+page.svelte (+ components)
src/routes/censos/+page.svelte, src/routes/censos/[tipo]/[id]/+page.server.ts, +page.svelte
src/routes/api/{isocrona,pesquisa,pois,estatisticas,localizador}/+server.ts
src/routes/api/geoapi/[...path]/+server.ts
static/assets/**, static/favicon.ico            copied from assets/
tests/unit/*.test.ts, tests/db/*.db.test.ts, tests/e2e/*.spec.ts
tests/fixtures/seed.sql, tests/fixtures/*.json
```

---

## Slice 1 — Foundation

### Task 1: Scaffold, Docker, env

**Files:**
- Create: `package.json`, `svelte.config.js`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `src/app.html`, `src/app.css`, `src/routes/+page.svelte` (placeholder), `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.env.example`, `db/init.sql`, `docker/osm2pgsql.Dockerfile`, `scripts/default.style`, `scripts/osm-import.mjs`, `scripts/cache-clear.mjs`
- Modify: `.gitignore` (add `node_modules/`, `.svelte-kit/`, `build/`, `.env`, `test-results/`)

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `check`, `test` (Vitest unit, `tests/unit`), `test:db` (Vitest `tests/db`, needs `DATABASE_URL`), `test:e2e` (Playwright), `db:init`, `osm:import`, `cache:clear`. Compose services `db` (port 5432, volume `pgdata`, mounts `db/init.sql` into `/docker-entrypoint-initdb.d/`), `app` (port 3000), `osm` (profile `tools`).
- Produces: table `api_cache(key text primary key, value jsonb not null, expires_at timestamptz not null)`.

- [ ] **Step 1:** `git switch -c sveltekit`; `npx sv create .` (minimal template, TypeScript, Vitest, Playwright, no other add-ons) — keep existing files. Install `@sveltejs/adapter-node`, `postgres`, `svelte-maplibre`, `maplibre-gl`, `chart.js`. Set `adapter-node` in `svelte.config.js`.
- [ ] **Step 2:** Write `db/init.sql`: `CREATE EXTENSION IF NOT EXISTS postgis; ... hstore;` the `api_cache` table; the three btree indexes from `scripts/common/init_database.php:127-129` wrapped in `DO $$ ... $$` guards that skip when `planet_osm_point` doesn't exist yet. `npm run db:init` = `docker compose exec -T db psql -U postgres -d minu15 -f /docker-entrypoint-initdb.d/init.sql` (idempotent; rerun after import to create indexes).
- [ ] **Step 3:** `docker/osm2pgsql.Dockerfile`: `debian:bookworm-slim` + `apt-get install -y osm2pgsql`. Compose `osm` service runs `osm2pgsql -c -d minu15 -U postgres -H db -S /style/default.style --slim --drop /data/portugal-latest.osm.pbf` with `PGPASSWORD` from env. `scripts/osm-import.mjs` downloads `https://download.geofabrik.de/europe/portugal-latest.osm.pbf` to `data/geofabrik/` if missing (stream to file, print progress), then `docker compose --profile tools run --rm osm`, then runs `db:init`.
- [ ] **Step 4:** `.env.example`: `DATABASE_URL=postgres://postgres:postgres@localhost:5432/minu15`, `ORS_API_URL=https://api.heigit.org/openrouteservice`, `ORS_API_KEY=`, `GEOAPI_URL=https://json.geoapi.pt`, `POSTGRES_PASSWORD=postgres`. `Dockerfile`: multi-stage node:22-slim, `npm ci && npm run build`, run `node build` on port 3000.
- [ ] **Step 5:** `src/app.css` = tokens and base rules from `css/theme.css`; Geist via Google Fonts link in `app.html`; `<html lang="pt">`.
- [ ] **Step 6: Verify:** `docker compose up -d db` → `npm run db:init` exits 0; `npm run check` 0 errors; `npm run dev` serves placeholder at `/`; `docker compose build app` succeeds.
- [ ] **Step 7: Commit** — `git add -A` (includes the staged spec) → `"Base SvelteKit, Docker e scripts de dados"`.

### Task 2: Shared domain module

**Files:**
- Create: `src/lib/poi.ts`, `src/lib/geo.ts`
- Test: `tests/unit/poi.test.ts`, `tests/unit/geo.test.ts`

**Interfaces:**
- Produces (`poi.ts`):
  - `type CategoryId = 'saude'|'educacao'|'comercio'|'seguranca'|'administracao'|'lazer'`
  - `type PoiTypeId` = union of the 21 ids below
  - `type OsmColumn = 'amenity'|'shop'|'leisure'|'tourism'|'office'`
  - `interface PoiType { id: PoiTypeId; category: CategoryId; label: string; color: string; defaultWeight: number; filter: Array<{ column: OsmColumn; values: string[] }> }` — filter entries are OR-ed.
  - `POI_TYPES: readonly PoiType[]`, `POI_TYPE_IDS: readonly PoiTypeId[]`, `CATEGORIES: readonly { id: CategoryId; label: string }[]`, `isPoiTypeId(x: unknown): x is PoiTypeId`
  - `parseWeights(raw: Partial<Record<PoiTypeId, string | null>>): Record<PoiTypeId, number>`
  - `accessibilityScore(counts: Partial<Record<PoiTypeId, number>>, selected: readonly PoiTypeId[], weights: Record<PoiTypeId, number>, minutes: number): { score: number; poiCount: number; categories: number; hasEssentialServices: boolean }`
  - `scoreLabel(score: number): string`
  - `idealCellScore(nearest: Partial<Record<PoiTypeId, number | null>>, importance: Partial<Record<PoiTypeId, number>>, maxDistance: number): { total: number; details: Array<{ type: PoiTypeId; score: number; maxScore: number; distance: number | null }> }`
- Produces (`geo.ts`): `type Mode = 'foot-walking'|'cycling-regular'|'driving-car'`; `SPEED_M_PER_MIN: Record<Mode, number>` = `{ 'foot-walking': 80, 'cycling-regular': 250, 'driving-car': 500 }`; `circlePolygon(lat: number, lng: number, meters: number, steps = 64): GeoJSON.Polygon`; `PORTUGAL_BBOX = [-31.6, 32.3, -6.1, 42.2] as const` (west, south, east, north; includes Azores and Madeira).

Type table (id · category · label from `app.php:72-140` · defaultWeight · filter):

| id | cat | weight | filter |
|---|---|---|---|
| hospitals | saude | 10 | amenity: hospital |
| health_centers | saude | 8 | amenity: clinic, doctors |
| pharmacies | saude | 7 | amenity: pharmacy |
| dentists | saude | 5 | amenity: dentist |
| schools | educacao | 9 | amenity: school |
| universities | educacao | 6 | amenity: university, college |
| kindergartens | educacao | 7 | amenity: kindergarten, childcare |
| libraries | educacao | 5 | amenity: library |
| supermarkets | comercio | 10 | shop: supermarket, convenience, grocery |
| malls | comercio | 6 | shop: mall · amenity: marketplace |
| restaurants | comercio | 7 | amenity: restaurant, cafe, bar, fast_food |
| atms | comercio | 6 | amenity: atm, bank |
| police | seguranca | 8 | amenity: police |
| fire_stations | seguranca | 7 | amenity: fire_station |
| civil_protection | seguranca | 5 | office: government · amenity: public_building, rescue_station, ambulance_station, emergency_service |
| city_halls | administracao | 4 | amenity: townhall |
| post_offices | administracao | 5 | amenity: post_office |
| museums | lazer | 3 | tourism: museum · amenity: arts_centre |
| theaters | lazer | 3 | amenity: theatre, cinema |
| sports | lazer | 6 | leisure: sports_centre, stadium, pitch, swimming_pool, fitness_centre, fitness_station |
| parks | lazer | 8 | leisure: park, garden, playground |

Category labels: Saúde, Educação, Comércio e Serviços, Segurança e Emergência, Administração Pública, Cultura e Lazer. Colours: pick 6 category hues that read on `#f7f9fa`; types share their category hue.

- [ ] **Step 1: Write failing tests** in `tests/unit/poi.test.ts` (`ALL = POI_TYPE_IDS`, `W = parseWeights({})`, `C = { hospitals: 1, pharmacies: 5, supermarkets: 2, schools: 3, parks: 1 }`):
  - `has 21 types in 6 categories` — `POI_TYPES.length === 21`, `new Set(POI_TYPES.map(t => t.category)).size === 6`, no `police_stations`, `bus_stops`, `parish_councils`.
  - `default weights sum to 135`.
  - `score at 15 min` — `accessibilityScore(C, ALL, W, 15).score === 30`, `.categories === 4`, `.poiCount === 12`, `.hasEssentialServices === true`.
  - `time factor` — same input at 5 min → `36`; at 30 min → `24`.
  - `missing education is penalised` — `C` without `schools`, 15 min → `18`, `hasEssentialServices === false`.
  - `full coverage reaches 100` — every type count 3, 15 min → `100` (was 97 in PHP: diversity now /6).
  - `police counts` — `accessibilityScore({ police: 1 }, ['police'], W, 15).score === 24`.
  - `nothing selected` → `{ score: 0, poiCount: 0, categories: 0 }` fields.
  - `labels` — `scoreLabel(95) 'Excelente'`, `85 'Muito Bom'`, `30 'Limitado'`, `10 'Muito Fraco'`, `9 'Insuficiente'`.
  - `parseWeights` — `{ hospitals: 'abc', pharmacies: '0', dentists: '99', schools: '4' }` → hospitals 10, pharmacies 1, dentists 10, schools 4, others default.
  - `idealCellScore` — `idealCellScore({ pharmacies: 600, schools: null }, { pharmacies: 5, schools: 1 }, 1200).total` ≈ `41.667` (toBeCloseTo 3); details for schools `{ score: 0, maxScore: 25, distance: null }`.
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3: Implement `poi.ts`.** `accessibilityScore` follows `js/map.js:1049-1206` with the two fixes: diversity bonus `(categories / 6) * 20`; types come from `selected` (not DOM). Keep the original rounding order: `round(total/max*80 + bonus)` → `round(× timeFactor)` → clamp 0–100 → if not essential `round(× 0.8)`. Essential = (hospitals|health_centers|pharmacies) ∧ (supermarkets|restaurants) ∧ (schools|kindergartens). Time factor: `<15 → 1 + (15−m)/15·0.3`, `>15 → 1 − (m−15)/15·0.2`. `parseWeights`: `parseInt`; NaN → default; clamp 1–10. `idealCellScore`: per type `maxScore = importance·25`, `score = d == null || d > maxDistance ? 0 : (maxDistance − d)/maxDistance · maxScore`, `total = Σscore / Σmax · 100`.
- [ ] **Step 4: Write `tests/unit/geo.test.ts`:** `circlePolygon(38.7, -9.14, 1000)` ring is closed (first == last), has 65 positions, and every vertex is within 1000 ± 5 m of centre (haversine helper in the test).
- [ ] **Step 5: Implement `geo.ts`** (destination-point formula on a sphere R = 6371008.8).
- [ ] **Step 6:** `npm test` → PASS.
- [ ] **Step 7: Commit** — `"Módulo partilhado de POIs e pontuação"`.

### Task 3: Database access and cache

**Files:**
- Create: `src/lib/server/db.ts`, `src/lib/server/cache.ts`, `tests/fixtures/seed.sql`, `tests/db/setup.ts`
- Test: `tests/db/db.db.test.ts`, `tests/db/cache.db.test.ts`

**Interfaces:**
- Consumes: `POI_TYPES`, `PoiTypeId` (Task 2).
- Produces (`db.ts`):
  - `sql` — `postgres(env.DATABASE_URL, { max: 10 })`, lazily created.
  - `type AreaGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon` (WGS84).
  - `poisInArea(area: AreaGeometry, types: PoiTypeId[], limit = 20000): Promise<Array<{ type: PoiTypeId; name: string | null; lat: number; lng: number }>>`
  - `statsInArea(area: AreaGeometry, types: PoiTypeId[]): Promise<{ areaKm2: number; counts: Record<PoiTypeId, number> }>` — every requested type present, 0 when none; `areaKm2` via geography, rounded to 3 dp.
  - `nearestDistances(...)` — added in Task 7.
- Produces (`cache.ts`): `cached<T>(key: string, fetcher: () => Promise<T | null>, ttlSeconds = 2592000): Promise<T | null>` — fresh row → return; else fetch; non-null → upsert and return; null/throw → return stale row value or null. `clearCache(): Promise<void>`.

- [ ] **Step 1:** `tests/fixtures/seed.sql`: creates (if not exists) `planet_osm_point(osm_id bigint, name text, amenity text, shop text, leisure text, tourism text, office text, way geometry(Point,3857))` and `planet_osm_polygon(... same, way geometry(Geometry,3857))` with GiST indexes, truncates them, inserts around centre (38.7369, −9.1427): 2 pharmacies at ~200 m, 1 school at ~500 m, 1 supermarket at ~300 m, 1 `amenity=police` at ~400 m, 1 park as a polygon (~150 m square) at ~600 m, 1 pharmacy at ~5 km. `tests/db/setup.ts` (Vitest `globalSetup` for the `tests/db` project) runs `db/init.sql` then `seed.sql` against `DATABASE_URL` (must point at db `minu15_test`; abort otherwise).
- [ ] **Step 2: Write failing tests** (`AREA = circlePolygon(38.7369, -9.1427, 1000)`):
  - `poisInArea returns points and polygon centroids` — types `['pharmacies','parks','police']` → 2 pharmacies, 1 park, 1 police; far pharmacy absent.
  - `poisInArea respects limit` — limit 1 → length 1.
  - `statsInArea counts every requested type` — `['pharmacies','schools','dentists']` → `{ pharmacies: 2, schools: 1, dentists: 0 }`, `areaKm2` within 3.14 ± 0.05.
  - `cache: fresh hit skips fetcher`, `cache: miss stores value`, `cache: stale row served when fetcher throws` (insert row with `expires_at` in the past; fetcher throws → returns stored value), `cache: null fetch and no row → null`.
- [ ] **Step 3:** `docker compose exec db createdb -U postgres minu15_test`; `DATABASE_URL=…/minu15_test npm run test:db` → FAIL.
- [ ] **Step 4: Implement.** Build the type condition from `filter` with postgres fragments only: per type `sql\`(${or(filter.map(f => sql\`${sql(f.column)} = ANY(${f.values})\`))})\`` — column names come from the constant table, values are parameters. Query shape = `poi_union_sql` in `includes/common.php:177-203`: area `ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(${json}),4326),3857)`, points `way && area AND ST_Intersects`, polygons via `ST_PointOnSurface(way)`, `CROSS JOIN LATERAL` one row per matching type. `cache:clear` script calls `TRUNCATE api_cache`.
- [ ] **Step 5:** `npm run test:db` → PASS.
- [ ] **Step 6: Commit** — `"Acesso a PostGIS e cache em tabela"`.

### Task 4: Landing page and base map

**Files:**
- Create: `static/assets/**` (copy of `assets/`), `static/favicon.ico`, `src/routes/+page.svelte`, `src/routes/+page.ts`, `src/lib/map/style.json`, `src/lib/map/BaseMap.svelte`, `src/routes/mapa/+page.svelte` (map only for now)
- Test: `tests/e2e/landing.spec.ts`

**Interfaces:**
- Produces: `<BaseMap center?: [number, number] bounds? children? onclick?: (e: { lngLat: { lat: number; lng: number } }) => void bind:map>` — wraps `svelte-maplibre` `<MapLibre style={style}>`, `maxBounds` = `PORTUGAL_BBOX` padded 1°, default center `[-8.2, 39.6]` zoom 6, `AttributionControl` on, `NavigationControl` top-right. All three tools render inside it.

- [ ] **Step 1: Write failing e2e** `landing.spec.ts`: `/` has the hero heading from `index.html`; links "Mapa"/tool links point to `/mapa`, `/localizador`, `/censos`; `/mapa` shows `canvas.maplibregl-canvas`.
- [ ] **Step 2:** `npm run test:e2e` → FAIL.
- [ ] **Step 3:** Port `index.html` body into `+page.svelte` (keep markup and copy, rewrite `app.php`→`/mapa`, `ideal_finder.php`→`/localizador`, `location.php`→`/censos`, asset URLs → `/assets/...`; load its CSS via `<svelte:head>` links and its JS modules via `<script type="module" src>` in `<svelte:head>`). `+page.ts`: `export const prerender = true`.
- [ ] **Step 4:** `style.json`: download `https://tiles.openfreemap.org/styles/positron`, recolour background/land to `#f7f9fa`, water to a pale tint of `#0d7480`, roads/labels toward `#1f3038` at low contrast; keep its `sources` and `glyphs`. Implement `BaseMap.svelte`.
- [ ] **Step 5:** `npm run test:e2e` → PASS; `npm run build` → `build/prerendered/index.html` exists.
- [ ] **Step 6: Commit** — `"Página inicial pré-renderizada e mapa base"`.

**Slice 1 done when:** fresh clone + README steps (drafted in Task 11; for now the commands in Task 1 Step 6) → landing at `/`, styled empty map at `/mapa`, `npm test` and `npm run test:db` green.

---

## Slice 2 — Map tool

### Task 5: API routes for the map

**Files:**
- Create: `src/lib/server/validate.ts`, `src/routes/api/isocrona/+server.ts`, `src/routes/api/pesquisa/+server.ts`, `src/routes/api/pois/+server.ts`, `src/routes/api/estatisticas/+server.ts`
- Test: `tests/unit/validate.test.ts`, `tests/unit/isocrona.test.ts`, `tests/unit/pesquisa.test.ts`

**Interfaces:**
- Consumes: `db.ts`, `cache.ts` (Task 3), `poi.ts`, `geo.ts` (Task 2).
- Produces (`validate.ts`, each throws SvelteKit `error(400, msg)`):
  - `latLng(lat: unknown, lng: unknown): { lat: number; lng: number }` — msg `'Latitude/longitude em falta ou inválidas'` / `'Latitude/longitude fora do intervalo'`.
  - `areaGeometry(x: unknown): AreaGeometry` — accepts Feature/FeatureCollection(first)/geometry; Polygon|MultiPolygon only; `JSON.stringify(x).length ≤ 2_000_000`; msg `'É necessário o GeoJSON da isócrona'`.
  - `poiTypes(x: unknown): PoiTypeId[]` — unique known ids; empty → msg `'Nenhum tipo de POI válido pedido'`.
  - `mode(x: unknown): Mode` — msg `'Perfil de transporte inválido'`.
- Produces (HTTP, JSON bodies):
  - `POST /api/isocrona` `{ lat, lng, mode, minutes }` → ORS GeoJSON FeatureCollection. `minutes` clamped 1–60 → seconds clamped 60–3600; coords rounded to 5 dp; cache key `ors:${mode}:${lat}:${lng}:${seconds}`. Missing key → 500 `'Chave da API OpenRouteService não configurada'`. ORS non-200 or no geometry → 502 `{ message: 'O serviço de isócronas falhou: …' }`. Request body as `includes/proxy_ors.php:36-43`, header `Authorization: ORS_API_KEY`.
  - `GET /api/pesquisa?q=&limit=` → `Array<{ label: string; lat: number; lon: number; type: string }>`; `q` length 2–200 else `[]`; limit 1–10 (default 8); Photon `?q&limit&bbox=PORTUGAL_BBOX.join(',')`; label = `[name, street, city, state].filter(Boolean).join(', ')`; cache key `photon:${q.toLowerCase()}:${limit}`; upstream failure → `[]`. Header `User-Agent: Minu15/3.0`.
  - `POST /api/pois` `{ types, area }` → `GeoJSON.FeatureCollection<Point, { type: PoiTypeId; name: string | null }>`.
  - `POST /api/estatisticas` `{ types, area }` → `{ areaKm2: number; counts: Record<PoiTypeId, number> }`.
  - Every route: non-JSON body → 400.

- [ ] **Step 1: Write failing tests.** `validate.test.ts`: lat 91 → throws 400 'fora do intervalo'; `'abc'` → 'em falta ou inválidas'; Point geometry → 400; FeatureCollection with Polygon → returns the Polygon; 2.1 MB polygon → 400; `poiTypes(['pharmacies','x','pharmacies'])` → `['pharmacies']`; `poiTypes([])` → 400; `mode('walk')` → 400. `isocrona.test.ts` (call the `POST` handler with a stubbed global `fetch` and `vi.mock('$env/dynamic/private')` + mocked `cached` passthrough): ORS 404 → response 502 with message starting `'O serviço de isócronas falhou'`; ORS 200 → body forwarded; minutes 90 → ORS called with `range: [3600]`. `pesquisa.test.ts`: `q='a'` → `[]` without fetch; Photon feature → `{ label: 'Rossio, Lisboa', lat, lon, type }`; Photon 503 → `[]`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `validate.ts` and the four routes (handlers are thin: validate → call `db`/`cached`/`fetch` → `json()`).
- [ ] **Step 4:** `npm test` → PASS; `DATABASE_URL=…/minu15_test npm run test:db` still PASS.
- [ ] **Step 5: Commit** — `"Rotas API do mapa: isócrona, pesquisa, POIs, estatísticas"`.

### Task 6: `/mapa` UI

**Files:**
- Create: `src/routes/mapa/+page.svelte`, `src/routes/mapa/Controls.svelte` (search, mode, time, POI checkboxes), `src/routes/mapa/WeightsPanel.svelte`, `src/routes/mapa/StatsPanel.svelte` (score + counts + area info), `src/routes/mapa/state.svelte.ts`
- Create: `src/routes/api/geoapi/[...path]/+server.ts` and `src/lib/server/geoapi.ts` — minimal: only `gps(lat, lng)` needed here; Task 9 completes it.
- Test: `tests/e2e/mapa.spec.ts`, `tests/fixtures/ors-lisboa.json`

**Interfaces:**
- Consumes: `BaseMap` (Task 4); API (Task 5); `accessibilityScore`, `scoreLabel`, `parseWeights`, `POI_TYPES`, `CATEGORIES` (Task 2); `circlePolygon`, `SPEED_M_PER_MIN` (Task 2).
- Produces (`state.svelte.ts`): one `$state` object `{ point, mode, minutes, selected: PoiTypeId[], weights, area: AreaGeometry | null, fallback: boolean, pois: FeatureCollection | null, stats, loading, error }` and `async function analyse(point)` that runs isocrona → (pois ∥ estatisticas) → place info.
- Produces: GeoAPI route contract `GET /api/geoapi/<path>` → GeoAPI JSON (used again in Task 9).

Behaviour (copy and layout from `app.php`; styles from the new theme):
- Click or search result → `analyse`. Mode buttons A pé / Bicicleta / Carro; time slider 5–30 step 5 (default 15). Changing mode/time re-runs on the current point; changing checkboxes re-runs counts only.
- Isochrone: `<GeoJSON>` fill (action colour, 0.15 opacity) + line. On `/api/isocrona` failure: draw `circlePolygon(point, SPEED·minutes)` with dashed line, show notice "Não foi possível calcular a isócrona; a mostrar um raio aproximado." and use the circle as `area`.
- POIs: one `<GeoJSON cluster={{ radius: 50, maxZoom: 14 }}>` with cluster circles + counts and unclustered circles coloured by type; popup with name (or label) and "Direções" link `https://www.google.com/maps/dir/?api=1&destination=lat,lng`.
- Stats panel: area km², count per selected type grouped by category, score + `scoreLabel` + time-adjustment note (copy from `js/map.js:1227-1236`), freguesia/município from `/api/geoapi/gps/{lat},{lng}/base/detalhes` with link to `/censos/freguesia/{freguesia}?municipio={municipio}`.
- Weights panel: number inputs 1–10 per type, persisted to `localStorage['weight-<id>']`, read through `parseWeights`.

- [ ] **Step 1: Write failing e2e** `mapa.spec.ts` (needs `DATABASE_URL` on `minu15_test`; `page.route('**/api/isocrona', r => r.fulfill({ json: orsFixture }))` where `ors-lisboa.json` is a FeatureCollection with a ~1 km polygon around the seed centre):
  - `click → area, counts, score` — goto `/mapa`, `map.jumpTo` to seed centre via exposed `window.__map` (dev/test only), click canvas centre → isochrone source has 1 feature; stats panel shows "Farmácias" with `2`; score element shows a number 0–100 and a label.
  - `ORS failure → circle fallback` — route `/api/isocrona` with 502 → notice text visible; counts still shown.
  - `weights persist` — set Farmácias weight 3, reload → input value 3.
- [ ] **Step 2:** `npm run test:e2e -- mapa` → FAIL.
- [ ] **Step 3:** Implement components and state.
- [ ] **Step 4:** `npm run test:e2e` → PASS. Manual: with a real `ORS_API_KEY` and imported data, click central Lisbon on foot 15 min → area, clustered POIs, score.
- [ ] **Step 5: Commit** — `"Ferramenta Mapa em SvelteKit + MapLibre"`.

**Slice 2 done when:** Task 6 e2e green and the manual Lisbon check passes with real data.

---

## Slice 3 — Ideal finder

### Task 7: `/api/localizador`

**Files:**
- Modify: `src/lib/server/db.ts` (add `nearestDistances`)
- Create: `src/routes/api/localizador/+server.ts`
- Test: `tests/db/localizador.db.test.ts`

**Interfaces:**
- Consumes: `idealCellScore`, `isPoiTypeId` (Task 2); `latLng`, `mode` (Task 5).
- Produces (`db.ts`): `nearestDistances(center: { lat: number; lng: number }, types: PoiTypeId[], resolution: number, maxDistance: number, radiusDeg = 0.18): Promise<Array<{ lat: number; lng: number; type: PoiTypeId; distance: number | null }>>` — one row per (cell, type).
- Produces (HTTP): `POST /api/localizador` `{ lat, lng, pois: Array<{ type, importance }>, mode, minutes, resolution?, top? }` → `{ heatmap: GeoJSON.FeatureCollection<Point, { weight: number }>, top: Array<{ lat, lng, score, details }>, info: { resolution, maxDistance, poiCount, cells } }`. Clamp importance 1–5, minutes 1–60, resolution 10–150 (default 75), top 1–20 (default 5); `maxDistance = SPEED_M_PER_MIN[mode] · minutes`. Only cells with total > 0 in heatmap; `weight = total/100`. No valid types → 400 `'Nenhum tipo de POI válido selecionado'`.

Query (algorithm the tests don't fix): in one transaction — `CREATE TEMP TABLE cand ON COMMIT DROP AS` POIs of the requested types inside `ST_Expand(envelope, maxDistance)` (same union as `poisInArea`, `pt` in 3857, plus `type`); `CREATE INDEX ON cand USING gist(pt)`; `ANALYZE cand`; then grid `generate_series(0, res-1) i × j`, `lat = lat0 − radiusDeg + i·step`, `lng = lng0 − radiusDeg + j·step`, `step = 2·radiusDeg/res` (as `fetch_ideal_locations.php:94-101`), `CROSS JOIN unnest(types)`, `LEFT JOIN LATERAL (SELECT ST_DistanceSphere(ST_Transform(pt,4326), cell4326) d FROM cand WHERE type = t ORDER BY pt <-> cell3857 LIMIT 1)`. Distance `> maxDistance` → null. Scoring in the route with `idealCellScore` (single formula — no SQL/TS parity test needed; this replaces the spec's parity test).

- [ ] **Step 1: Write failing tests:** resolution 10 around seed centre, types pharmacies+schools, walk 15 min (1200 m) → 200 rows; cell nearest the centre has pharmacies distance < 300; `POST` handler result `top[0].score > 0`, `top.length ≤ 5`, heatmap features all have `0 < weight ≤ 1`; empty `pois` → 400.
- [ ] **Step 2:** `npm run test:db` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm run test:db` → PASS. **Perf check** on the real import: resolution 75, 5 types, Lisbon → log time; must be < 3 s. If not, lower default resolution to the largest value under 3 s and note it in the commit.
- [ ] **Step 5: Commit** — `"Localizador ideal: grelha em PostGIS"`.

### Task 8: `/localizador` UI

**Files:**
- Create: `src/routes/localizador/+page.svelte`, `src/routes/localizador/Criteria.svelte`, `src/routes/localizador/Results.svelte`
- Test: `tests/e2e/localizador.spec.ts`

**Interfaces:**
- Consumes: `BaseMap`, `/api/localizador`, `/api/pesquisa`, `POI_TYPES`, `CATEGORIES`.

Behaviour (copy from `ideal_finder.php`): pick a start point (search or click), choose types with importance 1–5 (stars or select), mode, time; "Encontrar" → `<GeoJSON>` + `HeatmapLayer` (weight from `weight`, colour ramp transparent → `#0d7480` → `#1f3038`) and top-5 list (rank, score/100, per-type breakdown with distance in m); clicking a result flies there and drops a marker. Visible note: "Distâncias em linha reta — uma estimativa, não o tempo real de percurso."

- [ ] **Step 1: Write failing e2e:** seed centre as start, select Farmácias + Escolas, click Encontrar → heatmap source has features; results list has 1–5 items each with a score; estimate note visible.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `"Ferramenta Localizador Ideal"`.

**Slice 3 done when:** Tasks 7–8 tests green and the perf check holds.

---

## Slice 4 — Census

### Task 9: GeoAPI client and census logic

**Files:**
- Modify: `src/lib/server/geoapi.ts`, `src/routes/api/geoapi/[...path]/+server.ts`
- Create: `src/lib/census.ts`
- Test: `tests/unit/geoapi.test.ts`, `tests/unit/census.test.ts`, `tests/fixtures/census-2011.json` (a hand-made object with the 2011 keys used below)

**Interfaces:**
- Produces (`geoapi.ts`, all through `cached('geoapi:'+url, …)`, return `null` on failure, GeoAPI `{ erro }` → `null`):
  - `geoapiPath(segments: string[]): string` — each segment trimmed and `encodeURIComponent`, then `%2C` → `,`; throws on empty, `..`, or chars outside `/^[\p{L}\p{N} ,.'()_-]+$/u`.
  - `gps(lat, lng)` (merges freguesia detail like `fetchByGps` in `includes/fetch_location_data.php`), `distrito(nome)`, `municipio(nome)`, `freguesia(nome, municipio)`, `distritos()` (`distritos/base`), `municipiosDoDistrito(nome)` (names + codigoine only), `freguesiasDoMunicipio(nome)`.
  - Route `GET /api/geoapi/[...path]` → validated via `geoapiPath`, `Cache-Control: public, max-age=86400`, 502 `'A GeoAPI.pt não respondeu'` on null.
- Produces (`census.ts`): `normalizeCensus2011(c: Record<string, number>): Record<string, number>` (exact port of `location_data.php:64-109`); `censusSummary(c): { populacao?: number; edificios?: number; alojamentos?: number; jovens?: number; ativos?: number; idosos?: number }` (port of `formatDemographicData` returning numbers, not HTML); `formatNumber(n): string` (pt-PT, `.` thousands).

- [ ] **Step 1: Write failing tests:** `geoapiPath(['municipio','Vila Real de Santo António','freguesia',"União das freguesias de Lisboa e Sé"])` encodes spaces/accents and round-trips with `decodeURIComponent`; `geoapiPath(['..','x'])` throws; `geoapiPath(['gps','38.7,-9.1'])` keeps the comma. `normalizeCensus2011(fixture)`: `N_INDIVIDUOS_0_14 === 0A4+5A9+10A13+14A19−15A19`, `N_EDIFICIOS_3_OU_MAIS_PISOS === CLASSICOS − 1OU2`; input without `N_INDIVIDUOS_RESIDENT` returned unchanged; a missing source key omits only that output key. `formatNumber(12345) === '12.345'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `"Cliente GeoAPI e lógica dos Censos"`.

### Task 10: `/censos` and the report page

**Files:**
- Create: `src/routes/censos/+page.svelte`, `src/routes/censos/Sidebar.svelte`, `src/routes/censos/[tipo]/[id]/+page.server.ts`, `src/routes/censos/[tipo]/[id]/+page.svelte`, `src/lib/charts/Chart.svelte`
- Test: `tests/e2e/censos.spec.ts`

**Interfaces:**
- Consumes: `geoapi.ts`, `census.ts`, `BaseMap`.
- Produces: `Chart.svelte` `{ type: 'pie'|'doughnut'|'bar'; labels: string[]; datasets: ChartDataset[] }` — dynamic `import('chart.js/auto')` in `onMount`.
- Report `load`: `tipo ∈ {distrito, municipio, freguesia, gps}` else 404; `freguesia` requires `url.searchParams.get('municipio')` else 400 `'Para visualizar dados de uma freguesia, é necessário especificar o município.'`; `gps` id `lat,lng`; returns `{ tipo, nome, census2021, census2011 (normalized), geojson, admin }`; null data → `error(502, 'A GeoAPI.pt não respondeu')`.

Behaviour: `/censos` = map + three cascading selects (distritos → municípios → freguesias, loaded via `/api/geoapi`) and map click (gps). Selection draws the boundary (`<GeoJSON>` line + light fill, `fitBounds`), sidebar shows `censusSummary` for 2021 (with 2011 alongside when present), gender pie, age bars, and "Ver relatório completo" → `/censos/{tipo}/{id}`. Report sections and headings exactly as `location_data.php`: Dados Demográficos, Características da Habitação, Características dos Edifícios, Comparação Censos 2011-2021, Dados Administrativos — with the charts listed in the spec. No tutorial, no click animation, no style switcher.

- [ ] **Step 1: Write failing e2e** (live GeoAPI; test skipped when `process.env.OFFLINE`): choose distrito Lisboa → município Lisboa → a freguesia → boundary source has a feature, sidebar shows "População"; click report link → URL matches `/censos/freguesia/…?municipio=Lisboa`, the five section headings visible, at least one `canvas`; `/censos/freguesia/X` without municipio → error text from the load.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `"Explorador dos Censos"`.

**Slice 4 done when:** Task 10 e2e green.

---

## Slice 5 — Cut-over

### Task 11: Remove PHP, final README

**Files:**
- Delete: `*.php` at root, `includes/`, `config/`, `js/`, `css/`, `assets/` (now in `static/assets/`), `index.html`, `cache/`, `scripts/common/`, `scripts/ubuntu/`, `scripts/windows/`, `images/` if nothing in `static/` or `src/` references it (grep first; move referenced files into `static/`).
- Modify: `README.md`, `.gitignore` (drop PHP-era entries).

- [ ] **Step 1:** `grep -rn "\.php\|/includes/\|/js/\|/css/" src static` → no hits (fix any).
- [ ] **Step 2:** Delete the files above.
- [ ] **Step 3:** Rewrite README "Instalação" (Portuguese): prerequisites (Docker, Node 22, ~4 GB disk), `cp .env.example .env` + ORS key (free at openrouteservice.org), `docker compose up -d db`, `npm ci`, `npm run osm:import`, `npm run dev`; tests (`npm test`, `npm run test:db` with `minu15_test`, `npm run test:e2e`); production-like run `docker compose up --build`; data refresh = rerun `npm run osm:import`; `npm run cache:clear`. Replace the architecture section's PHP diagram with the SvelteKit one.
- [ ] **Step 4: Verify:** fresh clone in a temp dir → follow README → all three tools work; `npm run check`, `npm test`, `npm run test:db`, `npm run test:e2e` all green; `docker compose up --build` serves the app on :3000.
- [ ] **Step 5: Commit** — `"Remover a versão PHP; README atualizado"`.

**Slice 5 done when:** no PHP in the repo, all suites green, fresh-clone walkthrough of the three tools passes.
