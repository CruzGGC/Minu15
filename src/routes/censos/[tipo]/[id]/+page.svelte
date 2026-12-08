<script lang="ts">
	import { FillLayer, GeoJSON, LineLayer } from 'svelte-maplibre';
	import Chart from '#lib/charts/Chart.svelte';
	import { formatNumber, pick, type Census } from '#lib/census.ts';
	import { bbox } from '#lib/geo.ts';
	import BaseMap from '#lib/map/BaseMap.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const PRIMARY = '#0d7480';
	const PALETTE = ['#0d7480', '#5fb3ba', '#1f3038', '#b45309', '#8a9aa1'];

	// 2021 quando existe; senão 2011 já normalizado
	const c = $derived<Census>(data.census2021 ?? data.census2011 ?? {});
	const year = $derived(data.census2021 ? 2021 : 2011);
	const both = $derived(!!(data.census2021 && data.census2011));
	const v = (...keys: string[]) => pick(c, ...keys);
	const fmt = (n: number | undefined) => (n === undefined ? '—' : formatNumber(n));
	const pct = (part?: number, total?: number) =>
		part === undefined || !total ? '' : ` (${((part / total) * 100).toFixed(1).replace('.', ',')}%)`;

	const pop = $derived(v('N_INDIVIDUOS', 'N_INDIVIDUOS_RESIDENT'));
	const density = $derived(pop !== undefined && data.areaHa ? pop / (data.areaHa / 100) : undefined);

	const COMPARE: [string, string][] = [
		['População', 'N_INDIVIDUOS'],
		['Homens', 'N_INDIVIDUOS_H'],
		['Mulheres', 'N_INDIVIDUOS_M'],
		['0–14 anos', 'N_INDIVIDUOS_0_14'],
		['15–24 anos', 'N_INDIVIDUOS_15_24'],
		['25–64 anos', 'N_INDIVIDUOS_25_64'],
		['65 ou mais anos', 'N_INDIVIDUOS_65_OU_MAIS'],
		['Alojamentos', 'N_ALOJAMENTOS_TOTAL'],
		['Edifícios', 'N_EDIFICIOS_CLASSICOS']
	];

	function change(a?: number, b?: number) {
		if (a === undefined || b === undefined || a === 0) return '—';
		const d = ((b - a) / a) * 100;
		return `${d > 0 ? '+' : ''}${d.toFixed(1).replace('.', ',')}%`;
	}

	const bounds = $derived(data.geojson ? bbox(data.geojson) : undefined);
</script>

<svelte:head><title>{data.nome} — Censos — Minu15</title></svelte:head>

