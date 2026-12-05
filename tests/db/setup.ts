import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { TEST_DATABASE_URL } from './url.ts';

// Prepara a base de dados de teste: extensões, api_cache e POIs de exemplo.
export default async function setup() {
	if (!new URL(TEST_DATABASE_URL).pathname.endsWith('_test')) {
		throw new Error(`Recusado: os testes de BD só correm numa base *_test (${TEST_DATABASE_URL})`);
	}
	const sql = postgres(TEST_DATABASE_URL, { onnotice: () => {} });
	try {
		await sql.file('db/init.sql');
		await sql.file('tests/fixtures/seed.sql');
		await sql.file('db/init.sql'); // como depois de npm run osm:import: índices nas tabelas OSM
	} finally {
		await sql.end();
	}
}
