<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { resolve } from '$app/paths';
	import { t, type MessageKey } from '#lib/i18n/index.svelte.ts';
	import { SCAN_ACCEPT } from '#lib/core/scan/types.ts';
	import PrimaryLink from '#lib/ui/PrimaryLink.svelte';
	import VisitorCounter from '#lib/ui/VisitorCounter.svelte';

	/**
	 * Home page: a plain, centred start (what it does, one main button, templates) and a gallery of
	 * the real templates filled with a fictional sample CV. No feature lists or marketing blocks.
	 */
	const TEMPLATE_IDS = {
		ats: ['ats-klasik', 'ats-modern', 'ats-ringkas'],
		creative: ['creative-sidebar', 'creative-header', 'creative-timeline']
	} as const;
	let kind = $state<'ats' | 'creative'>('ats');

	// Returning visitors: their CVs as paper previews above the hero (like the Google Docs home).
	// Loaded after hydration; on failure (offline, blocked storage) the landing stays as it is.
	let RecentCvs = $state<Component<{ showing?: boolean }>>();
	/** The visitor's CVs are shown: they replace the welcome block (one h1 either way). */
	let returning = $state(false);
	// Template pages: fixtures + render + templates load after hydration (landing JS budget).
	let Preview = $state<typeof import('#lib/ui/home/TemplatePreview.svelte').default>();
	/**
	 * How many template pages of the shown kind are rendered. A full A4 template is a heavy render,
	 * so they are added one per idle period after load instead of when scrolled into view: a scroll
	 * on a slow phone never waits for one.
	 */
	let rendered = $state(0);

	let fileInput = $state<HTMLInputElement>();
	let uploading = $state(false);
	/** "Unggah untuk diedit": the reading code loads only after a file is chosen. */
	async function upload(event: Event) {
		const field = event.currentTarget as HTMLInputElement;
		const file = field.files?.[0];
		field.value = '';
		if (!file || uploading) return;
		uploading = true;
		try {
			const { uploadCvFile } = await import('#lib/ui/cv-upload.ts');
			await uploadCvFile(file);
		} finally {
			uploading = false;
		}
	}

	onMount(() => {
		let active = true;
		const idle = (next: () => void) =>
			'requestIdleCallback' in window
				? requestIdleCallback(next, { timeout: 1_000 })
				: setTimeout(next, 50);
		const renderNext = () => {
			if (!active) return;
			rendered += 1;
			if (rendered < TEMPLATE_IDS.ats.length) idle(renderNext);
		};
		import('#lib/ui/home/TemplatePreview.svelte').then(
			(module) => {
				if (!active) return;
				Preview = module.default;
				idle(renderNext);
			},
			() => {}
		);
		import('#lib/ui/home/load.ts')
			.then((m) => m.loadHomeRecent())
			.then(
				(component) => {
					if (active) RecentCvs = component;
				},
				() => {}
			);
		return () => (active = false);
	});
</script>

<svelte:head>
	<title>{t('landing.title')}</title>
	<meta name="description" content={t('landing.description')} />
</svelte:head>

