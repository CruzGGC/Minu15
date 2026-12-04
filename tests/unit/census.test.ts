import { expect, test } from 'vitest';
import { censusSummary, formatNumber, normalizeCensus2011 } from '#lib/census.ts';
import fixture from '../fixtures/census-2011.json';

test('normalizeCensus2011 derives the 2021 keys', () => {
	const n = normalizeCensus2011(fixture);
	expect(n.N_INDIVIDUOS).toBe(1000);
	expect(n.N_INDIVIDUOS_0_14).toBe(40 + 45 + 38 + 70 - 60);
	expect(n.N_INDIVIDUOS_15_24).toBe(110);
	expect(n.N_INDIVIDUOS_25_64).toBe(550);
	expect(n.N_EDIFICIOS_3_OU_MAIS_PISOS).toBe(260 - 200);
	expect(n.N_ALOJAMENTOS_FAM_CLASS_VAGOS_OU_RESID_SECUNDARIA).toBe(170);
	expect(n.N_ADP_3_OU_MAIS_PESSOAS).toBe(160);
	expect(n.N_EDIFICIOS_CONSTR_ANTES_1945).toBe(30);
	expect(n.N_EDIFICIOS_CONSTR_1946_1980).toBe(120);
	expect(n.N_EDIFICIOS_CONSTR_1981_2000).toBe(75);
	expect(n.N_EDIFICIOS_CONSTR_2001_2010).toBe(35);
});

test('input that is not 2011 data is returned unchanged', () => {
	const c = { N_INDIVIDUOS: 5 };
	expect(normalizeCensus2011(c)).toEqual(c);
});

test('a missing source key omits only that output key', () => {
	const { N_EDIFICIOS_1OU2_PISOS: _, ...partial } = fixture;
	const n = normalizeCensus2011(partial);
	expect(n).not.toHaveProperty('N_EDIFICIOS_3_OU_MAIS_PISOS');
	expect(n).not.toHaveProperty('N_EDIFICIOS_1_OU_2_PISOS');
	expect(n.N_INDIVIDUOS_0_14).toBe(133);
});

test('censusSummary reads 2021 keys', () => {
	expect(
		censusSummary({
			N_INDIVIDUOS: 900,
			N_EDIFICIOS_CLASSICOS: 250,
			N_ALOJAMENTOS_TOTAL: 610,
			N_INDIVIDUOS_0_14: 120,
			N_INDIVIDUOS_25_64: 500,
			N_INDIVIDUOS_65_OU_MAIS: 230
		})
	).toEqual({ populacao: 900, edificios: 250, alojamentos: 610, jovens: 120, ativos: 500, idosos: 230 });
});

test('formatNumber uses . for thousands', () => {
	expect(formatNumber(12345)).toBe('12.345');
	expect(formatNumber(1234567)).toBe('1.234.567');
	expect(formatNumber(999)).toBe('999');
});
