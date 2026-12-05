<script lang="ts">
	import { CATEGORIES, POI_TYPES } from '#lib/poi.ts';
	import PoiIcon from '#lib/components/PoiIcon.svelte';
	import type { MapState } from './state.svelte.ts';

	let { s }: { s: MapState } = $props();
</script>

<details class="weights">
	<summary>Configurações</summary>
	<p class="muted">Peso de cada serviço na pontuação (1–10).</p>
	{#each CATEGORIES as cat (cat.id)}
		<h3>{cat.label}</h3>
		{#each POI_TYPES.filter((t) => t.category === cat.id) as t (t.id)}
			<label class="row">
				<span class="name"><PoiIcon type={t.id} size={18} />{t.label}</span>
				<input
					type="number"
					min="1"
					max="10"
					value={s.weights[t.id]}
					aria-label="Peso de {t.label}"
					onchange={(e) => s.setWeight(localStorage, t.id, e.currentTarget.value)}
				/>
			</label>
		{/each}
	{/each}
</details>

<style>
	.weights {
		padding: 14px 0;
		border-top: 1px solid var(--line-color);
	}
	summary {
		cursor: pointer;
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted-color);
		font-weight: 500;
	}
	h3 {
		font-size: 0.85rem;
		margin: 12px 0 4px;
	}
	.name {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 2px 0;
		font-size: 0.9rem;
	}
	input {
		width: 56px;
		padding: 4px 6px;
		border: 1px solid var(--line-color);
		border-radius: 6px;
		font: inherit;
	}
	.muted {
		color: var(--muted-color);
		font-size: 0.85rem;
		margin: 8px 0 0;
	}
</style>
