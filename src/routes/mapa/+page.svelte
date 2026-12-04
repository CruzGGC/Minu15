<script lang="ts">
	import BaseMap from '#lib/map/BaseMap.svelte';
</script>

<svelte:head><title>Mapa — Minu15</title></svelte:head>

<main class="map-page">
	<BaseMap />
</main>

<style>
	.map-page {
		position: fixed;
		inset: 0;
	}
</style>
