<script lang="ts">
	import Chart from '#lib/charts/Chart.svelte';
	import { censusSummary, formatNumber, normalizeCensus2011, pick, type Census } from '#lib/census.ts';

	export type Selection = {
		tipo: 'distrito' | 'municipio' | 'freguesia' | 'gps';
		nome: string;
		href: string;
		data: Record<string, unknown>;
	};

	let { sel, loading, error }: { sel: Selection | null; loading: boolean; error: string | null } = $props();

	const c21 = $derived((sel?.data.censos2021 ?? null) as Census | null);
	const c11 = $derived(sel?.data.censos2011 ? normalizeCensus2011(sel.data.censos2011 as Census) : null);
	const c = $derived(c21 ?? c11);
	const s21 = $derived(c ? censusSummary(c) : null);
	const s11 = $derived(c21 && c11 ? censusSummary(c11) : null);

	const ROWS = [
		['populacao', 'População'],
		['edificios', 'Edifícios'],
		['alojamentos', 'Alojamentos'],
		['jovens', 'Jovens (0–14)'],
		['ativos', 'Idade ativa (25–64)'],
		['idosos', 'Idosos (65+)']
	] as const;

	const fmt = (n?: number) => (n === undefined ? '—' : formatNumber(n));
</script>

<aside class="sidebar" data-testid="census-sidebar" aria-live="polite">
	{#if loading}
		<p class="muted">A carregar dados…</p>
	{:else if error}
		<p class="error" role="alert">{error}</p>
	{:else if sel}
		<h2>{sel.nome}</h2>
		{#if s21}
			<table>
				<thead><tr><th></th><th>{c21 ? 2021 : 2011}</th>{#if s11}<th>2011</th>{/if}</tr></thead>
				<tbody>
					{#each ROWS as [key, label] (key)}
						<tr>
							<th scope="row">{label}</th>
							<td>{fmt(s21[key])}</td>
							{#if s11}<td class="muted">{fmt(s11[key])}</td>{/if}
						</tr>
					{/each}
				</tbody>
			</table>
			{#key sel}
				<div class="mini">
					<Chart
						type="doughnut"
						height={160}
						label="Distribuição por género"
						labels={['Homens', 'Mulheres']}
						datasets={[{ data: [pick(c, 'N_INDIVIDUOS_H') ?? 0, pick(c, 'N_INDIVIDUOS_M') ?? 0], backgroundColor: ['#0d7480', '#5fb3ba'] }]}
					/>
					<Chart
						type="bar"
						height={160}
						label="Distribuição por idade"
						labels={['0–14', '15–24', '25–64', '65+']}
						datasets={[
							{
								label: 'Pessoas',
								data: ['N_INDIVIDUOS_0_14', 'N_INDIVIDUOS_15_24', 'N_INDIVIDUOS_25_64', 'N_INDIVIDUOS_65_OU_MAIS'].map((k) => pick(c, k) ?? 0),
								backgroundColor: '#0d7480'
							}
						]}
					/>
				</div>
			{/key}
		{:else}
			<p class="muted">Não há dados dos Censos para esta localização.</p>
		{/if}
		<a class="report" href={sel.href}>Ver relatório completo</a>
	{:else}
		<p class="muted">Escolha um distrito, município ou freguesia, ou clique no mapa.</p>
	{/if}
</aside>

<style>
	h2 {
		font-size: 1.1rem;
		margin: 0 0 10px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 4px 0;
		text-align: right;
		border-bottom: 1px solid var(--line-color);
	}
	th[scope='row'],
	thead th:first-child {
		text-align: left;
		font-weight: 400;
	}
	.mini {
		display: grid;
		gap: 12px;
		margin-top: 14px;
	}
	.muted {
		color: var(--muted-color);
	}
	.error {
		color: var(--danger-color);
	}
	.report {
		display: block;
		margin-top: 14px;
		padding: 10px;
		text-align: center;
		border-radius: 10px;
		background: var(--primary-color);
		color: #fff;
		text-decoration: none;
		font-weight: 500;
	}
</style>
