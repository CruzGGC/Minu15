<script lang="ts">
	import type * as GeoJSON from 'geojson';
	import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
	import { GeoJSON as GeoJSONSource, HeatmapLayer, Marker } from 'svelte-maplibre';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import type { Mode } from '#lib/geo.ts';
	import Logo from '#lib/components/Logo.svelte';
	import BaseMap from '#lib/map/BaseMap.svelte';
	import type { PoiTypeId } from '#lib/poi.ts';
	import Criteria from './Criteria.svelte';
	import Results, { type TopLocation } from './Results.svelte';

	let map = $state<MapLibreMap>();
	let dark = $state(false);
	let start = $state<{ lat: number; lng: number } | null>(null);
	let needs = $state<Partial<Record<PoiTypeId, number>>>({});
	let mode = $state<Mode>('foot-walking');
	let minutes = $state(15);
	let heatmap = $state.raw<GeoJSON.FeatureCollection | null>(null);
	let top = $state.raw<TopLocation[] | null>(null);
	let selected = $state<number | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);

	const canRun = $derived(start !== null && Object.keys(needs).length > 0 && !loading);

	function setStart(p: { lat: number; lng: number }) {
		start = p;
	}

	async function run() {
		if (!start) return;
		loading = true;
		error = null;
		try {
			const res = await fetch('/api/localizador', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...start,
					mode,
					minutes,
					pois: Object.entries(needs).map(([type, importance]) => ({ type, importance }))
				})
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data.message ?? `HTTP ${res.status}`);
			heatmap = data.heatmap;
			top = data.top;
			selected = null;
		} catch (e) {
			error = `A análise falhou: ${(e as Error).message}`;
		} finally {
			loading = false;
		}
	}

	function choose(i: number) {
		selected = i;
		const loc = top![i];
		map?.flyTo({ center: [loc.lng, loc.lat], zoom: 15 });
	}
</script>

<svelte:head><title>Localizador Ideal — Minu15</title></svelte:head>

<main class="map-page">
	<BaseMap bind:map bind:dark onclick={(e: MapMouseEvent) => setStart(e.lngLat)} panel={336}>
		{#if heatmap}
			<GeoJSONSource id="heat" data={heatmap}>
				<HeatmapLayer
					paint={{
						'heatmap-weight': ['get', 'weight'],
						'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 8, 12, 14, 40],
						'heatmap-opacity': 0.7,
						'heatmap-color': [
							'interpolate',
							['linear'],
							['heatmap-density'],
							0,
							'rgba(13,116,128,0)',
							0.3,
							'rgba(13,116,128,0.35)',
							0.7,
							'#0d7480',
							1,
							dark ? '#a8dde1' : '#1f3038'
						]
					}}
				/>
			</GeoJSONSource>
		{/if}
		{#if start}
			<Marker lngLat={[start.lng, start.lat]}><div class="pin start" aria-label="Zona de pesquisa"></div></Marker>
		{/if}
		{#each top ?? [] as loc, i (i)}
			<Marker lngLat={[loc.lng, loc.lat]} onclick={() => choose(i)}>
				<div class="pin rank" class:active={selected === i}>{i + 1}</div>
			</Marker>
		{/each}
	</BaseMap>

	<aside class="panel">
		<Logo />
		<p class="hint">
			{start
				? `Zona: ${start.lat.toFixed(4)}, ${start.lng.toFixed(4)} — clique no mapa para mudar.`
				: 'Clique no mapa ou pesquise um local para escolher a zona (cerca de 20 km à volta).'}
		</p>
		<SearchBox
			onselect={(p) => {
				setStart({ lat: p.lat, lng: p.lon });
				map?.flyTo({ center: [p.lon, p.lat], zoom: 11 });
			}}
		/>
		<Criteria bind:needs bind:mode bind:minutes />
		<button type="button" class="run" disabled={!canRun} onclick={run}>
			{loading ? 'A analisar…' : 'Encontrar Locais Ideais'}
		</button>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
	</aside>

	{#if top}<Results {top} {selected} onselect={choose} />{/if}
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
		width: 320px;
		overflow: auto;
		background: var(--panel-color);
		border-radius: var(--border-radius);
		box-shadow: var(--box-shadow);
		padding: 16px 18px;
		z-index: 2;
	}
	.hint {
		color: var(--muted-color);
		font-size: 0.88rem;
	}
	.run {
		width: 100%;
		margin-top: 8px;
		padding: 11px;
		border: 0;
		border-radius: 10px;
		background: var(--primary-color);
		color: #fff;
		font: inherit;
		font-weight: 500;
		cursor: pointer;
	}
	.run:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.error {
		color: var(--danger-color);
		font-size: 0.88rem;
	}
	.pin.start {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--dark-color);
		border: 3px solid #fff;
	}
	.pin.rank {
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--panel-color);
		color: var(--link-color);
		border: 2px solid var(--primary-color);
		display: grid;
		place-items: center;
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
	}
	.pin.rank.active {
		background: var(--primary-color);
		color: #fff;
	}
	@media (max-width: 760px) {
		.panel {
			bottom: auto;
			right: 8px;
			left: 8px;
			top: 8px;
			width: auto;
			max-height: 50vh;
		}
	}
</style>
