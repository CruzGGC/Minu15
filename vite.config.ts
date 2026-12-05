import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Só as páginas marcadas com prerender = true; as ferramentas são dinâmicas
			prerender: { crawl: false }
		})
	],
	test: {
		alias: { '$app/env/private': fileURLToPath(new URL('./tests/support/env.ts', import.meta.url)) },
		projects: [
			{ extends: true, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
			{
				extends: true,
				test: {
					name: 'db',
					include: ['tests/db/**/*.db.test.ts'],
					globalSetup: ['tests/db/setup.ts'],
					fileParallelism: false,
					env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/minu15_test' }
				}
			}
		]
	}
});
