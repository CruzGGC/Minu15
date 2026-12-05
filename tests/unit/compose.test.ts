import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the database port is published on localhost only', () => {
	const compose = readFileSync('docker-compose.yml', 'utf8');
	expect(compose).toMatch(/- "127\.0\.0\.1:5432:5432"/);
});
