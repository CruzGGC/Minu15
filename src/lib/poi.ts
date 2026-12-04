// Definição única dos tipos de POI, filtros OSM, pesos e fórmulas de pontuação (cliente e servidor).

export type CategoryId = 'saude' | 'educacao' | 'comercio' | 'seguranca' | 'administracao' | 'lazer';
export type OsmColumn = 'amenity' | 'shop' | 'leisure' | 'tourism' | 'office';

export const CATEGORIES = [
	{ id: 'saude', label: 'Saúde', color: '#c2410c' },
	{ id: 'educacao', label: 'Educação', color: '#1d4ed8' },
	{ id: 'comercio', label: 'Comércio e Serviços', color: '#b45309' },
	{ id: 'seguranca', label: 'Segurança e Emergência', color: '#be123c' },
	{ id: 'administracao', label: 'Administração Pública', color: '#6d28d9' },
	{ id: 'lazer', label: 'Cultura e Lazer', color: '#15803d' }
] as const satisfies readonly { id: CategoryId; label: string; color: string }[];

const TYPES = [
	['hospitals', 'saude', 'Hospitais', 10, { amenity: ['hospital'] }],
	['health_centers', 'saude', 'Centros de Saúde', 8, { amenity: ['clinic', 'doctors'] }],
	['pharmacies', 'saude', 'Farmácias', 7, { amenity: ['pharmacy'] }],
	['dentists', 'saude', 'Clínicas Dentárias', 5, { amenity: ['dentist'] }],
	['schools', 'educacao', 'Escolas Primárias e Secundárias', 9, { amenity: ['school'] }],
	['universities', 'educacao', 'Universidades e Institutos', 6, { amenity: ['university', 'college'] }],
	['kindergartens', 'educacao', 'Jardins de Infância e Creches', 7, { amenity: ['kindergarten', 'childcare'] }],
	['libraries', 'educacao', 'Bibliotecas', 5, { amenity: ['library'] }],
	['supermarkets', 'comercio', 'Supermercados', 10, { shop: ['supermarket', 'convenience', 'grocery'] }],
	['malls', 'comercio', 'Centros Comerciais', 6, { shop: ['mall'], amenity: ['marketplace'] }],
	['restaurants', 'comercio', 'Restaurantes e Cafés', 7, { amenity: ['restaurant', 'cafe', 'bar', 'fast_food'] }],
	['atms', 'comercio', 'Caixas de Multibanco', 6, { amenity: ['atm', 'bank'] }],
	['police', 'seguranca', 'Polícia', 8, { amenity: ['police'] }],
	['fire_stations', 'seguranca', 'Quartéis de Bombeiros', 7, { amenity: ['fire_station'] }],
	[
		'civil_protection',
		'seguranca',
		'Serviços Governamentais Públicos',
		5,
		{
			office: ['government'],
			amenity: ['public_building', 'rescue_station', 'ambulance_station', 'emergency_service']
		}
	],
	['city_halls', 'administracao', 'Câmaras Municipais', 4, { amenity: ['townhall'] }],
	['post_offices', 'administracao', 'Correios', 5, { amenity: ['post_office'] }],
	['museums', 'lazer', 'Museus', 3, { tourism: ['museum'], amenity: ['arts_centre'] }],
	['theaters', 'lazer', 'Teatros', 3, { amenity: ['theatre', 'cinema'] }],
	[
		'sports',
		'lazer',
		'Ginásios e Centros Desportivos',
		6,
		{ leisure: ['sports_centre', 'stadium', 'pitch', 'swimming_pool', 'fitness_centre', 'fitness_station'] }
	],
	['parks', 'lazer', 'Parques', 8, { leisure: ['park', 'garden', 'playground'] }]
] as const satisfies readonly [string, CategoryId, string, number, Partial<Record<OsmColumn, readonly string[]>>][];

export type PoiTypeId = (typeof TYPES)[number][0];

export interface PoiType {
	id: PoiTypeId;
	category: CategoryId;
	label: string;
	color: string;
	defaultWeight: number;
	/** Entradas combinadas com OR: coluna IN valores */
	filter: Array<{ column: OsmColumn; values: string[] }>;
}

export const POI_TYPES: readonly PoiType[] = TYPES.map(([id, category, label, defaultWeight, f]) => ({
	id,
	category,
	label,
	color: CATEGORIES.find((c) => c.id === category)!.color,
	defaultWeight,
	filter: Object.entries(f).map(([column, values]) => ({
		column: column as OsmColumn,
		values: [...(values as readonly string[])]
	}))
}));

