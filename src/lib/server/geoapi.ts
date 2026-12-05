import { error } from '@sveltejs/kit';
import { GEOAPI_URL } from '$app/env/private';
import { cached } from './cache.ts';

const SEGMENT = /^[\p{L}\p{N} ,.'()_-]+$/u;

/** Caminho da GeoAPI.pt com cada segmento validado e codificado (as vírgulas ficam literais, como nas coordenadas). */
export function geoapiPath(segments: string[]): string {
	return segments
		.map((raw) => {
			const s = raw.trim();
			if (!s || s.includes('..') || !SEGMENT.test(s)) error(400, 'Caminho da GeoAPI inválido');
			return encodeURIComponent(s).replaceAll('%2C', ',');
		})
		.join('/');
}

/** GET à GeoAPI.pt com cache; null se falhar sem cópia em cache ou se a GeoAPI responder com { erro }. */
export async function geoapiGet<T = Record<string, unknown>>(path: string): Promise<T | null> {
	const url = `${GEOAPI_URL.replace(/\/$/, '')}/${path}${path.includes('?') ? '&' : '?'}json=1`;
	const data = await cached(`geoapi:${url}`, async () => {
		const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
		if (!res.ok) {
			console.error(`Minu15: GeoAPI falhou (${res.status}) para ${url}`);
			return null;
		}
		const json = await res.json();
		return json && typeof json === 'object' && 'erro' in json ? null : json;
	});
	if (!data || typeof data !== 'object' || 'erro' in data) return null;
	return data as T;
}

type Data = Record<string, unknown>;
const get = (...segments: string[]) => geoapiGet<Data>(geoapiPath(segments));

/** Freguesia de um ponto, com Censos, área e limite da freguesia completa. */
export async function gps(lat: number, lng: number): Promise<Data | null> {
	const coords = `${Math.round(lat * 1e6) / 1e6},${Math.round(lng * 1e6) / 1e6}`;
	const base = await get('gps', coords, 'base', 'detalhes');
	if (!base) return null;
	const municipio = (base.concelho ?? (base.detalhesMunicipio as Data | undefined)?.nome) as string | undefined;
	const freguesia = base.freguesia as string | undefined;
	const data: Data = { ...base, municipio };
	if (municipio && freguesia) {
		const detail = await get('municipio', municipio, 'freguesia', freguesia);
		if (detail) return { ...detail, ...data };
	}
	return data;
}

export async function freguesia(nome: string, municipio: string): Promise<Data | null> {
	const d = await get('municipio', municipio, 'freguesia', nome);
	return d && { freguesia: nome, municipio, ...d };
}

export async function municipio(nome: string): Promise<Data | null> {
	const d = await get('municipio', nome);
	return d && { municipio: nome, ...d };
}

export async function distrito(nome: string): Promise<Data | null> {
	const d = await get('distrito', nome);
	return d && { distrito: nome, ...d };
}

/** Só os nomes (a versão completa tem ~17 MB de geometrias). */
export const distritos = () => get('distritos', 'base');

export async function municipiosDoDistrito(nome: string) {
	const d = await get('distrito', nome, 'municipios');
	if (!d) return null;
	const list = (d.municipios as Data[] | undefined) ?? [];
	return {
		distrito: (d.distrito as string) ?? nome,
		municipios: list.map((m) => ({ nome: (m.nome as string) ?? '', codigoine: (m.codigoine as string) ?? null }))
	};
}

export async function freguesiasDoMunicipio(nome: string) {
	const d = await get('municipio', nome, 'freguesias');
	return d && { nome: (d.nome as string) ?? nome, freguesias: (d.freguesias as string[]) ?? [] };
}
