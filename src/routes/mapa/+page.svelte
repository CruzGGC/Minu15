<script lang="ts">
	import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
	import { onMount } from 'svelte';
	import { CircleLayer, FillLayer, GeoJSON, LineLayer, Marker, Popup, SymbolLayer, type CustomImageSpec } from 'svelte-maplibre';
	import Logo from '#lib/components/Logo.svelte';
	import BaseMap from '#lib/map/BaseMap.svelte';
	import { loadPoiIcons } from '#lib/map/poiIcons.ts';
	import { poiType, type PoiTypeId } from '#lib/poi.ts';
	import Controls from './Controls.svelte';
	import StatsPanel from './StatsPanel.svelte';
	import WeightsPanel from './WeightsPanel.svelte';
	import { MapState } from './state.svelte.ts';

	const s = new MapState();
	let map = $state<MapLibreMap>();
	let dark = $state(false);
	let statsOpen = $state(false);

	let icons = $state.raw<CustomImageSpec[]>([]);

	onMount(() => {
		s.loadWeights(localStorage);
		loadPoiIcons().then((i) => (icons = i), (e) => console.warn('Minu15: ícones dos POIs não carregaram', e));
	});

	const POI_LAYERS = ['pois-points', 'pois-clusters'];

	function analyse(p: { lat: number; lng: number }) {
		statsOpen = true;
		void s.analyse(p);
	}

	function onMapClick(e: MapMouseEvent) {
		// Clicar num POI ou num grupo não muda o ponto de partida
		const layers = POI_LAYERS.filter((id) => map?.getLayer(id));
		if (layers.length && map?.queryRenderedFeatures(e.point, { layers }).length) return;
		analyse(e.lngLat);
	}

	function goTo(p: { lat: number; lng: number }) {
		map?.flyTo({ center: [p.lng, p.lat], zoom: 14 });
		analyse(p);
	}

	const directions = (c: number[]) => `https://www.google.com/maps/dir/?api=1&destination=${c[1]},${c[0]}`;
</script>

<svelte:head><title>Mapa — Minu15</title></svelte:head>

<main class="map-page">
	<BaseMap bind:map bind:dark onclick={onMapClick} panel={336} images={icons}>
		{#if s.area}
			<GeoJSON id="area" data={{ type: 'Feature', properties: {}, geometry: s.area }}>
				<FillLayer paint={{ 'fill-color': '#0d7480', 'fill-opacity': 0.12 }} />
				<LineLayer
					paint={{ 'line-color': '#0d7480', 'line-width': 2, 'line-dasharray': s.fallback ? [2, 2] : [1, 0] }}
				/>
			</GeoJSON>
		{/if}
		{#if s.pois}
			<GeoJSON id="pois" data={s.pois} cluster={{ radius: 50, maxZoom: 14 }}>
				<CircleLayer
					id="pois-clusters"
					applyToClusters
					hoverCursor="pointer"
					paint={{
						'circle-color': dark ? '#2b6f77' : '#1f3038',
						'circle-opacity': 0.85,
						'circle-radius': ['step', ['get', 'point_count'], 14, 50, 18, 200, 24]
					}}
					onclick={(e) => map?.easeTo({ center: e.event.lngLat, zoom: map.getZoom() + 2 })}
				/>
				<SymbolLayer
					applyToClusters
					layout={{ 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }}
					paint={{ 'text-color': '#ffffff' }}
				/>
				<SymbolLayer
					id="pois-points"
					applyToClusters={false}
					hoverCursor="pointer"
					layout={{ 'icon-image': ['get', 'type'], 'icon-size': 0.85, 'icon-allow-overlap': true }}
				>
					<Popup openOn="click">
						{#snippet children({ data })}
							{@const type = data?.properties?.type as PoiTypeId | undefined}
							{@const coords = (data?.geometry as { coordinates: number[] } | undefined)?.coordinates}
							<div class="popup">
								<strong>{data?.properties?.name ?? (type ? poiType(type).label : '')}</strong>
								{#if type}<div class="muted">{poiType(type).label}</div>{/if}
								{#if coords}<a href={directions(coords)} target="_blank" rel="noopener">Direções</a>{/if}
							</div>
						{/snippet}
					</Popup>
				</SymbolLayer>
			</GeoJSON>
		{/if}
		{#if s.point}
			<Marker lngLat={[s.point.lng, s.point.lat]}><div class="pin" aria-label="Ponto de partida"></div></Marker>
		{/if}
	</BaseMap>

	<aside class="panel">
		<Logo />
		<p class="hint">Clique no mapa ou pesquise um local para ver o que fica perto.</p>
		<Controls {s} onplace={goTo} />
		<WeightsPanel {s} />
		<p class="footer">Dados © OpenStreetMap, via <a href="https://www.geofabrik.de/" target="_blank" rel="noopener">Geofabrik</a></p>
	</aside>

	{#if s.loading}<div class="toast" role="status">A calcular a área e os pontos de interesse…</div>{/if}
	{#if s.fallback}
		<div class="notice" role="status">Não foi possível calcular a isócrona; a mostrar um raio aproximado.</div>
	{/if}
	{#if s.error}<div class="notice error" role="alert">{s.error}</div>{/if}

	{#if statsOpen && s.point}<StatsPanel {s} onclose={() => (statsOpen = false)} />{/if}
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
	.footer {
		color: var(--muted-color);
		font-size: 0.78rem;
		margin-top: 16px;
	}
	.pin {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--primary-color);
		border: 3px solid #fff;
		box-shadow: 0 0 0 1px rgba(31, 48, 56, 0.3);
	}
	.toast,
	.notice {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		background: var(--panel-color);
		border-radius: 999px;
		box-shadow: var(--box-shadow);
		padding: 8px 16px;
		font-size: 0.9rem;
		z-index: 3;
	}
	.toast {
		top: 16px;
	}
	.notice {
		bottom: 40px;
	}
	.notice.error {
		color: var(--danger-color);
	}
	.popup {
		font-family: 'Geist', system-ui, sans-serif;
		display: grid;
		gap: 2px;
	}
	.muted {
		color: var(--muted-color);
		font-size: 0.85rem;
	}
	@media (max-width: 760px) {
		.panel {
			bottom: auto;
			right: 8px;
			left: 8px;
			top: 8px;
			width: auto;
			max-height: 45vh;
		}
	}
</style>
