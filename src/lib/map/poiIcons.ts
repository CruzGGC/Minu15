import {
	Baby,
	Banknote,
	Dumbbell,
	FireExtinguisher,
	GraduationCap,
	Hospital,
	Landmark,
	Library,
	Mail,
	Palette,
	Pill,
	School,
	Shield,
	ShoppingBag,
	ShoppingCart,
	Siren,
	Stethoscope,
	Theater,
	Toothbrush,
	Trees,
	UtensilsCrossed
} from 'lucide-static';
import type { CustomImageSpec } from 'svelte-maplibre';
import { POI_TYPES, type PoiTypeId } from '#lib/poi.ts';

/** Ícone Lucide (ISC) de cada tipo de POI. */
const ICONS = {
	hospitals: Hospital,
	health_centers: Stethoscope,
	pharmacies: Pill,
	dentists: Toothbrush,
	schools: School,
	universities: GraduationCap,
	kindergartens: Baby,
	libraries: Library,
	supermarkets: ShoppingCart,
	malls: ShoppingBag,
	restaurants: UtensilsCrossed,
	atms: Banknote,
	police: Shield,
	fire_stations: FireExtinguisher,
	civil_protection: Siren,
	city_halls: Landmark,
	post_offices: Mail,
	museums: Palette,
	theaters: Theater,
	sports: Dumbbell,
	parks: Trees
} satisfies Record<PoiTypeId, string>;

/** Marcador: círculo com a cor da categoria e o ícone a branco (32 px, desenhado a 2×). */
export function poiIconSvg(type: PoiTypeId, color: string): string {
	const inner = ICONS[type].replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
	return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">
<circle cx="16" cy="16" r="14" fill="${color}" stroke="#fff" stroke-width="2"/>
<g transform="translate(8.5 8.5) scale(0.625)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>
</svg>`;
}

/** O marcador como data URL, para usar num <img>. */
export const poiIconUrl = (type: PoiTypeId, color: string) =>
	`data:image/svg+xml;charset=utf-8,${encodeURIComponent(poiIconSvg(type, color))}`;

/** Imagens prontas para o MapLibre, uma por tipo de POI (id = tipo). Só no browser. */
export async function loadPoiIcons(): Promise<CustomImageSpec[]> {
	return Promise.all(
		POI_TYPES.map(async (t) => {
			const img = new Image(64, 64);
			img.src = poiIconUrl(t.id, t.color);
			await img.decode();
			return { id: t.id, data: img, options: { pixelRatio: 2 } };
		})
	);
}
