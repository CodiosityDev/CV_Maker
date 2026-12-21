<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import type { RenderModel } from '#lib/core/render/index.ts';
	import type { TemplateComponent } from '#lib/templates/registry.ts';
	import {
		PAGE_HEIGHT_PX,
		PAGE_WIDTH_PX,
		PAGE_LAYOUT_STYLE,
		pageCount
	} from '#lib/core/pagination/index.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { preventPreviewNavigation } from './prevent-preview-navigation.ts';

	let {
		Template,
		model,
		paperTestId,
		preventNavigation = false,
		dimmed = false
	}: {
		Template: TemplateComponent;
		model: RenderModel;
		paperTestId?: string;
		preventNavigation?: boolean;
		dimmed?: boolean;
	} = $props();

	let viewport = $state<HTMLDivElement>();
	let paper = $state<HTMLDivElement>();
	let scale = $state(0);
	let total = $state(1);
	let activePage = $state(0);
	let frame: number | undefined;
	let alive = true;
	let identity = '';
	/** Keep the text sharp at the same scale as the surrounding editor. */
	const useZoom = typeof CSS !== 'undefined' && CSS.supports('zoom', '0.5');
	const offset = $derived(activePage * PAGE_WIDTH_PX);

	function measure() {
		frame = undefined;
		if (!alive || !viewport || !paper || !viewport.clientWidth) return;
		scale = Math.min(1, viewport.clientWidth / PAGE_WIDTH_PX);
		total = pageCount(paper);
		activePage = Math.min(activePage, total - 1);
	}
	function schedule() {
		if (!alive || frame !== undefined) return;
		frame = requestAnimationFrame(measure);
	}
	function keepNavigation(node: HTMLElement) {
		return preventNavigation ? preventPreviewNavigation(node) : undefined;
	}
	function focusPage(event: FocusEvent) {
		const target = event.target;
		if (!(target instanceof Element) || !paper || !scale) return;
		const rect = target.getClientRects()[0];
		if (!rect) return;
		const origin = paper.getBoundingClientRect();
		const index = Math.floor((rect.left - origin.left + 1) / (PAGE_WIDTH_PX * scale));
		activePage = Math.max(0, Math.min(total - 1, index));
	}

	$effect(() => {
		const nextIdentity = `${model.id}:${model.templateId}`;
		if (identity !== nextIdentity) {
			identity = nextIdentity;
			activePage = 0;
		}
	});
	$effect(() => {
		const frame = viewport;
		const source = paper;
		if (!frame || !source) return;
		const resize = new ResizeObserver(schedule);
		resize.observe(frame);
		const changes = new MutationObserver(schedule);
		changes.observe(source, { childList: true, characterData: true, subtree: true });
		source.addEventListener('load', schedule, true);
		document.fonts.addEventListener('loadingdone', schedule);
		schedule();
		return () => {
			resize.disconnect();
			changes.disconnect();
			source.removeEventListener('load', schedule, true);
			document.fonts.removeEventListener('loadingdone', schedule);
		};
	});
	$effect(() => {
		// A fixed-height column box does not resize when another page is added. Measure after
		// Svelte has applied content, template, font-size and photo changes instead.
		void model;
		void Template;
		let cancelled = false;
		void tick().then(async () => {
			if (cancelled || !alive) return;
			schedule();
			await document.fonts.ready;
			if (!cancelled && alive) schedule();
		});
		return () => {
			cancelled = true;
		};
	});
	onDestroy(() => {
		alive = false;
		if (frame !== undefined) cancelAnimationFrame(frame);
	});
</script>

<div class="paginated-paper" data-testid="paginated-paper" data-page-count={total}>
	<div class="page-controls" role="group" aria-label={t('preview.pagesLabel')}>
		<button
			type="button"
			aria-label={t('preview.previousPage')}
			title={t('preview.previousPage')}
			disabled={activePage === 0}
			onclick={() => (activePage -= 1)}
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.75"
				aria-hidden="true"
			>
				<path d="m14 6-6 6 6 6" />
			</svg>
		</button>
		<p role="status" aria-live="polite" aria-atomic="true">
			{t('preview.pageCount', { page: activePage + 1, total })}
		</p>
		<button
			type="button"
			aria-label={t('preview.nextPage')}
			title={t('preview.nextPage')}
			disabled={activePage >= total - 1}
			onclick={() => (activePage += 1)}
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.75"
				aria-hidden="true"
			>
				<path d="m10 6 6 6-6 6" />
			</svg>
		</button>
	</div>
	<div
		class="viewport"
		class:dimmed
		bind:this={viewport}
		style:height={`${PAGE_HEIGHT_PX * scale}px`}
		data-testid="cv-page"
		data-page-index={activePage}
	>
		<div
			class="paper"
			bind:this={paper}
			style={PAGE_LAYOUT_STYLE}
			style:zoom={useZoom && scale ? scale : undefined}
			style:transform={useZoom
				? `translateX(-${offset}px)`
				: `scale(${scale}) translateX(-${offset}px)`}
			style:visibility={scale ? undefined : 'hidden'}
			data-testid={paperTestId}
			use:keepNavigation
			onfocusin={focusPage}
		>
			<Template {model} />
		</div>
	</div>
</div>

<style>
	.paginated-paper {
		width: 100%;
		max-width: 210mm;
		min-width: 0;
		margin-inline: auto;
	}
	.page-controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}
	.page-controls p {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	button {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: 44px;
		min-height: 44px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		color: var(--color-text);
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	button:focus-visible {
		outline: 2px solid var(--color-brand-ink);
		outline-offset: 2px;
	}
	svg {
		width: 20px;
		height: 20px;
	}
	.viewport {
		position: relative;
		box-sizing: content-box;
		width: 100%;
		overflow: clip;
		background: var(--color-paper);
		outline: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-paper);
	}
	/* A paint overlay keeps zoomed text sharp in dark mode. */
	.viewport.dimmed::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--paper-dim-overlay, transparent);
		pointer-events: none;
	}
	.paper {
		--color-focus: var(--color-paper-focus);
		color: var(--color-paper-ink);
		color-scheme: light;
		transform-origin: top left;
		background: var(--color-paper);
	}
	@media print {
		.page-controls {
			display: none;
		}
		.viewport {
			width: 210mm;
			height: auto !important;
			overflow: visible;
			outline: 0;
			border-radius: 0;
			box-shadow: none;
		}
		.viewport.dimmed::after {
			display: none;
		}
		.paper {
			height: auto !important;
			min-height: 297mm;
			column-width: auto !important;
			column-count: auto !important;
			column-gap: normal !important;
			zoom: 1 !important;
			transform: none !important;
			visibility: visible !important;
		}
	}
</style>
