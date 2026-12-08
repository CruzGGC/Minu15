<script lang="ts" module>
	import { setWorkerUrl } from 'maplibre-gl';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

	// Com o Vite, o import.meta.url do MapLibre não aponta para o worker: indica-o explicitamente
	if (typeof window !== 'undefined') setWorkerUrl(workerUrl);
</script>

<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { FillLayerSpecification, Map as MapLibreMap, MapMouseEvent, StyleSpecification } from 'maplibre-gl';
	import { untrack, type Snippet } from 'svelte';
	import { Control, MapLibre, NavigationControl, ScaleControl, type CustomImageSpec } from 'svelte-maplibre';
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
		/** Fica true com o mapa base escuro, para as páginas ajustarem as cores das suas camadas. */
		dark?: boolean;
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
		dark = $bindable(false),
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

	// Camadas escondidas no style.json, ligadas aqui
	const BASES = [
		{ id: 'mapa', label: 'Mapa' },
		{ id: 'escuro', label: 'Escuro' },
		{ id: 'satelite', label: 'Satélite' }
	] as const;
	// Mapa escuro: as mesmas camadas vetoriais, recoloridas em ardósia esverdeada (a cor da marca)
	const DARK: Record<string, string> = {
		background: '#121a1d',
		park: '#16241f',
		water: '#0c2b31',
		landcover_ice_shelf: '#1a2326',
		landcover_glacier: '#1a2326',
		landuse_residential: '#161f22',
		landcover_wood: '#18291f',
		waterway: '#14424a',
		building: '#1f2a2e',
		tunnel_motorway_casing: '#1a2427',
		tunnel_motorway_inner: '#263236',
		'aeroway-taxiway': '#263236',
		'aeroway-runway-casing': '#263236',
		'aeroway-area': '#1f2a2e',
		'aeroway-runway': '#2c393e',
		road_area_pier: '#121a1d',
		road_pier: '#121a1d',
		highway_path: '#253136',
		highway_minor: '#283439',
		highway_major_casing: '#121a1d',
		highway_major_inner: '#34444a',
		highway_major_subtle: '#2a363b',
		highway_motorway_casing: '#121a1d',
		highway_motorway_inner: '#41555c',
		highway_motorway_subtle: '#2a363b',
		railway_transit: '#2c393e',
		railway_transit_dashline: '#121a1d',
		railway_service: '#2c393e',
		railway_service_dashline: '#121a1d',
		railway: '#2c393e',
		railway_dashline: '#121a1d',
		highway_motorway_bridge_casing: '#121a1d',
		highway_motorway_bridge_inner: '#41555c',
		boundary_3: '#4f6168',
		boundary_2: '#4f6168',
		boundary_disputed: '#4f6168'
	};
	const OVERLAYS = [
		{ id: 'relevo', label: 'Relevo', hint: 'Declives do terreno' },
		{ id: 'ciclovias', label: 'Ciclovias', hint: 'Ciclovias e faixas para bicicleta' }
	] as const;
	const KEY = 'minu15:camadas';

	let base: string = $state('mapa');
	let overlays: Record<string, boolean> = $state({});
	let open = $state(false);
	let loaded = $state(false);
	let picker: HTMLDivElement | undefined = $state();

	$effect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
			if (BASES.some((b) => b.id === saved.base)) base = saved.base;
			if (saved.overlays) overlays = saved.overlays;
		} catch {
			// preferência estragada: fica o mapa por omissão
		}
	});

	$effect(() => {
		const m = map;
		if (!m || !loaded) return;
		const isDark = base === 'escuro';
		m.setLayoutProperty('satelite', 'visibility', base === 'satelite' ? 'visible' : 'none');
		for (const { id } of OVERLAYS) m.setLayoutProperty(id, 'visibility', overlays[id] ? 'visible' : 'none');
		for (const l of (style as StyleSpecification).layers) {
			const key = `${l.type}-color` as 'fill-color'; // fill, line ou background
			if (DARK[l.id]) m.setPaintProperty(l.id, key, isDark ? DARK[l.id] : (l.paint as Record<string, unknown>)[key] as string);
		}
		const building = (style as StyleSpecification).layers.find((l) => l.id === 'building') as FillLayerSpecification;
		m.setPaintProperty('building', 'fill-outline-color', isDark ? '#2a373c' : building.paint?.['fill-outline-color']);
		// No mapa escuro os rótulos passam a claros com contorno escuro; fora dele voltam aos do style.json
		for (const l of (style as StyleSpecification).layers) {
			if (l.type !== 'symbol' || !l.paint || !('text-color' in l.paint)) continue;
			const water = l.id.startsWith('water');
			m.setPaintProperty(l.id, 'text-color', isDark ? (water ? '#5fb3ba' : '#d5dde0') : l.paint['text-color']);
			m.setPaintProperty(l.id, 'text-halo-color', isDark ? 'rgba(16, 24, 28, 0.85)' : (l.paint['text-halo-color'] ?? 'rgba(0,0,0,0)'));
		}
		localStorage.setItem(KEY, JSON.stringify({ base, overlays }));
	});

	// O mapa escuro põe a interface toda em tema escuro; ao sair do mapa (ou mudar de base) volta ao claro
	$effect(() => {
		dark = base === 'escuro';
		if (!dark) return;
		const root = document.documentElement;
		root.dataset.theme = 'dark';
		return () => delete root.dataset.theme;
	});

	function closeOutside(e: PointerEvent) {
		if (open && picker && !picker.contains(e.target as Node)) open = false;
	}

	$effect(() => {
		// Gancho para os testes e2e (só em desenvolvimento)
		if (import.meta.env.DEV && map) (window as unknown as { __map: MapLibreMap }).__map = map;
	});
