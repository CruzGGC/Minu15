<script lang="ts">
	import { CATEGORIES, POI_TYPES, scoreLabel } from '#lib/poi.ts';
	import PoiIcon from '#lib/components/PoiIcon.svelte';
	import type { Mode } from '#lib/geo.ts';
	import type { MapState } from './state.svelte.ts';

	let { s, onclose }: { s: MapState; onclose: () => void } = $props();

	const MODE_TEXT: Record<Mode, string> = {
		'foot-walking': 'a pé',
		'cycling-regular': 'de bicicleta',
		'driving-car': 'de carro'
	};

	const timeNote = $derived(
		s.minutes < 15
			? '(Pontuação ajustada positivamente para tempos menores que 15 minutos)'
			: s.minutes > 15
				? '(Pontuação ajustada negativamente para tempos maiores que 15 minutos)'
				: ''
	);

	const censusHref = $derived(
		s.place?.freguesia && s.place?.concelho
			? `/censos/freguesia/${encodeURIComponent(s.place.freguesia)}?municipio=${encodeURIComponent(s.place.concelho)}`
			: null
	);
</script>

<aside class="stats" data-testid="stats-panel" aria-live="polite">
	<header>
		<h2>Estatísticas da área</h2>
		<button type="button" class="close" aria-label="Fechar estatísticas" onclick={onclose}>×</button>
	</header>

	{#if s.score && s.stats}
		<section class="score">
			<div class="score-value" data-testid="score">{s.score.score}</div>
			<div class="score-label" data-testid="score-label">{scoreLabel(s.score.score)}</div>
			<p class="muted">
				Baseada na disponibilidade de serviços essenciais a {s.minutes} minutos {MODE_TEXT[s.mode]}.
				{timeNote}
			</p>
			<p><strong>{s.score.poiCount}</strong> serviços em <strong>{s.score.categories}</strong> categorias</p>
		</section>
	{:else if s.loading}
		<p class="muted">A calcular…</p>
	{/if}

	<section>
		<h3>Informações gerais</h3>
		{#if s.stats}<p><strong>Área:</strong> {s.stats.areaKm2.toFixed(2)} km²</p>{/if}
		<p><strong>Tempo:</strong> {s.minutes} minutos {MODE_TEXT[s.mode]}</p>
		{#if s.point}<p><strong>Coordenadas:</strong> {s.point.lat.toFixed(5)}, {s.point.lng.toFixed(5)}</p>{/if}
		{#if s.place}
			<p>
				<strong>Local:</strong>
				{[s.place.freguesia, s.place.concelho].filter(Boolean).join(', ')}
				{#if censusHref}— <a href={censusHref}>ver dados dos Censos</a>{/if}
			</p>
		{/if}
	</section>

	{#if s.stats}
		{#each CATEGORIES as cat (cat.id)}
			{@const types = POI_TYPES.filter((t) => t.category === cat.id && s.selected.includes(t.id))}
			{#if types.length}
				<section>
					<h3><span class="dot" style:background={cat.color}></span>{cat.label}</h3>
					<ul>
						{#each types as t (t.id)}
							<li><span class="name"><PoiIcon type={t.id} size={18} />{t.label}</span><strong>{s.stats.counts[t.id] ?? 0}</strong></li>
						{/each}
					</ul>
				</section>
			{/if}
		{/each}
	{/if}
</aside>

<style>
	.stats {
		position: absolute;
		top: 16px;
		right: 56px;
		bottom: 16px;
		width: 340px;
		overflow: auto;
		background: var(--panel-color);
		border-radius: var(--border-radius);
		box-shadow: var(--box-shadow);
		padding: 16px 18px;
		z-index: 2;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		font-size: 1.05rem;
		margin: 0;
	}
	h3 {
		font-size: 0.9rem;
		margin: 16px 0 6px;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.close {
		border: 0;
		background: none;
		font-size: 1.4rem;
		line-height: 1;
		cursor: pointer;
		color: var(--muted-color);
	}
	.score {
		margin-top: 12px;
		padding: 14px;
		border-radius: 10px;
		background: var(--surface-color);
		text-align: center;
	}
	.score-value {
		font-size: 2.6rem;
		font-weight: 600;
		color: var(--link-color);
		font-variant-numeric: tabular-nums;
	}
	.score-label {
		font-weight: 500;
	}
	p {
		margin: 4px 0;
		font-size: 0.9rem;
	}
	.muted {
		color: var(--muted-color);
		font-size: 0.82rem;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.name {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 3px 0 3px 18px;
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	@media (max-width: 760px) {
		.stats {
			top: auto;
			left: 8px;
			right: 8px;
			width: auto;
			height: 45vh;
		}
	}
</style>
