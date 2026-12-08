<script lang="ts">
	type Place = { label: string; lat: number; lon: number; type: string };

	interface Props {
		onselect: (p: Place) => void;
		placeholder?: string;
	}
	let { onselect, placeholder = 'Pesquisar local...' }: Props = $props();

	let query = $state('');
	let results = $state<Place[]>([]);
	let active = $state(-1);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seq = 0;
	const listId = `search-${Math.random().toString(36).slice(2)}`;

	function oninput() {
		clearTimeout(timer);
		const q = query.trim();
		if (q.length < 2) {
			results = [];
			return;
		}
		// Espera que o utilizador pare de escrever antes de pedir sugestões
		timer = setTimeout(async () => {
			const mine = ++seq;
			const res = await fetch(`/api/pesquisa?q=${encodeURIComponent(q)}`).catch(() => null);
			const data: Place[] = res?.ok ? await res.json() : [];
			if (mine === seq) {
				results = data;
				active = -1;
			}
		}, 300);
	}

	function choose(p: Place) {
		query = p.label;
		results = [];
		onselect(p);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' && results.length) {
			active = (active + 1) % results.length;
			e.preventDefault();
		} else if (e.key === 'ArrowUp' && results.length) {
			active = (active - 1 + results.length) % results.length;
			e.preventDefault();
		} else if (e.key === 'Enter' && results.length) {
			choose(results[Math.max(0, active)]);
			e.preventDefault();
		} else if (e.key === 'Escape') {
			results = [];
		}
	}
</script>

<div class="search">
	<input
		type="search"
		bind:value={query}
		{oninput}
		{onkeydown}
		{placeholder}
		aria-label={placeholder}
		role="combobox"
		aria-expanded={results.length > 0}
		aria-controls={listId}
		aria-autocomplete="list"
		aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
	/>
	{#if results.length}
		<ul id={listId} role="listbox">
			{#each results as r, i (i)}
				<li id="{listId}-{i}" role="option" aria-selected={i === active}>
					<button type="button" class:active={i === active} onclick={() => choose(r)}>{r.label}</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.search {
		position: relative;
	}
	input {
		width: 100%;
		padding: 9px 12px;
		border: 1px solid var(--line-color);
		border-radius: 8px;
		font: inherit;
		background: var(--panel-color);
		color: var(--text-color);
	}
	ul {
		position: absolute;
		z-index: 10;
		left: 0;
		right: 0;
		top: calc(100% + 4px);
		margin: 0;
		padding: 4px;
		list-style: none;
		background: var(--panel-color);
		border-radius: 8px;
		box-shadow: var(--box-shadow);
		max-height: 280px;
		overflow: auto;
	}
	button {
		display: block;
		width: 100%;
		text-align: left;
		padding: 7px 8px;
		border: 0;
		border-radius: 6px;
		background: none;
		font: inherit;
		font-size: 0.9rem;
		color: var(--text-color);
		cursor: pointer;
	}
	button:hover,
	button.active {
		background: var(--surface-color);
	}
</style>
