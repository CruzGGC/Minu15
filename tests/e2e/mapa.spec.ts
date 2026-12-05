import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const ors = JSON.parse(readFileSync('tests/fixtures/ors-lisboa.json', 'utf8'));
const CENTRE = { lng: -9.1427, lat: 38.7369 };

async function openAtSeedCentre(page: Page) {
	await page.route('**/api/geoapi/**', (r) => r.fulfill({ json: { concelho: 'Lisboa', freguesia: 'Arroios' } }));
	await page.goto('/mapa');
	await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
	await page.evaluate((c) => (window as any).__map.jumpTo({ center: [c.lng, c.lat], zoom: 14 }), CENTRE);
}

async function clickMapCentre(page: Page) {
	const box = (await page.locator('canvas.maplibregl-canvas').boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test('click → area, counts, score', async ({ page }) => {
	await page.route('**/api/isocrona', (r) => r.fulfill({ json: ors }));
	await openAtSeedCentre(page);
	await clickMapCentre(page);
	const stats = page.getByTestId('stats-panel');
	await expect(stats.getByRole('listitem').filter({ hasText: 'Farmácias' })).toContainText('2');
	await expect(stats.getByRole('listitem').filter({ hasText: 'Farmácias' }).locator('img.poi-icon')).toBeVisible();
	const score = Number(await page.getByTestId('score').textContent());
	expect(score).toBeGreaterThanOrEqual(0);
	expect(score).toBeLessThanOrEqual(100);
	await expect(page.getByTestId('score-label')).not.toBeEmpty();
	await expect(stats).toContainText('Arroios');
	// The GeoJSON worker fills the source asynchronously, after the panel renders
	await expect
		.poll(() => page.evaluate(() => (window as any).__map.querySourceFeatures('area').length))
		.toBeGreaterThan(0);
	// POIs are drawn as icons (one image per type), not coloured dots
	const icons = await page.evaluate(() => {
		const m = (window as any).__map;
		return { layer: m.getLayer('pois-points')?.type, pharmacy: m.hasImage('pharmacies'), park: m.hasImage('parks') };
	});
	expect(icons).toEqual({ layer: 'symbol', pharmacy: true, park: true });
});

test('ORS failure → circle fallback', async ({ page }) => {
	await page.route('**/api/isocrona', (r) => r.fulfill({ status: 502, json: { message: 'O serviço de isócronas falhou: x' } }));
	await openAtSeedCentre(page);
	await clickMapCentre(page);
	await expect(page.getByText('Não foi possível calcular a isócrona; a mostrar um raio aproximado.')).toBeVisible();
	await expect(page.getByTestId('stats-panel').getByRole('listitem').filter({ hasText: 'Farmácias' })).toContainText('2');
});

const hydrated = (page: Page) =>
	page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });

test('weights persist', async ({ page }) => {
	await page.goto('/mapa');
	await hydrated(page);
	await page.getByText('Configurações').click();
	await page.getByLabel('Peso de Farmácias').fill('3');
	await page.getByLabel('Peso de Farmácias').blur();
	await page.reload();
	await hydrated(page);
	await page.getByText('Configurações').click();
	await expect(page.getByLabel('Peso de Farmácias')).toHaveValue('3');
});
