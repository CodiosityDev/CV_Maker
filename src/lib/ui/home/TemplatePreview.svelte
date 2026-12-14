<script lang="ts">
	import { sampleCvAts } from '#lib/core/fixtures/sample-cv-ats.ts';
	import { sampleCvCreative } from '#lib/core/fixtures/sample-cv-creative.ts';
	import { toRenderModel } from '#lib/core/render/index.ts';
	import { resolveTemplate } from '#lib/templates/registry.ts';
	import TemplateThumbnail from '#lib/ui/TemplateThumbnail.svelte';

	/**
	 * A real page of one template, filled with the fictional sample CV (home page gallery). Loaded
	 * lazily by the landing page, so the fixtures, the render model and the templates never weigh on
	 * its first JS. Rendered right away: the landing mounts one per idle period, never mid-scroll.
	 */
	let {
		templateId,
		loadingLabel,
		errorLabel
	}: { templateId: string; loadingLabel: string; errorLabel: string } = $props();
	const meta = $derived(
		resolveTemplate(templateId, templateId.startsWith('creative') ? 'creative' : 'ats')
	);
	const model = $derived(toRenderModel(meta.kind === 'creative' ? sampleCvCreative : sampleCvAts));
</script>

<TemplateThumbnail {meta} {model} {loadingLabel} {errorLabel} eager />