export const POI_TYPE_IDS: readonly PoiTypeId[] = POI_TYPES.map((t) => t.id);
const BY_ID = new Map(POI_TYPES.map((t) => [t.id, t]));

export function isPoiTypeId(x: unknown): x is PoiTypeId {
	return typeof x === 'string' && BY_ID.has(x as PoiTypeId);
}

export function poiType(id: PoiTypeId): PoiType {
	return BY_ID.get(id)!;
}

/** Pesos guardados (strings do localStorage) → 1–10; inválido ou em falta → peso por omissão. */
export function parseWeights(raw: Partial<Record<PoiTypeId, string | null>>): Record<PoiTypeId, number> {
	const out = {} as Record<PoiTypeId, number>;
	for (const t of POI_TYPES) {
		const n = parseInt(raw[t.id] ?? '', 10);
		out[t.id] = Number.isNaN(n) ? t.defaultWeight : Math.min(10, Math.max(1, n));
	}
	return out;
}

function timeFactor(minutes: number): number {
	if (minutes < 15) return 1 + ((15 - minutes) / 15) * 0.3;
	if (minutes > 15) return 1 - ((minutes - 15) / 15) * 0.2;
	return 1;
}

/** Pontuação 0–100 do mapa: até 3 POIs por tipo, bónus de diversidade, ajuste pelo tempo e serviços essenciais. */
export function accessibilityScore(
	counts: Partial<Record<PoiTypeId, number>>,
	selected: readonly PoiTypeId[],
	weights: Record<PoiTypeId, number>,
	minutes: number
): { score: number; poiCount: number; categories: number; hasEssentialServices: boolean } {
	const has = (t: PoiTypeId) => (counts[t] ?? 0) > 0;
	const hasEssentialServices =
		(has('hospitals') || has('health_centers') || has('pharmacies')) &&
		(has('supermarkets') || has('restaurants')) &&
		(has('schools') || has('kindergartens'));

	let total = 0;
	let max = 0;
	let poiCount = 0;
	const present = new Set<CategoryId>();
	for (const t of new Set(selected)) {
		const weight = weights[t];
		max += weight * 3;
		const count = counts[t] ?? 0;
		if (count > 0) {
			present.add(poiType(t).category);
			total += weight * Math.min(count, 3);
			poiCount += count;
		}
	}
	if (max === 0) return { score: 0, poiCount: 0, categories: 0, hasEssentialServices };

	let score = Math.round((total / max) * 80 + (present.size / CATEGORIES.length) * 20);
	score = Math.round(score * timeFactor(minutes));
	score = Math.max(0, Math.min(100, score));
	if (!hasEssentialServices) score = Math.round(score * 0.8);
	return { score, poiCount, categories: present.size, hasEssentialServices };
}

const LABELS: [number, string][] = [
	[90, 'Excelente'],
	[80, 'Muito Bom'],
	[70, 'Bom'],
	[60, 'Satisfatório'],
	[50, 'Médio'],
	[40, 'Básico'],
	[30, 'Limitado'],
	[20, 'Fraco'],
	[10, 'Muito Fraco']
];

export function scoreLabel(score: number): string {
	return LABELS.find(([min]) => score >= min)?.[1] ?? 'Insuficiente';
}

/** Pontuação de uma célula do Localizador: decaimento linear com a distância, ponderado pela importância (1–5). */
export function idealCellScore(
	nearest: Partial<Record<PoiTypeId, number | null>>,
	importance: Partial<Record<PoiTypeId, number>>,
	maxDistance: number
): {
	total: number;
	details: Array<{ type: PoiTypeId; score: number; maxScore: number; distance: number | null }>;
} {
	let sum = 0;
	let sumMax = 0;
	const details = (Object.keys(importance) as PoiTypeId[]).map((type) => {
		const maxScore = importance[type]! * 25;
		const d = nearest[type] ?? null;
		const score = d === null || d > maxDistance ? 0 : ((maxDistance - d) / maxDistance) * maxScore;
		sum += score;
		sumMax += maxScore;
		return { type, score, maxScore, distance: d };
	});
	return { total: sumMax === 0 ? 0 : (sum / sumMax) * 100, details };
}
