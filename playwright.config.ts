import { defineConfig } from '@playwright/test';

// Os testes e2e usam a base de dados de teste (minu15_test, preenchida por npm run test:db).
const DATABASE_URL =
	process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/minu15_test';

export default defineConfig({
	testDir: 'tests/e2e',
	timeout: 60_000,
	use: { baseURL: 'http://localhost:5199', channel: 'chromium' },
	webServer: {
		command: 'npx vite dev --port 5199 --strictPort',
		port: 5199,
		reuseExistingServer: false,
		env: { DATABASE_URL, ORS_API_KEY: 'e2e-placeholder' }
	}
});
