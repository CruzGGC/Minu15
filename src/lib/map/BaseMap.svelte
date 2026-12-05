<script lang="ts" module>
	import { setWorkerUrl } from 'maplibre-gl';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

	// Com o Vite, o import.meta.url do MapLibre não aponta para o worker: indica-o explicitamente
	if (typeof window !== 'undefined') setWorkerUrl(workerUrl);
</script>

<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Map as MapLibreMap, MapMouseEvent, StyleSpecification } from 'maplibre-gl';
	import { untrack, type Snippet } from 'svelte';
	import { MapLibre, NavigationControl, ScaleControl, type CustomImageSpec } from 'svelte-maplibre';
	import { AVEIRO, PORTUGAL_BBOX } from '#lib/geo.ts';
	import style from './style.json';

	interface Props {
		map?: MapLibreMap;
		center?: [number, number];
		zoom?: number;
		/** Enquadra o mapa nesta caixa [oeste, sul, este, norte]. */
		bounds?: [number, number, number, number];
		onclick?: (e: MapMouseEvent) => void;
		/** Largura (px) do painel fixo à esquerda: o centro do mapa fica no meio da parte visível. */
		panel?: number;
		/** Imagens para usar em camadas de símbolos (ex.: ícones dos POIs). */
		images?: CustomImageSpec[];
		children?: Snippet;
	}

	let {
		map = $bindable(),
		center = [AVEIRO.lng, AVEIRO.lat],
		zoom = 13,
		bounds,
		onclick,
		panel = 0,
		images = [],
		children
	}: Props = $props();

	// Folga larga a leste: num ecrã largo com pouco zoom, limites justos empurravam o mapa para o mar
	const [w, s, e, n] = PORTUGAL_BBOX;
	const maxBounds: [number, number, number, number] = [w - 3, s - 3, e + 15, n + 4];

	$effect(() => {
		const m = map;
		if (!m) return;
		// Em ecrãs estreitos o painel fica por cima do mapa, não ao lado
		const left = panel && window.innerWidth > 760 ? panel : 0;
		// untrack: o setPadding mexe no estado interno do mapa e voltaria a disparar este efeito
		untrack(() => m.setPadding({ top: 0, right: 0, bottom: 0, left }));
	});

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
	{images}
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
