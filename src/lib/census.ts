// Dados dos Censos (GeoAPI.pt): 2011 usa outros nomes e faixas; normaliza-os para as chaves de 2021.

export type Census = Record<string, number | string | null | undefined>;

const num = (v: unknown): number | undefined => {
	const n = typeof v === 'string' ? Number(v) : v;
	return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

/** Acrescenta aos Censos 2011 as chaves equivalentes de 2021, para a página e os gráficos funcionarem igual. */
export function normalizeCensus2011<T extends Census>(c: T): T & Record<string, number> {
	if (!c || num(c.N_INDIVIDUOS_RESIDENT) === undefined) return c as T & Record<string, number>;
	const sum = (...keys: string[]) => {
		let total = 0;
		for (const k of keys) {
			const v = num(c[k]);
			if (v === undefined) return undefined;
			total += v;
		}
		return total;
	};
	const sub = (a?: number, b?: number) => (a === undefined || b === undefined ? undefined : a - b);

	const map: Record<string, number | undefined> = {
		N_INDIVIDUOS: sum('N_INDIVIDUOS_RESIDENT'),
		N_INDIVIDUOS_H: sum('N_INDIVIDUOS_RESIDENT_H'),
		N_INDIVIDUOS_M: sum('N_INDIVIDUOS_RESIDENT_M'),
		// 2011 tem as faixas 10-13 e 14-19; a idade 14 = (14-19) - (15-19)
		N_INDIVIDUOS_0_14: sub(
			sum('N_INDIVIDUOS_RESIDENT_0A4', 'N_INDIVIDUOS_RESIDENT_5A9', 'N_INDIVIDUOS_RESIDENT_10A13', 'N_INDIVIDUOS_RESIDENT_14A19'),
			sum('N_INDIVIDUOS_RESIDENT_15A19')
		),
		N_INDIVIDUOS_15_24: sum('N_INDIVIDUOS_RESIDENT_15A19', 'N_INDIVIDUOS_RESIDENT_20A24'),
		N_INDIVIDUOS_25_64: sum('N_INDIVIDUOS_RESIDENT_25A64'),
		N_INDIVIDUOS_65_OU_MAIS: sum('N_INDIVIDUOS_RESIDENT_65'),
		N_ALOJAMENTOS_TOTAL: sum('N_ALOJAMENTOS'),
		N_ALOJAMENTOS_FAM_CLASS_RHABITUAL: sum('N_CLASSICOS_RES_HABITUAL'),
		N_ALOJAMENTOS_FAM_CLASS_VAGOS_OU_RESID_SECUNDARIA: sub(
			sum('N_ALOJAMENTOS_FAM_CLASSICOS'),
			sum('N_CLASSICOS_RES_HABITUAL')
		),
		N_RHABITUAL_PROP_OCUP: sum('N_RES_HABITUAL_PROP_OCUP'),
		N_RHABITUAL_ARRENDADOS: sum('N_RES_HABITUAL_ARREND'),
		N_AGREGADOS_DOMESTICOS_PRIVADOS: sum('N_FAMILIAS_CLASSICAS'),
		N_ADP_1_OU_2_PESSOAS: sum('N_FAMILIAS_CLASSICAS_1OU2_PESS'),
		N_ADP_3_OU_MAIS_PESSOAS: sub(sum('N_FAMILIAS_CLASSICAS'), sum('N_FAMILIAS_CLASSICAS_1OU2_PESS')),
		N_EDIFICIOS_1_OU_2_PISOS: sum('N_EDIFICIOS_1OU2_PISOS'),
		N_EDIFICIOS_3_OU_MAIS_PISOS: sub(sum('N_EDIFICIOS_CLASSICOS'), sum('N_EDIFICIOS_1OU2_PISOS')),
		N_EDIFICIOS_CONSTR_ANTES_1945: sum('N_EDIFICIOS_CONSTR_ANTES_1919', 'N_EDIFICIOS_CONSTR_1919A1945'),
		N_EDIFICIOS_CONSTR_1946_1980: sum(
			'N_EDIFICIOS_CONSTR_1946A1960',
			'N_EDIFICIOS_CONSTR_1961A1970',
			'N_EDIFICIOS_CONSTR_1971A1980'
		),
		N_EDIFICIOS_CONSTR_1981_2000: sum(
			'N_EDIFICIOS_CONSTR_1981A1990',
			'N_EDIFICIOS_CONSTR_1991A1995',
			'N_EDIFICIOS_CONSTR_1996A2000'
		),
		N_EDIFICIOS_CONSTR_2001_2010: sum('N_EDIFICIOS_CONSTR_2001A2005', 'N_EDIFICIOS_CONSTR_2006A2011')
	};
	const derived = Object.fromEntries(Object.entries(map).filter(([, v]) => v !== undefined));
	return { ...c, ...derived } as T & Record<string, number>;
}

/** Valor numérico da primeira chave presente. */
export function pick(c: Census | null | undefined, ...keys: string[]): number | undefined {
	for (const k of keys) {
		const v = num(c?.[k]);
		if (v !== undefined) return v;
	}
	return undefined;
}

export function censusSummary(c: Census) {
	return {
		populacao: pick(c, 'N_INDIVIDUOS_RESIDENT', 'N_INDIVIDUOS'),
		edificios: pick(c, 'N_EDIFICIOS_CLASSICOS', 'N_EDIFICIOS'),
		alojamentos: pick(c, 'N_ALOJAMENTOS_TOTAL', 'N_ALOJAMENTOS'),
		jovens: pick(c, 'N_INDIVIDUOS_0_14'),
		ativos: pick(c, 'N_IND_RESID_EMPREGADOS', 'N_INDIVIDUOS_25_64', 'N_INDIVIDUOS_RESIDENT_25A64'),
		idosos: pick(c, 'N_INDIVIDUOS_65_OU_MAIS', 'N_INDIVIDUOS_RESIDENT_65')
	};
}

/** Formato português com ponto nos milhares (como na versão anterior). */
export function formatNumber(n: number): string {
	return Math.round(n)
		.toString()
		.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
