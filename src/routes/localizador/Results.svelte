<script lang="ts">
	import { poiType, type PoiTypeId } from '#lib/poi.ts';

	export type TopLocation = {
		lat: number;
		lng: number;
		score: number;
		details: Array<{ type: PoiTypeId; score: number; maxScore: number; distance: number | null }>;
	};

	interface Props {
		top: TopLocation[];
		selected: number | null;
		onselect: (i: number) => void;
	}
	let { top, selected, onselect }: Props = $props();
</script>

<aside class="results" data-testid="results">
	<h2>Melhores localizações</h2>
	<p class="note">Distâncias em linha reta — uma estimativa, não o tempo real de percurso.</p>
	{#if top.length === 0}
		<p class="muted">Nenhuma zona encontrada com os serviços pedidos. Experimente aumentar o tempo ou mudar de zona.</p>
	{:else}
		<ol>
			{#each top as loc, i (i)}
				<li class:active={selected === i}>
					<button type="button" onclick={() => onselect(i)}>
						<span class="rank">{i + 1}</span>
						<span class="score">{Math.round(loc.score)}/100</span>
					</button>
					<ul class="details">
						{#each loc.details as d (d.type)}
							<li>
								<span>{poiType(d.type).label}</span>
								<span class="muted">{d.distance === null ? 'longe' : `${Math.round(d.distance)} m`}</span>
							</li>
						{/each}
					</ul>
				</li>
			{/each}
		</ol>
	{/if}
</aside>

<style>
	.results {
		position: absolute;
		top: 16px;
		right: 56px;
		bottom: 16px;
		width: 320px;
		overflow: auto;
		background: var(--panel-color);
		border-radius: var(--border-radius);
		box-shadow: var(--box-shadow);
		padding: 16px 18px;
		z-index: 2;
	}
	h2 {
		font-size: 1.05rem;
		margin: 0;
	}
	.note {
		font-size: 0.82rem;
		color: var(--muted-color);
		margin: 6px 0 12px;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 10px;
	}
	ol > li {
		border: 1px solid var(--line-color);
		border-radius: 10px;
		padding: 8px 10px;
	}
	ol > li.active {
		border-color: var(--primary-color);
	}
	button {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		border: 0;
		background: none;
		padding: 0;
		font: inherit;
		cursor: pointer;
		color: var(--text-color);
	}
	.rank {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: var(--primary-color);
		color: #fff;
		display: grid;
		place-items: center;
		font-size: 0.8rem;
	}
	.score {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.details {
		list-style: none;
		margin: 6px 0 0;
		padding: 0 0 0 34px;
		font-size: 0.85rem;
	}
	.details li {
		display: flex;
		justify-content: space-between;
	}
	.muted {
		color: var(--muted-color);
	}
	@media (max-width: 760px) {
		.results {
			top: auto;
			left: 8px;
			right: 8px;
			width: auto;
			height: 40vh;
		}
	}
</style>
