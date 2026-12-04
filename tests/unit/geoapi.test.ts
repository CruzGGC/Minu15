import { expect, test } from 'vitest';
import { geoapiPath } from '#lib/server/geoapi.ts';

test('encodes accents and spaces per segment and round-trips', () => {
	const segs = ['municipio', 'Vila Real de Santo António', 'freguesia', 'União das freguesias de Lisboa e Sé'];
	const path = geoapiPath(segs);
	expect(path).not.toMatch(/[ áéíóúãõç]/i);
	expect(path.split('/').map(decodeURIComponent)).toEqual(segs);
});

test('keeps apostrophes and commas', () => {
	expect(geoapiPath(['gps', '38.7,-9.1', 'base'])).toBe('gps/38.7,-9.1/base');
	expect(decodeURIComponent(geoapiPath(["Santa Maria d'Arnoia"]))).toBe("Santa Maria d'Arnoia");
});

test('rejects .. and empty or odd segments', () => {
	for (const bad of [['..', 'x'], [''], ['a<b'], ['x', 'y?z=1']]) {
		expect(() => geoapiPath(bad)).toThrow();
	}
});
