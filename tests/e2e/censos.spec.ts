import { expect, test } from '@playwright/test';

// Usa a GeoAPI.pt real (precisa de internet); OFFLINE=1 salta estes testes.
test.skip(!!process.env.OFFLINE, 'sem rede');

test('pick a parish → boundary, summary and report link', async ({ page }) => {
	await page.goto('/censos');
	await page.waitForFunction(() => (window as any).__map?.loaded(), null, { timeout: 30_000 });
	await page.getByLabel('Distrito').selectOption('Lisboa');
	await page.getByLabel('Município').selectOption('Lisboa');
	await page.getByLabel('Freguesia').selectOption('Arroios');

	const sidebar = page.getByTestId('census-sidebar');
	await expect(sidebar).toContainText('População', { timeout: 30_000 });
	await expect
		.poll(() => page.evaluate(() => (window as any).__map.querySourceFeatures('boundary').length))
		.toBeGreaterThan(0);

	await sidebar.getByRole('link', { name: 'Ver relatório completo' }).click();
	await expect(page).toHaveURL(/\/censos\/freguesia\/Arroios\?municipio=Lisboa$/);
	await expect(page.getByRole('heading', { name: 'Dados Demográficos' })).toBeVisible();
});

test('municipality report shows all five sections and charts', async ({ page }) => {
	await page.goto('/censos/municipio/Lisboa');
	for (const h of [
		'Dados Demográficos',
		'Características da Habitação',
		'Características dos Edifícios',
		'Comparação Censos 2011-2021',
		'Dados Administrativos'
	]) {
		await expect(page.getByRole('heading', { name: h })).toBeVisible();
	}
	await expect(page.locator('canvas').first()).toBeVisible();
});

test('parish without municipality → error message', async ({ page }) => {
	const res = await page.goto('/censos/freguesia/Arroios');
	expect(res?.status()).toBe(400);
	await expect(page.getByText('Para visualizar dados de uma freguesia, é necessário especificar o município.')).toBeVisible();
});
