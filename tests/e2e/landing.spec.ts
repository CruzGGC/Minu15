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

test('map tools open on Aveiro, centred beside the side panel', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 860 });
	for (const path of ['/mapa', '/localizador', '/censos']) {
		await page.goto(path);
		await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
		const view = await page.evaluate(() => {
			const m = (window as any).__map;
			return { ...m.getCenter(), zoom: m.getZoom(), left: m.getPadding().left };
		});
		expect(Math.abs(view.lng - -8.6538), path).toBeLessThan(0.01);
		expect(Math.abs(view.lat - 40.6405), path).toBeLessThan(0.01);
		expect(view.zoom, path).toBeGreaterThanOrEqual(12);
		expect(view.left, path).toBeGreaterThan(300);
	}
});

test('landing and tools use the Minu15 logo', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('.nav__logo img[src$="Minu15-mark.png"]').first()).toBeVisible();
	await page.goto('/mapa');
	await expect(page.locator('a.logo img[src$="Minu15-mark.png"]')).toBeVisible();
	await expect(page.locator('a.logo')).toContainText('Minu15');
});

test('tools section has a button for each tool', async ({ page }) => {
	await page.goto('/');
	const tools = page.locator('#ferramentas');
	for (const [name, href] of [
		['Abrir o mapa', '/mapa'],
		['Abrir o localizador', '/localizador'],
		['Explorar os Censos', '/censos']
	]) {
		await expect(tools.getByRole('link', { name })).toHaveAttribute('href', href);
	}
});

test('side panel lists show each type with its icon', async ({ page }) => {
	await page.goto('/mapa');
	await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
	await page.locator('details.category summary', { hasText: 'Saúde' }).click();
	await expect(page.locator('label.check', { hasText: 'Farmácias' }).locator('img.poi-icon')).toBeVisible();
	await page.locator('details.weights summary').click();
	await expect(page.locator('label.row', { hasText: 'Farmácias' }).locator('img.poi-icon')).toBeVisible();
	await page.goto('/localizador');
	await expect(page.locator('label.check', { hasText: 'Farmácias' }).locator('img.poi-icon')).toBeVisible();
});
