import { expect, test } from 'vitest';
import { poiIconSvg } from '#lib/map/poiIcons.ts';
import { POI_TYPES } from '#lib/poi.ts';

test('every POI type has a coloured marker with a white icon inside', () => {
	for (const t of POI_TYPES) {
		const svg = poiIconSvg(t.id, t.color);
		expect(svg, t.id).toContain(`fill="${t.color}"`);
		expect(svg, t.id).toMatch(/<g [^>]*stroke="#fff"[^>]*>\s*<(path|circle|rect|line|polyline|ellipse)/);
		expect(svg.match(/<svg/g), t.id).toHaveLength(1);
	}
});
