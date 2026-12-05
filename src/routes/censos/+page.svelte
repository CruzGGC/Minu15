<script lang="ts">
	import type * as GeoJSON from 'geojson';
	import type { MapMouseEvent } from 'maplibre-gl';
	import { onMount } from 'svelte';
	import { FillLayer, GeoJSON as GeoJSONSource, LineLayer } from 'svelte-maplibre';
	import { bbox } from '#lib/geo.ts';
	import BaseMap from '#lib/map/BaseMap.svelte';
	import Sidebar, { type Selection } from './Sidebar.svelte';

	let distritos = $state<string[]>([]);
	let municipios = $state<string[]>([]);
	let freguesias = $state<string[]>([]);
	let distrito = $state('');
	let municipio = $state('');
	let freguesia = $state('');
	let sel = $state.raw<Selection | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let seq = 0;

	const enc = encodeURIComponent;

	async function api<T>(path: string): Promise<T> {
		const res = await fetch(`/api/geoapi/${path}`);
		const data = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(data.message ?? 'A GeoAPI.pt não respondeu');
		return data as T;
	}

	onMount(async () => {
		distritos = await api<string[]>('distritos/base').catch((e: Error) => {
			error = e.message;
			return [];
		});
	});

	const loadMunicipios = (d: string) =>
		api<{ municipios: { nome: string }[] }>(`distrito/${enc(d)}/municipios`).then((r) => {
			if (d === distrito) municipios = r.municipios.map((m) => m.nome);
		});
	const loadFreguesias = (m: string) =>
		api<{ freguesias: string[] }>(`municipio/${enc(m)}/freguesias`).then((r) => {
			if (m === municipio) freguesias = r.freguesias;
		});

	/** Carrega os dados de uma seleção; só a mais recente é mostrada. */
	async function show(make: () => Promise<Selection & { names?: { d: string; m: string; f: string } }>) {
		const mine = ++seq;
		loading = true;
		error = null;
		try {
			const { names, ...s } = await make();
			if (mine !== seq) return;
			sel = s;
			if (names) {
				// Clique no mapa: os seletores passam a mostrar a freguesia clicada
				[distrito, municipio, freguesia] = [names.d, names.m, names.f];
				void loadMunicipios(names.d).catch(() => {});
				void loadFreguesias(names.m).catch(() => {});
			}
		} catch (e) {
			if (mine === seq) error = (e as Error).message;
		} finally {
			if (mine === seq) loading = false;
		}
	}

	async function onDistrito() {
		municipio = freguesia = '';
		municipios = freguesias = [];
		if (!distrito) return;
		const d = distrito;
		void loadMunicipios(d).catch(() => {});
		await show(async () => ({
			tipo: 'distrito',
			nome: `Distrito de ${d}`,
			href: `/censos/distrito/${enc(d)}`,
			data: await api(`distrito/${enc(d)}`)
		}));
	}

	async function onMunicipio() {
		freguesia = '';
		freguesias = [];
		if (!municipio) return;
		const m = municipio;
		void loadFreguesias(m).catch(() => {});
		await show(async () => ({
			tipo: 'municipio',
			nome: `Município de ${m}`,
			href: `/censos/municipio/${enc(m)}`,
			data: await api(`municipio/${enc(m)}`)
		}));
	}

	async function onFreguesia() {
		if (!freguesia) return;
		const f = freguesia;
		const m = municipio;
		await show(async () => ({
			tipo: 'freguesia',
			nome: `Freguesia de ${f}`,
			href: `/censos/freguesia/${enc(f)}?municipio=${enc(m)}`,
			data: await api(`municipio/${enc(m)}/freguesia/${enc(f)}`)
		}));
	}

	async function onMapClick(e: MapMouseEvent) {
		const { lat, lng } = e.lngLat;
		const coords = `${lat.toFixed(6)},${lng.toFixed(6)}`;
		await show(async () => {
			const base = await api<Record<string, string>>(`gps/${coords}/base/detalhes`);
			const m = base.concelho;
			const f = base.freguesia;
			if (!m || !f) throw new Error('Este ponto não pertence a nenhuma freguesia portuguesa.');
			const data = await api<Record<string, unknown>>(`municipio/${enc(m)}/freguesia/${enc(f)}`);
			return {
				tipo: 'gps',
				nome: `Freguesia de ${f}`,
				href: `/censos/freguesia/${enc(f)}?municipio=${enc(m)}`,
				data,
				names: { d: base.distrito ?? '', m, f }
			};
		});
	}

	const boundary = $derived((sel?.data.geojson ?? null) as GeoJSON.Feature | null);
	const bounds = $derived(boundary ? bbox(boundary) : undefined);
</script>

<svelte:head><title>Censos — Minu15</title></svelte:head>

<main class="map-page">
	<BaseMap {bounds} onclick={onMapClick}>
		{#if boundary}
			<GeoJSONSource id="boundary" data={boundary}>
				<FillLayer paint={{ 'fill-color': '#0d7480', 'fill-opacity': 0.12 }} />
				<LineLayer paint={{ 'line-color': '#0d7480', 'line-width': 2 }} />
			</GeoJSONSource>
		{/if}
	</BaseMap>

	<aside class="panel">
		<a href="/" class="logo"><img src="/images/Minu15.png" alt="Minu15" /></a>
		<h1>Dados dos Censos</h1>
		<p class="hint">Censos 2011 e 2021 por distrito, município e freguesia.</p>

		<label>
			Distrito
			<select bind:value={distrito} onchange={onDistrito}>
				<option value="">Escolha…</option>
				{#each distritos as d (d)}<option value={d}>{d}</option>{/each}
			</select>
		</label>
		<label>
			Município
			<select bind:value={municipio} onchange={onMunicipio} disabled={!municipios.length}>
				<option value="">Escolha…</option>
				{#each municipios as m (m)}<option value={m}>{m}</option>{/each}
			</select>
		</label>
		<label>
			Freguesia
			<select bind:value={freguesia} onchange={onFreguesia} disabled={!freguesias.length}>
				<option value="">Escolha…</option>
				{#each freguesias as f (f)}<option value={f}>{f}</option>{/each}
			</select>
		</label>

		<div class="results">
			<Sidebar {sel} {loading} {error} />
		</div>
	</aside>
</main>

<style>
	.map-page {
		position: fixed;
		inset: 0;
	}
	.panel {
		position: absolute;
		top: 16px;
		left: 16px;
		bottom: 16px;
		width: 340px;
		overflow: auto;
		background: #fff;
		border-radius: var(--border-radius);
		box-shadow: var(--box-shadow);
		padding: 16px 18px;
		z-index: 2;
	}
	.logo img {
		height: 36px;
	}
	h1 {
		font-size: 1.2rem;
		margin: 10px 0 2px;
	}
	.hint {
		color: var(--muted-color);
		font-size: 0.88rem;
		margin: 0 0 12px;
	}
	label {
		display: grid;
		gap: 4px;
		font-size: 0.85rem;
		color: var(--muted-color);
		margin-bottom: 10px;
	}
	select {
		font: inherit;
		color: var(--text-color);
		padding: 8px 10px;
		border: 1px solid var(--line-color);
		border-radius: 8px;
		background: #fff;
	}
	.results {
		border-top: 1px solid var(--line-color);
		padding-top: 14px;
		margin-top: 6px;
	}
	@media (max-width: 760px) {
		.panel {
			bottom: auto;
			right: 8px;
			left: 8px;
			top: 8px;
			width: auto;
			max-height: 55vh;
		}
	}
</style>
