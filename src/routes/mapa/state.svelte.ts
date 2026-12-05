import type * as GeoJSON from 'geojson';
import { circlePolygon, SPEED_M_PER_MIN, type Mode } from '#lib/geo.ts';
import { accessibilityScore, parseWeights, POI_TYPE_IDS, type PoiTypeId } from '#lib/poi.ts';

export type Area = GeoJSON.Polygon | GeoJSON.MultiPolygon;
export type Stats = { areaKm2: number; counts: Record<PoiTypeId, number> };
export type Place = { concelho?: string; freguesia?: string; distrito?: string };
type LatLng = { lat: number; lng: number };

async function postJson<T>(url: string, body: unknown): Promise<T> {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.message ?? `HTTP ${res.status}`);
	return data as T;
}

const WEIGHT_KEY = (t: PoiTypeId) => `weight-${t}`;

/** Estado da ferramenta Mapa: ponto, modo, tempo, tipos, pesos e resultados da análise. */
export class MapState {
	point = $state<LatLng | null>(null);
	mode = $state<Mode>('foot-walking');
	minutes = $state(15);
	selected = $state<PoiTypeId[]>([...POI_TYPE_IDS]);
	weights = $state(parseWeights({}));
	area = $state.raw<Area | null>(null);
	fallback = $state(false);
	pois = $state.raw<GeoJSON.FeatureCollection<GeoJSON.Point, { type: PoiTypeId; name: string | null }> | null>(null);
	stats = $state.raw<Stats | null>(null);
	place = $state.raw<Place | null>(null);
	loading = $state(false);
	error = $state<string | null>(null);

	score = $derived(
		this.stats ? accessibilityScore(this.stats.counts, this.selected, this.weights, this.minutes) : null
	);

	// Cada análise tem um número; respostas de análises anteriores são ignoradas
	#run = 0;
	#areaPending = false;

	loadWeights(storage: Storage) {
		this.weights = parseWeights(Object.fromEntries(POI_TYPE_IDS.map((t) => [t, storage.getItem(WEIGHT_KEY(t))])));
	}

	setWeight(storage: Storage, type: PoiTypeId, value: string) {
		storage.setItem(WEIGHT_KEY(type), value);
		this.weights = { ...this.weights, [type]: parseWeights({ [type]: value })[type] };
	}

	async analyse(point: LatLng) {
		const run = ++this.#run;
		this.point = point;
		this.loading = true;
		this.error = null;
		this.place = null;
		void this.#loadPlace(point);
		this.#areaPending = true;
		try {
			const iso = await postJson<GeoJSON.FeatureCollection>('/api/isocrona', {
				...point,
				mode: this.mode,
				minutes: this.minutes
			});
			if (run !== this.#run) return;
			this.area = iso.features[0].geometry as Area;
			this.fallback = false;
		} catch {
			if (run !== this.#run) return;
			this.area = circlePolygon(point.lat, point.lng, SPEED_M_PER_MIN[this.mode] * this.minutes);
			this.fallback = true;
		} finally {
			if (run === this.#run) this.#areaPending = false;
		}
		await this.#loadPois(run);
	}

	/** Volta a contar com a área atual (ao mudar os tipos selecionados). */
	refresh() {
		// Com uma isócrona a caminho, analyse() já vai contar com os tipos selecionados nessa altura
		if (this.area && !this.#areaPending) void this.#loadPois(++this.#run);
	}

	async #loadPois(run: number) {
		const area = this.area;
		if (!area) return;
		if (this.selected.length === 0) {
			this.pois = null;
			this.stats = { areaKm2: this.stats?.areaKm2 ?? 0, counts: {} as Stats['counts'] };
			this.loading = false;
			return;
		}
		this.loading = true;
		this.error = null;
		try {
			const body = { types: this.selected, area };
			const [pois, stats] = await Promise.all([
				postJson<NonNullable<MapState['pois']>>('/api/pois', body),
				postJson<Stats>('/api/estatisticas', body)
			]);
			if (run !== this.#run) return;
			this.pois = pois;
			this.stats = stats;
		} catch (e) {
			if (run !== this.#run) return;
			this.error = `Não foi possível carregar os pontos de interesse: ${(e as Error).message}`;
		} finally {
			if (run === this.#run) this.loading = false;
		}
	}

	async #loadPlace(p: LatLng) {
		const res = await fetch(`/api/geoapi/gps/${p.lat.toFixed(6)},${p.lng.toFixed(6)}/base`).catch(() => null);
		const data = res?.ok ? await res.json() : null;
		// Compara o ponto e não #run: refresh() muda #run sem mudar o ponto
		if (this.point?.lat === p.lat && this.point?.lng === p.lng) this.place = data;
	}
}
