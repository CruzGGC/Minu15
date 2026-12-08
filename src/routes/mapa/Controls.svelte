<script lang="ts">
	import { MODES, type Mode } from '#lib/geo.ts';
	import { CATEGORIES, POI_TYPES, type PoiTypeId } from '#lib/poi.ts';
	import PoiIcon from '#lib/components/PoiIcon.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import type { MapState } from './state.svelte.ts';

	interface Props {
		s: MapState;
		onplace: (p: { lat: number; lng: number }) => void;
	}
	let { s, onplace }: Props = $props();

	const MODE_LABEL: Record<Mode, string> = {
		'cycling-regular': 'Bicicleta',
		'foot-walking': 'A Pé',
		'driving-car': 'Carro'
	};

	function setMode(m: Mode) {
		s.mode = m;
		if (s.point) void s.analyse(s.point);
	}

	function toggle(t: PoiTypeId, on: boolean) {
		s.selected = on ? [...s.selected, t] : s.selected.filter((x) => x !== t);
		s.refresh();
	}

	function setCategory(cat: string, on: boolean) {
		const ids = POI_TYPES.filter((t) => t.category === cat).map((t) => t.id);
		s.selected = on ? [...new Set([...s.selected, ...ids])] : s.selected.filter((x) => !ids.includes(x));
		s.refresh();
	}
</script>

<section class="section">
	<h2>Pesquisar local</h2>
	<SearchBox onselect={(p) => onplace({ lat: p.lat, lng: p.lon })} />
</section>

<section class="section">
	<h2>Modo de transporte</h2>
	<div class="modes" role="group" aria-label="Modo de transporte">
		{#each [MODES[1], MODES[0], MODES[2]] as m (m)}
			<button type="button" class:active={s.mode === m} aria-pressed={s.mode === m} onclick={() => setMode(m)}>
				{MODE_LABEL[m]}
			</button>
		{/each}
	</div>
</section>

<section class="section">
	<h2><label for="minutes">Distância (minutos)</label></h2>
	<input
		id="minutes"
		type="range"
		min="5"
		max="30"
		step="5"
		bind:value={s.minutes}
		onchange={() => s.point && s.analyse(s.point)}
	/>
	<div class="muted">{s.minutes} minutos</div>
</section>

<section class="section">
	<h2>Pontos de interesse</h2>
	{#each CATEGORIES as cat (cat.id)}
		{@const types = POI_TYPES.filter((t) => t.category === cat.id)}
		<details class="category">
			<summary>
				<span class="dot" style:background={cat.color}></span>{cat.label}
				<span class="muted">{types.filter((t) => s.selected.includes(t.id)).length}/{types.length}</span>
			</summary>
			<div class="cat-actions">
				<button type="button" class="link" onclick={() => setCategory(cat.id, true)}>Todos</button>
				<button type="button" class="link" onclick={() => setCategory(cat.id, false)}>Nenhum</button>
			</div>
			{#each types as t (t.id)}
				<label class="check">
					<input
						type="checkbox"
						checked={s.selected.includes(t.id)}
						onchange={(e) => toggle(t.id, e.currentTarget.checked)}
					/>
					<PoiIcon type={t.id} />
					{t.label}
				</label>
			{/each}
		</details>
	{/each}
</section>

<style>
	.section {
		padding: 14px 0;
		border-top: 1px solid var(--line-color);
	}
	h2 {
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted-color);
		margin: 0 0 8px;
		font-weight: 500;
	}
	.modes {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
	}
	.modes button {
		padding: 8px 4px;
		border: 1px solid var(--line-color);
		border-radius: 8px;
		background: var(--panel-color);
		color: var(--text-color);
		font: inherit;
		cursor: pointer;
	}
	.modes button.active {
		background: var(--primary-color);
		border-color: var(--primary-color);
		color: #fff;
	}
	input[type='range'] {
		width: 100%;
		accent-color: var(--primary-color);
	}
	.muted {
		color: var(--muted-color);
		font-size: 0.85rem;
	}
	.category {
		border-radius: 8px;
		padding: 4px 0;
	}
	.category summary {
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px 0;
	}
	.category summary .muted {
		margin-left: auto;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
	}
	.cat-actions {
		display: flex;
		gap: 12px;
		padding: 2px 0 4px 18px;
	}
	.link {
		background: none;
		border: 0;
		padding: 0;
		color: var(--link-color);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 3px 0 3px 18px;
		font-size: 0.92rem;
		cursor: pointer;
	}
	.check input {
		accent-color: var(--primary-color);
	}
</style>