<main id="main" tabindex="-1">
	{#if RecentCvs}<RecentCvs bind:showing={returning} />{/if}
	<section class="hero site-container" aria-labelledby="hero-title" hidden={returning}>
		<h1 id="hero-title">{t('landing.headline')}</h1>
		<p class="hero-intro">{t('landing.intro')}</p>
		<div class="hero-actions">
			<PrimaryLink href="/buat" size="lg">{t('landing.start')}</PrimaryLink>
			<a class="secondary-link" href="#template">{t('landing.seeTemplates')}</a>
		</div>
		<p class="hero-note">{t('landing.reassure')}</p>
		<p class="hero-more" data-testid="landing-more">
			{t('landing.haveCv')}
			<button
				type="button"
				class="inline-action"
				disabled={uploading}
				aria-busy={uploading || undefined}
				onclick={() => fileInput?.click()}
			>
				{t('landing.uploadInline')}
			</button>
			{t('landing.or')}
			<a href={resolve('/(site)/cek-ats')} data-sveltekit-preload-code="viewport">
				{t('landing.atsInline')}
			</a>.
		</p>
		<input
			bind:this={fileInput}
			class="file"
			type="file"
			accept={SCAN_ACCEPT}
			tabindex="-1"
			aria-hidden="true"
			data-testid="upload-pdf-input"
			onchange={upload}
		/>
		<VisitorCounter />
	</section>

	<section id="template" class="gallery" aria-labelledby="gallery-title">
		<div class="site-container">
			<h2 id="gallery-title">{t('landing.galleryTitle')}</h2>
			<p class="gallery-intro">{t('landing.galleryIntro')}</p>
			<div class="kind-switch" role="group" aria-label={t('landing.kindLabel')}>
				<button type="button" aria-pressed={kind === 'ats'} onclick={() => (kind = 'ats')}>
					{t('landing.kindAts')}
				</button>
				<button
					type="button"
					aria-pressed={kind === 'creative'}
					onclick={() => (kind = 'creative')}
				>
					{t('landing.kindCreative')}
				</button>
			</div>
			<p class="kind-note">
				{t(kind === 'ats' ? 'landing.kindAtsNote' : 'landing.kindCreativeNote')}
			</p>
			<ul class="templates">
				{#each TEMPLATE_IDS[kind] as id, index (id)}
					{@const name = t(`landing.tpl.${id}.name` as MessageKey)}
					<li class="template">
						<div class="paper">
							{#if Preview && index < rendered}<Preview
									templateId={id}
									loadingLabel={t('landing.previewLoading')}
									errorLabel={t('landing.previewError')}
								/>{/if}
						</div>
						<h3>{name}</h3>
						<p>{t(`landing.tpl.${id}.description` as MessageKey)}</p>
						<!-- /buat with a query (resolve() takes route paths only). -->
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							class="use"
							href="/buat?template={id}"
							aria-label="{t('landing.useTemplate')} {name}"
						>
							{t('landing.useTemplate')}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</li>
				{/each}
			</ul>
			<p class="sample-note">{t('landing.sampleNote')}</p>
		</div>
	</section>

	<div class="site-container closing-links">
		<p class="privacy-line">
			{t('landing.privacyCopy')}
			<a href={resolve('/(site)/privasi')} data-sveltekit-preload-code="viewport">
				{t('landing.privacyLink')}
			</a>
		</p>
		<p class="faq-line">
			{t('landing.faqCopy')}
			<a href={resolve('/(site)/faq')} data-sveltekit-preload-code="viewport">
				{t('landing.faqLink')}
			</a>
		</p>
	</div>
</main>

<style>
	.hero[hidden] {
		display: none;
	}
	.hero {
		display: grid;
		justify-items: center;
		padding-block: 56px 48px;
		text-align: center;
	}
	h1 {
		max-width: 720px;
		color: var(--color-text);
		font-size: clamp(34px, 5vw, 56px);
		font-weight: 650;
		line-height: 1.12;
	}
	.hero-intro {
		max-width: 560px;
		margin-top: 20px;
		color: var(--color-text-muted);
		font-size: 17px;
		line-height: 1.75;
	}
	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 12px;
		margin-top: 28px;
	}
	.secondary-link {
		display: inline-flex;
		align-items: center;
		min-height: 56px;
		padding: 0 24px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		color: var(--color-text);
		font-weight: 650;
		text-decoration: none;
		transition: border-color var(--motion-duration) var(--motion-ease);
	}
	.secondary-link:hover {
		border-color: var(--color-brand);
	}
	.hero-note {
		margin-top: 16px;
		color: var(--color-text-muted);
		font-size: 14px;
	}
	.hero-more {
		margin-top: 4px;
		color: var(--color-text-muted);
		font-size: 14px;
		line-height: 1.6;
	}
	/* Full row, number centred inside: the slot keeps its place when the count arrives. */
	.hero :global(.visitor-slot) {
		justify-self: stretch;
		display: flex;
		justify-content: center;
	}
	/* Reset first: `font: inherit` would undo the line-height and weight set below. */
	.inline-action {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		cursor: pointer;
	}
	/* Inline in the sentence, but a 44px tap target. */
	.hero-more a,
	.inline-action {
		display: inline-block;
		line-height: 44px;
		color: var(--color-brand-ink);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.inline-action:disabled {
		cursor: progress;
		opacity: 0.7;
	}
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		opacity: 0;
	}
	.gallery {
		padding-block: 48px;
		border-top: 1px solid var(--color-border);
		scroll-margin-top: 16px;
	}
	h2 {
		font-size: clamp(25px, 3vw, 32px);
		font-weight: 650;
	}
	.gallery-intro {
		margin-top: 8px;
		color: var(--color-text-muted);
	}
	.kind-switch {
		display: inline-flex;
		gap: 4px;
		margin-top: 24px;
		padding: 4px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
	}
	.kind-switch button {
		min-height: 44px;
		padding: 0 16px;
		border: 0;
		border-radius: calc(var(--radius-md) - 4px);
		background: none;
		color: var(--color-text-muted);
		font: inherit;
		font-size: 0.9375rem;
		font-weight: 600;
		cursor: pointer;
	}
	.kind-switch button[aria-pressed='true'] {
		background: var(--color-brand-100);
		color: var(--color-text);
	}
	.kind-note {
		max-width: 640px;
		margin-top: 12px;
		color: var(--color-text-muted);
		font-size: 14px;
		line-height: 1.7;
	}
	.templates {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 28px 16px;
		margin: 28px 0 0;
		padding: 0;
		list-style: none;
	}
	.template {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		min-width: 0;
	}
	/* Reserves the A4 page while the preview loads (no layout shift). */
	.paper {
		min-width: 0;
		overflow: hidden;
		aspect-ratio: 210 / 297;
		border-radius: 6px;
		background: var(--color-paper);
		box-shadow: var(--shadow-paper);
	}
	.template h3 {
		margin-top: 16px;
		font-size: 17px;
		font-weight: 650;
	}
	.template p {
		margin-top: 4px;
		color: var(--color-text-muted);
		font-size: 14px;
		line-height: 1.6;
	}
	.use {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		justify-self: start;
		min-height: 44px;
		margin-top: 12px;
		padding: 0 20px;
		border-radius: var(--radius-md);
		background: var(--color-brand-50);
		color: var(--color-brand-ink);
		font-size: 0.9375rem;
		font-weight: 650;
		text-decoration: none;
	}
	.use:hover {
		background: var(--color-brand-100);
	}
	.sample-note {
		margin-top: 24px;
		color: var(--color-text-muted);
		font-size: 13px;
	}
	.closing-links {
		padding-bottom: 40px;
	}
	.privacy-line {
		padding-top: 24px;
		border-top: 1px solid var(--color-border);
	}
	.faq-line {
		margin-top: 12px;
	}
	.closing-links p {
		color: var(--color-text-muted);
		font-size: 14px;
	}
	.closing-links a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin-left: 4px;
		font-weight: 600;
	}
	@media (min-width: 768px) {
		.hero {
			padding-block: 80px 64px;
		}
		.gallery {
			padding-block: 64px;
		}
		.templates {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 40px 32px;
		}
	}
</style>
