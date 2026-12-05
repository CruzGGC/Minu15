import type * as GeoJSON from 'geojson';

export type Mode = 'foot-walking' | 'cycling-regular' | 'driving-car';

export const MODES: readonly Mode[] = ['foot-walking', 'cycling-regular', 'driving-car'];

/** Velocidades médias em metros por minuto (usadas no raio de recurso e no Localizador). */
export const SPEED_M_PER_MIN: Record<Mode, number> = {
	'foot-walking': 80,
	'cycling-regular': 250,
	'driving-car': 500
};

/** Oeste, sul, este, norte — inclui Açores e Madeira. */
/** Ponto de partida dos mapas. */
export const AVEIRO = { lat: 40.6405, lng: -8.6538 };

export const PORTUGAL_BBOX = [-31.6, 32.3, -6.1, 42.2] as const;

const R = 6371008.8;

/** Círculo geodésico aproximado como polígono GeoJSON (anel fechado, steps + 1 posições). */
export function circlePolygon(lat: number, lng: number, meters: number, steps = 64): GeoJSON.Polygon {
	const toRad = Math.PI / 180;
	const φ1 = lat * toRad;
	const λ1 = lng * toRad;
	const δ = meters / R;
	const ring: [number, number][] = [];
	for (let i = 0; i < steps; i++) {
		const θ = (i / steps) * 2 * Math.PI;
		const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
		const λ2 =
			λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
		ring.push([λ2 / toRad, φ2 / toRad]);
	}
	ring.push(ring[0]);
	return { type: 'Polygon', coordinates: [ring] };
}

/** Caixa [oeste, sul, este, norte] de qualquer GeoJSON (para enquadrar limites no mapa). */
export function bbox(g: GeoJSON.GeoJSON): [number, number, number, number] {
	const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
	const walk = (c: unknown): void => {
		if (Array.isArray(c) && typeof c[0] === 'number') {
			b[0] = Math.min(b[0], c[0]);
			b[1] = Math.min(b[1], c[1] as number);
			b[2] = Math.max(b[2], c[0]);
			b[3] = Math.max(b[3], c[1] as number);
		} else if (Array.isArray(c)) c.forEach(walk);
	};
	const visit = (x: GeoJSON.GeoJSON | null): void => {
		if (!x) return;
		if (x.type === 'FeatureCollection') x.features.forEach(visit);
		else if (x.type === 'Feature') visit(x.geometry);
		else if (x.type === 'GeometryCollection') x.geometries.forEach(visit);
		else walk(x.coordinates);
	};
	visit(g);
	return b;
}
