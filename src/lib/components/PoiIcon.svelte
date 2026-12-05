<script lang="ts">
	import { poiIconUrl } from '#lib/map/poiIcons.ts';
	import { poiType, type PoiTypeId } from '#lib/poi.ts';

	let { type, size = 20 }: { type: PoiTypeId; size?: number } = $props();
</script>

<!-- Decorativo: o nome do tipo está sempre ao lado -->
<img class="poi-icon" src={poiIconUrl(type, poiType(type).color)} alt="" width={size} height={size} />

<style>
	.poi-icon {
		flex: none;
		display: block;
	}
</style>
