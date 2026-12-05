<script lang="ts">
	import type { ChartDataset, ChartType } from 'chart.js';
	import { onMount } from 'svelte';

	interface Props {
		type: ChartType;
		labels: string[];
		datasets: ChartDataset[];
		label: string;
		height?: number;
	}
	let { type, labels, datasets, label, height = 220 }: Props = $props();

	let canvas: HTMLCanvasElement;

	// Chart.js só é carregado nas páginas dos Censos, quando o gráfico aparece
	onMount(() => {
		let chart: { destroy(): void } | undefined;
		let gone = false;
		import('chart.js/auto').then(({ default: Chart }) => {
			if (gone) return;
			Chart.defaults.font.family = 'Geist, system-ui, sans-serif';
			Chart.defaults.color = '#5d6b72';
			chart = new Chart(canvas, {
				type,
				data: { labels, datasets },
				options: {
					responsive: true,
					maintainAspectRatio: false,
					plugins: { legend: { position: 'bottom', display: type !== 'bar' || datasets.length > 1 } }
				}
			});
		});
		return () => {
			gone = true;
			chart?.destroy();
		};
	});
</script>

<div class="chart" style:height="{height}px" role="img" aria-label={label}>
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.chart {
		position: relative;
		width: 100%;
	}
</style>
