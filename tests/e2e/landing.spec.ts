import { expect, test } from '@playwright/test';

test('landing page links to the three tools', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Mapa do que fica a 15 minutos, em Portugal'
	);
	for (const href of ['/mapa', '/localizador', '/censos']) {
		expect(await page.locator(`a[href="${href}"]`).count()).toBeGreaterThan(0);
	}
	expect(await page.locator('a[href$=".php"]').count()).toBe(0);
});

test('map page renders a MapLibre canvas', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	await page.goto('/mapa');
	await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
	await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
	expect(errors).toEqual([]);
});
