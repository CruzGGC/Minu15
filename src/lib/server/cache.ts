import type postgres from 'postgres';
import { db } from './db.ts';

const THIRTY_DAYS = 2592000;

/**
 * Cache de respostas de APIs externas na tabela api_cache.
 * Se a API falhar, uma resposta expirada é melhor do que nenhuma.
 */
export async function cached<T>(
	key: string,
	fetcher: () => Promise<T | null>,
	ttlSeconds = THIRTY_DAYS
): Promise<T | null> {
	const sql = db();
	const [row] = await sql`SELECT value, expires_at > now() AS fresh FROM api_cache WHERE key = ${key}`;
	if (row?.fresh) return row.value as T;

	let value: T | null = null;
	try {
		value = await fetcher();
	} catch (e) {
		console.error(`Minu15: pedido para a cache "${key}" falhou`, e);
	}
	if (value === null || value === undefined) return (row?.value as T) ?? null;

	await sql`
		INSERT INTO api_cache (key, value, expires_at)
		VALUES (${key}, ${sql.json(value as postgres.JSONValue)}, now() + make_interval(secs => ${ttlSeconds}))
		ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at`;
	return value;
}

export async function clearCache(): Promise<void> {
	await db()`TRUNCATE api_cache`;
}