</script>

<svelte:window
	onpointerdown={closeOutside}
	onkeydown={(e) => {
		if (e.key !== 'Escape' || !open) return;
		open = false;
		picker?.querySelector('button')?.focus();
	}}
/>

<MapLibre
	bind:map
	bind:loaded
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
	<Control position="top-right">
		<div class="picker" bind:this={picker}>
			<button
				type="button"
				class="toggle"
				class:on={open}
				aria-expanded={open}
				aria-controls="camadas"
				aria-label="Camadas do mapa"
				title="Camadas do mapa"
				onclick={() => (open = !open)}
			>
				<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
					<path d="M12 3 2.5 8 12 13l9.5-5L12 3Z" fill="currentColor" />
					<path d="m4.4 11.9-1.9 1.1L12 18l9.5-5-1.9-1.1L12 15.9l-7.6-4Z" fill="currentColor" opacity=".55" />
				</svg>
			</button>
			{#if open}
				<div class="panel" id="camadas" role="group" aria-label="Camadas do mapa">
					<p class="title">Mapa base</p>
					<div class="bases">
						{#each BASES as b (b.id)}
							<label class="base" class:active={base === b.id}>
								<input type="radio" name="base" value={b.id} bind:group={base} />
								<span class="thumb thumb-{b.id}"></span>
								<span>{b.label}</span>
							</label>
						{/each}
					</div>
					<p class="title">Sobreposições</p>
					{#each OVERLAYS as o (o.id)}
						<label class="overlay">
							<span class="text"><strong>{o.label}</strong><small>{o.hint}</small></span>
							<input type="checkbox" role="switch" bind:checked={overlays[o.id]} />
						</label>
					{/each}
				</div>
			{/if}
		</div>
	</Control>
	{@render children?.()}
</MapLibre>

<style>
	:global(.base-map) {
		width: 100%;
		height: 100%;
		background: var(--body-color); /* enquanto os mosaicos carregam, já na cor do tema */
	}
	.picker {
		position: relative;
	}
	/* Aberto, o cartão passa à frente dos painéis das páginas (z-index 2-3), que vêm depois no DOM */
	:global(.maplibregl-ctrl-top-right:has(.panel)) {
		z-index: 5;
	}
	.toggle {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: var(--border-radius);
		background: var(--panel-color);
		color: var(--text-color);
		box-shadow: var(--box-shadow);
		cursor: pointer;
		transition: var(--transition), box-shadow 0.18s ease;
	}
	.toggle:hover {
		color: var(--link-color);
		transform: translateY(-1px);
	}
	.toggle:active {
		transform: scale(0.96);
	}
	.toggle.on {
		background: var(--primary-color);
		color: #fff;
	}
	.toggle:focus-visible,
	.base:has(input:focus-visible),
	.overlay:has(input:focus-visible) {
		outline: 2px solid var(--primary-color);
		outline-offset: 2px;
	}
	.panel {
		position: absolute;
		top: 0;
		right: calc(100% + 8px);
		width: 248px;
		padding: 14px;
		border-radius: var(--border-radius);
		background: var(--panel-color);
		color: var(--text-color);
		box-shadow: var(--box-shadow);
		font-size: 0.875rem;
		animation: pop 0.16s ease-out;
		transform-origin: top right;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.96) translateY(-4px);
		}
	}
	.title {
		margin: 0 0 8px;
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted-color);
	}
	.title + .bases {
		margin-bottom: 14px;
	}
	.bases {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
	}
	.base {
		display: grid;
		justify-items: center;
		gap: 6px;
		padding: 4px 0 2px;
		border-radius: 10px;
		cursor: pointer;
		color: var(--muted-color);
		font-size: 0.8rem;
		transition: var(--transition);
	}
	.base input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.thumb {
		display: block;
		width: 64px;
		height: 64px;
		overflow: hidden;
		border-radius: 10px;
		box-shadow: 0 0 0 1px var(--line-color);
		transition: box-shadow 0.18s ease;
	}
	/* Miniaturas: um rio, duas estradas e um parque com as cores de cada mapa */
	.thumb::before {
		content: '';
		display: block;
		width: 100%;
		height: 100%;
		background:
			linear-gradient(118deg, transparent 46%, var(--road) 46% 50%, transparent 50%),
			linear-gradient(12deg, transparent 58%, var(--road) 58% 61%, transparent 61%),
			radial-gradient(circle at 78% 24%, var(--park) 0 14px, transparent 15px),
			linear-gradient(160deg, transparent 62%, var(--water) 62% 80%, transparent 80%),
			var(--ground);
		background-size: cover;
		transition: transform 0.25s ease;
	}
	.thumb-mapa {
		--ground: #f7f9fa;
		--road: #fff;
		--park: #dde8e1;
		--water: #cfe3e5;
	}
	.thumb-mapa::before {
		box-shadow: inset 0 0 0 1px #e1e6e8;
	}
	.thumb-escuro {
		--ground: #121a1d;
		--road: #41555c;
		--park: #18291f;
		--water: #0c2b31;
	}
	.thumb-satelite::before {
		background: url('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/13/3084/3899') center / cover #2c3a2c;
	}
	.base:hover .thumb::before {
		transform: scale(1.03);
	}
	.base:hover {
		color: var(--text-color);
	}
	.base.active {
		color: var(--link-color);
		font-weight: 600;
	}
	.base.active .thumb {
		box-shadow: 0 0 0 2px var(--primary-color), 0 0 0 4px var(--panel-color), 0 0 0 5px var(--accent-color);
	}
	.overlay {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 44px;
		padding: 4px 0;
		border-top: 1px solid var(--line-color);
		cursor: pointer;
		border-radius: 0;
	}
	.text {
		display: grid;
	}
	.text small {
		color: var(--muted-color);
		font-size: 0.75rem;
	}
	/* Interruptor feito a partir da checkbox nativa: continua acessível ao teclado e aos leitores de ecrã */
	input[role='switch'] {
		appearance: none;
		flex: none;
		position: relative;
		width: 36px;
		height: 20px;
		margin: 0;
		border-radius: 999px;
		background: var(--switch-off-color);
		cursor: pointer;
		transition: background-color 0.18s ease;
	}
	input[role='switch']::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 2px rgba(31, 48, 56, 0.3);
		transition: transform 0.18s ease;
	}
	input[role='switch']:checked {
		background: var(--primary-color);
	}
	input[role='switch']:checked::after {
		transform: translateX(16px);
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			animation: none;
		}
		.toggle,
		.thumb::before,
		input[role='switch'],
		input[role='switch']::after {
			transition: none;
		}
	}
</style>
