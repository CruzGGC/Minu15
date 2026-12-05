import { expect, test } from 'vitest';
import { cached } from '#lib/server/cache.ts';
import { db } from '#lib/server/db.ts';

const key = (name: string) => `test:${name}:${Date.now()}:${Math.random()}`;

test('cache: fresh hit skips fetcher', async () => {
	const k = key('hit');
	await cached(k, async () => ({ v: 1 }));
	let called = false;
	const r = await cached(k, async () => {
		called = true;
		return { v: 2 };
	});
	expect(r).toEqual({ v: 1 });
	expect(called).toBe(false);
});

test('cache: miss stores value', async () => {
	const k = key('miss');
	expect(await cached(k, async () => [1, 2])).toEqual([1, 2]);
	const rows = await db()`SELECT value FROM api_cache WHERE key = ${k}`;
	expect(rows[0].value).toEqual([1, 2]);
});

test('cache: stale row served when fetcher throws', async () => {
	const k = key('stale');
	await db()`INSERT INTO api_cache (key, value, expires_at) VALUES (${k}, ${db().json({ old: true })}, now() - interval '1 day')`;
	const r = await cached(k, async () => {
		throw new Error('upstream down');
	});
	expect(r).toEqual({ old: true });
});

test('cache: null fetch and no row → null', async () => {
	expect(await cached(key('none'), async () => null)).toBeNull();
});
