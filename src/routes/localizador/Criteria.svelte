<script lang="ts">
	import { MODES, type Mode } from '#lib/geo.ts';
	import { CATEGORIES, POI_TYPES, type PoiTypeId } from '#lib/poi.ts';
	import PoiIcon from '#lib/components/PoiIcon.svelte';

	interface Props {
		needs: Partial<Record<PoiTypeId, number>>;
		mode: Mode;
		minutes: number;
	}
	let { needs = $bindable(), mode = $bindable(), minutes = $bindable() }: Props = $props();

	const IMPORTANCE = [
		[1, 'Baixa'],
		[2, 'Média'],
		[3, 'Alta'],
		[4, 'Muito Alta']
	] as const;

	const MODE_LABEL: Record<Mode, string> = {
		'foot-walking': 'A pé',
		'cycling-regular': 'Bicicleta',
		'driving-car': 'Carro'
	};

	function toggle(t: PoiTypeId, on: boolean) {
		const next = { ...needs };
		if (on) next[t] = 3;
		else delete next[t];
		needs = next;
	}
</script>

<section class="section">
	<h2>Necessidades</h2>
	{#each CATEGORIES as cat (cat.id)}
		{@const types = POI_TYPES.filter((t) => t.category === cat.id)}
		<details class="category" open={cat.id === 'saude'}>
			<summary><span class="dot" style:background={cat.color}></span>{cat.label}</summary>
			{#each types as t (t.id)}
				<div class="need">
					<label class="check">
						<input type="checkbox" checked={t.id in needs} onchange={(e) => toggle(t.id, e.currentTarget.checked)} />
						<PoiIcon type={t.id} />
						{t.label}
					</label>
					<select
						aria-label="Importância de {t.label}"
						disabled={!(t.id in needs)}
						value={needs[t.id] ?? 3}
						onchange={(e) => (needs = { ...needs, [t.id]: Number(e.currentTarget.value) })}
					>
						{#each IMPORTANCE as [v, label] (v)}<option value={v}>{label}</option>{/each}
					</select>
				</div>
			{/each}
		</details>
	{/each}
</section>

<section class="section">
	<h2>Modo de transporte</h2>
	<div class="modes" role="group" aria-label="Modo de transporte">
		{#each MODES as m (m)}
			<button type="button" class:active={mode === m} aria-pressed={mode === m} onclick={() => (mode = m)}>
				{MODE_LABEL[m]}
			</button>
		{/each}
	</div>
</section>

<section class="section">
	<h2><label for="max-time">Tempo máximo</label></h2>
	<input id="max-time" type="range" min="5" max="30" step="5" bind:value={minutes} />
	<div class="muted">{minutes} minutos</div>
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
	.category summary {
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 4px 0;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.need {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 2px 0 2px 18px;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.9rem;
		cursor: pointer;
	}
	input[type='checkbox'],
	input[type='range'] {
		accent-color: var(--primary-color);
	}
	input[type='range'] {
		width: 100%;
	}
	select {
		font: inherit;
		font-size: 0.82rem;
		padding: 2px 4px;
		border: 1px solid var(--line-color);
		border-radius: 6px;
		background: var(--panel-color);
	}
	select:disabled {
		opacity: 0.4;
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
	.muted {
		color: var(--muted-color);
		font-size: 0.85rem;
	}
</style>
