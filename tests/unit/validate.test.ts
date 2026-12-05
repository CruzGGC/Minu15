import { describe, expect, test } from 'vitest';
import { areaGeometry, latLng, mode, poiTypes } from '#lib/server/validate.ts';

function httpError(fn: () => unknown): { status: number; message: string } {
	try {
		fn();
	} catch (e) {
		const err = e as { status: number; body: { message: string } };
		return { status: err.status, message: err.body.message };
	}
	throw new Error('expected an HTTP error');
}

const square = {
	type: 'Polygon',
	coordinates: [[[-9.15, 38.73], [-9.13, 38.73], [-9.13, 38.74], [-9.15, 38.74], [-9.15, 38.73]]]
};

describe('latLng', () => {
	test('rejects out-of-range latitude', () => {
		expect(httpError(() => latLng(91, 0))).toEqual({ status: 400, message: 'Latitude/longitude fora do intervalo' });
	});
	test('rejects non-numbers', () => {
		expect(httpError(() => latLng('abc', 0)).message).toBe('Latitude/longitude em falta ou inválidas');
	});
	test('accepts numbers and numeric strings', () => {
		expect(latLng('38.7', -9.1)).toEqual({ lat: 38.7, lng: -9.1 });
	});
});

describe('areaGeometry', () => {
	test('rejects a Point', () => {
		expect(httpError(() => areaGeometry({ type: 'Point', coordinates: [0, 0] })).status).toBe(400);
	});
	test('unwraps a FeatureCollection', () => {
		const fc = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: square }] };
		expect(areaGeometry(fc)).toEqual(square);
	});
	test('rejects more than 2 MB', () => {
		const ring = Array.from({ length: 150000 }, (_, i) => [-9.1 + i * 1e-7, 38.7]);
		const big = { type: 'Polygon', coordinates: [ring] };
		expect(httpError(() => areaGeometry(big)).message).toBe('É necessário o GeoJSON da isócrona');
	});
	test('rejects coordinates outside lng/lat range', () => {
		const g = { type: 'Polygon', coordinates: [[[0, 100], [1, 100], [1, 101], [0, 100]]] };
		expect(httpError(() => areaGeometry(g)).status).toBe(400);
	});
	test('rejects a ring that is not closed', () => {
		const g = { type: 'Polygon', coordinates: [[[-9.2, 38.7], [-9.1, 38.7], [-9.1, 38.8], [-9.2, 38.8]]] };
		expect(httpError(() => areaGeometry(g)).status).toBe(400);
	});
	test('rejects coordinates that are not numbers', () => {
		expect(httpError(() => areaGeometry({ type: 'Polygon', coordinates: [[['a', 'b']]] })).status).toBe(400);
	});
});

describe('poiTypes', () => {
	test('keeps unique known ids', () => {
		expect(poiTypes(['pharmacies', 'x', 'pharmacies'])).toEqual(['pharmacies']);
	});
	test('empty → 400', () => {
		expect(httpError(() => poiTypes([])).message).toBe('Nenhum tipo de POI válido pedido');
	});
});

test('mode rejects unknown profile', () => {
	expect(httpError(() => mode('walk')).message).toBe('Perfil de transporte inválido');
});
