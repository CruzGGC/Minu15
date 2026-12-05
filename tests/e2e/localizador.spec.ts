import { expect, test } from '@playwright/test';

test('pick start, choose types → heatmap and top results', async ({ page }) => {
	await page.goto('/localizador');
	await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
	await page.evaluate(() => (window as any).__map.jumpTo({ center: [-9.1427, 38.7369], zoom: 14 }));
	const box = (await page.locator('canvas.maplibregl-canvas').boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

	await page.getByLabel('Farmácias', { exact: true }).check();
	await page.getByText('Educação', { exact: true }).click();
	await page.getByLabel('Escolas Primárias e Secundárias', { exact: true }).check();
	await page.getByRole('button', { name: 'Encontrar Locais Ideais' }).click();

	const results = page.getByTestId('results').locator('ol > li');
	await expect(results.first()).toBeVisible({ timeout: 30_000 });
	expect(await results.count()).toBeLessThanOrEqual(5);
	await expect(results.first()).toContainText('/100');
	await expect(page.getByText('Distâncias em linha reta — uma estimativa, não o tempo real de percurso.')).toBeVisible();
	const heat = await page.evaluate(() => (window as any).__map.querySourceFeatures('heat').length);
	expect(heat).toBeGreaterThan(0);
});

test('non-JSON server error → Portuguese message', async ({ page }) => {
	await page.route('**/api/localizador', (r) => r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad Gateway</h1>' }));
	await page.goto('/localizador');
	await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
	const box = (await page.locator('canvas.maplibregl-canvas').boundingBox())!;
	await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
	await page.getByLabel('Farmácias', { exact: true }).check();
	await page.getByRole('button', { name: 'Encontrar Locais Ideais' }).click();
	await expect(page.getByText('A análise falhou: HTTP 502')).toBeVisible();
});
