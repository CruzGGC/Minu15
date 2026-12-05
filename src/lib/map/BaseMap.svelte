<script lang="ts" module>
	import { setWorkerUrl } from 'maplibre-gl';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

	// Com o Vite, o import.meta.url do MapLibre não aponta para o worker: indica-o explicitamente
	if (typeof window !== 'undefined') setWorkerUrl(workerUrl);
</script>

<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Map as MapLibreMap, MapMouseEvent, StyleSpecification } from 'maplibre-gl';
	import type { Snippet } from 'svelte';
	import { MapLibre, NavigationControl, ScaleControl } from 'svelte-maplibre';
	import { PORTUGAL_BBOX } from '#lib/geo.ts';
	import style from './style.json';

	interface Props {
		map?: MapLibreMap;
		center?: [number, number];
		zoom?: number;
		/** Enquadra o mapa nesta caixa [oeste, sul, este, norte]. */
		bounds?: [number, number, number, number];
		onclick?: (e: MapMouseEvent) => void;
		children?: Snippet;
	}

	let { map = $bindable(), center = [-8.2, 39.6], zoom = 6, bounds, onclick, children }: Props = $props();

	const [w, s, e, n] = PORTUGAL_BBOX;
	const maxBounds: [number, number, number, number] = [w - 1, s - 1, e + 1, n + 1];

	$effect(() => {
		// Gancho para os testes e2e (só em desenvolvimento)
		if (import.meta.env.DEV && map) (window as unknown as { __map: MapLibreMap }).__map = map;
	});
</script>

<MapLibre
	bind:map
	style={style as StyleSpecification}
	{center}
	{zoom}
	{maxBounds}
	{bounds}
	fitBoundsOptions={{ padding: 40 }}
	{onclick}
	class="base-map"
>
	<NavigationControl position="top-right" />
	<ScaleControl position="bottom-left" />
	{@render children?.()}
</MapLibre>

<style>
	:global(.base-map) {
		width: 100%;
		height: 100%;
	}
</style>