<main class="report">
	<nav><a href="/censos">← Explorador dos Censos</a></nav>
	<header>
		<h1>{data.nome}</h1>
		<p class="muted">
			{[data.place.freguesia, data.place.municipio, data.place.distrito].filter(Boolean).join(' · ')}
			· Censos {year}{both ? ' e 2011' : ''}
		</p>
	</header>

	{#if data.geojson}
		<div class="minimap">
			<BaseMap {bounds}>
				<GeoJSON id="boundary" data={data.geojson}>
					<FillLayer paint={{ 'fill-color': PRIMARY, 'fill-opacity': 0.12 }} />
					<LineLayer paint={{ 'line-color': PRIMARY, 'line-width': 2 }} />
				</GeoJSON>
			</BaseMap>
		</div>
	{/if}

	{#if !data.census2021 && !data.census2011}
		<p class="card">Não há dados dos Censos para esta localização.</p>
	{:else}
		<section class="card">
			<h2>Dados Demográficos</h2>
			<dl>
				<div><dt>População</dt><dd>{fmt(pop)}</dd></div>
				<div><dt>Homens</dt><dd>{fmt(v('N_INDIVIDUOS_H'))}{pct(v('N_INDIVIDUOS_H'), pop)}</dd></div>
				<div><dt>Mulheres</dt><dd>{fmt(v('N_INDIVIDUOS_M'))}{pct(v('N_INDIVIDUOS_M'), pop)}</dd></div>
				{#if data.areaHa}<div><dt>Área</dt><dd>{formatNumber(data.areaHa)} ha</dd></div>{/if}
				{#if density !== undefined}<div><dt>Densidade</dt><dd>{fmt(density)} hab/km²</dd></div>{/if}
			</dl>
			<div class="charts">
				<figure>
					<figcaption>Distribuição por Género</figcaption>
					<Chart
						type="pie"
						label="Distribuição por género"
						labels={['Homens', 'Mulheres']}
						datasets={[{ data: [v('N_INDIVIDUOS_H') ?? 0, v('N_INDIVIDUOS_M') ?? 0], backgroundColor: [PRIMARY, '#5fb3ba'] }]}
					/>
				</figure>
				<figure>
					<figcaption>Distribuição por Idade</figcaption>
					<Chart
						type="bar"
						label="Distribuição por idade"
						labels={['0–14', '15–24', '25–64', '65+']}
						datasets={[
							{
								label: 'Pessoas',
								data: ['N_INDIVIDUOS_0_14', 'N_INDIVIDUOS_15_24', 'N_INDIVIDUOS_25_64', 'N_INDIVIDUOS_65_OU_MAIS'].map((k) => v(k) ?? 0),
								backgroundColor: PRIMARY
							}
						]}
					/>
				</figure>
			</div>
		</section>

		<section class="card">
			<h2>Características da Habitação</h2>
			<dl>
				<div><dt>Alojamentos</dt><dd>{fmt(v('N_ALOJAMENTOS_TOTAL'))}</dd></div>
				<div><dt>Residência habitual</dt><dd>{fmt(v('N_ALOJAMENTOS_FAM_CLASS_RHABITUAL'))}</dd></div>
				<div><dt>Vagos ou secundária</dt><dd>{fmt(v('N_ALOJAMENTOS_FAM_CLASS_VAGOS_OU_RESID_SECUNDARIA'))}</dd></div>
				<div><dt>Agregados domésticos</dt><dd>{fmt(v('N_AGREGADOS_DOMESTICOS_PRIVADOS'))}</dd></div>
				{#if v('N_RHABITUAL_COM_ESTACIONAMENTO') !== undefined}
					<div><dt>Com estacionamento</dt><dd>{fmt(v('N_RHABITUAL_COM_ESTACIONAMENTO'))}</dd></div>
				{/if}
				{#if v('N_RHABITUAL_ACESSIVEL_CADEIRAS_RODAS') !== undefined}
					<div><dt>Acessível em cadeira de rodas</dt><dd>{fmt(v('N_RHABITUAL_ACESSIVEL_CADEIRAS_RODAS'))}</dd></div>
				{/if}
			</dl>
			<div class="charts">
				<figure>
					<figcaption>Tipo de Residência</figcaption>
					<Chart
						type="doughnut"
						label="Tipo de residência"
						labels={['Residência habitual', 'Vagos ou secundária']}
						datasets={[
							{
								data: [v('N_ALOJAMENTOS_FAM_CLASS_RHABITUAL') ?? 0, v('N_ALOJAMENTOS_FAM_CLASS_VAGOS_OU_RESID_SECUNDARIA') ?? 0],
								backgroundColor: [PRIMARY, '#8a9aa1']
							}
						]}
					/>
				</figure>
				<figure>
					<figcaption>Regime de Propriedade</figcaption>
					<Chart
						type="doughnut"
						label="Regime de propriedade"
						labels={['Proprietário ocupante', 'Arrendado']}
						datasets={[
							{ data: [v('N_RHABITUAL_PROP_OCUP') ?? 0, v('N_RHABITUAL_ARRENDADOS') ?? 0], backgroundColor: [PRIMARY, '#b45309'] }
						]}
					/>
				</figure>
			</div>
		</section>

		<section class="card">
			<h2>Características dos Edifícios</h2>
			<dl>
				<div><dt>Edifícios</dt><dd>{fmt(v('N_EDIFICIOS_CLASSICOS', 'N_EDIFICIOS'))}</dd></div>
				<div><dt>1 ou 2 pisos</dt><dd>{fmt(v('N_EDIFICIOS_1_OU_2_PISOS'))}</dd></div>
				<div><dt>3 ou mais pisos</dt><dd>{fmt(v('N_EDIFICIOS_3_OU_MAIS_PISOS'))}</dd></div>
				{#if v('N_EDIFICIOS_COM_NECESSIDADES_REPARACAO') !== undefined}
					<div><dt>A precisar de reparação</dt><dd>{fmt(v('N_EDIFICIOS_COM_NECESSIDADES_REPARACAO'))}</dd></div>
				{/if}
			</dl>
			<div class="charts">
				<figure>
					<figcaption>Altura dos Edifícios</figcaption>
					<Chart
						type="doughnut"
						label="Altura dos edifícios"
						labels={['1 ou 2 pisos', '3 ou mais pisos']}
						datasets={[
							{ data: [v('N_EDIFICIOS_1_OU_2_PISOS') ?? 0, v('N_EDIFICIOS_3_OU_MAIS_PISOS') ?? 0], backgroundColor: [PRIMARY, '#1f3038'] }
						]}
					/>
				</figure>
				<figure>
					<figcaption>Idade dos Edifícios</figcaption>
					<Chart
						type="bar"
						label="Idade dos edifícios"
						labels={['Antes de 1945', '1946–1980', '1981–2000', '2001–2010', '2011–2021']}
						datasets={[
							{
								label: 'Edifícios',
								data: [
									'N_EDIFICIOS_CONSTR_ANTES_1945',
									'N_EDIFICIOS_CONSTR_1946_1980',
									'N_EDIFICIOS_CONSTR_1981_2000',
									'N_EDIFICIOS_CONSTR_2001_2010',
									'N_EDIFICIOS_CONSTR_2011_2021'
								].map((k) => v(k) ?? 0),
								backgroundColor: PRIMARY
							}
						]}
					/>
				</figure>
			</div>
		</section>

		{#if both}
			<section class="card">
				<h2>Comparação Censos 2011-2021</h2>
				<table>
					<thead><tr><th></th><th>2011</th><th>2021</th><th>Variação</th></tr></thead>
					<tbody>
						{#each COMPARE as [label, key] (key)}
							{@const a = pick(data.census2011, key)}
							{@const b = pick(data.census2021, key)}
							{#if a !== undefined || b !== undefined}
								<tr><th scope="row">{label}</th><td>{fmt(a)}</td><td>{fmt(b)}</td><td>{change(a, b)}</td></tr>
							{/if}
						{/each}
					</tbody>
				</table>
				<figure>
					<figcaption>Comparação População 2011-2021</figcaption>
					<Chart
						type="bar"
						label="Comparação da população por idade entre 2011 e 2021"
						labels={['0–14', '15–24', '25–64', '65+']}
						datasets={[2011, 2021].map((y, i) => ({
							label: String(y),
							data: ['N_INDIVIDUOS_0_14', 'N_INDIVIDUOS_15_24', 'N_INDIVIDUOS_25_64', 'N_INDIVIDUOS_65_OU_MAIS'].map(
								(k) => pick(y === 2011 ? data.census2011 : data.census2021, k) ?? 0
							),
							backgroundColor: PALETTE[i === 0 ? 1 : 0]
						}))}
					/>
				</figure>
			</section>
		{/if}
	{/if}

	{#if Object.values(data.admin).some(Boolean)}
		<section class="card">
			<h2>Dados Administrativos</h2>
			<dl>
				{#if data.admin.codigo}<div><dt>Código</dt><dd>{data.admin.codigo}</dd></div>{/if}
				{#if data.admin.nif}<div><dt>NIF</dt><dd>{data.admin.nif}</dd></div>{/if}
				{#if data.admin.morada}<div><dt>Morada</dt><dd>{data.admin.morada}</dd></div>{/if}
				{#if data.admin.telefone}<div><dt>Telefone</dt><dd>{data.admin.telefone}</dd></div>{/if}
				{#if data.admin.email}<div><dt>Email</dt><dd><a href="mailto:{data.admin.email}">{data.admin.email}</a></dd></div>{/if}
				{#if data.admin.sitio}
					<div>
						<dt>Sítio</dt>
						<dd><a href={data.admin.sitio.startsWith('http') ? data.admin.sitio : `https://${data.admin.sitio}`} rel="noopener" target="_blank">{data.admin.sitio}</a></dd>
					</div>
				{/if}
			</dl>
		</section>
	{/if}

	<p class="muted source">Fonte: INE, Censos 2011 e 2021, via GeoAPI.pt.</p>
</main>

<style>
	.report {
		max-width: 1040px;
		margin: 0 auto;
		padding: 24px 20px 48px;
	}
	nav a {
		text-decoration: none;
		font-size: 0.9rem;
	}
	h1 {
		font-size: 2rem;
		margin: 16px 0 4px;
	}
	h2 {
		font-size: 1.2rem;
		margin: 0 0 12px;
	}
	.muted {
		color: var(--muted-color);
	}
	.minimap {
		height: 280px;
		border-radius: var(--border-radius);
		overflow: hidden;
		margin: 16px 0;
		box-shadow: var(--box-shadow);
	}
	.card {
		background: var(--panel-color);
		border-radius: var(--border-radius);
		box-shadow: var(--box-shadow);
		padding: 20px 22px;
		margin: 16px 0;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 12px 20px;
		margin: 0 0 12px;
	}
	dt {
		font-size: 0.82rem;
		color: var(--muted-color);
	}
	dd {
		margin: 2px 0 0;
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
	}
	.charts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: 20px;
	}
	figure {
		margin: 0;
	}
	figcaption {
		font-size: 0.9rem;
		font-weight: 500;
		margin-bottom: 8px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
		margin-bottom: 20px;
	}
	th,
	td {
		text-align: right;
		padding: 6px 8px;
		border-bottom: 1px solid var(--line-color);
	}
	th[scope='row'],
	thead th:first-child {
		text-align: left;
		font-weight: 400;
	}
	.source {
		font-size: 0.82rem;
	}
</style>
