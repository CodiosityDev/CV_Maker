<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { assetRepo, incognito, onExternalChange } from '#lib/core/storage/index.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { initIncognitoUiContext, getIncognitoUiContext } from '#lib/ui/incognito-context.ts';
	import { resetAiSession, syncAiSession } from '#lib/ui/ai/session.svelte.ts';
	import {
		clearLetterOffers,
		removeLetterOffer,
		syncLetterOfferSession
	} from '#lib/ui/letter/offer.svelte.ts';
	import IncognitoBanner from '#lib/ui/IncognitoBanner.svelte';
	import IncognitoHeader from '#lib/ui/IncognitoHeader.svelte';
	import LanguageSwitcher from '#lib/ui/LanguageSwitcher.svelte';
	import Logo from '#lib/ui/Logo.svelte';
	import ThemeToggle from '#lib/ui/ThemeToggle.svelte';
	import AccountAction from '#lib/ui/AccountAction.svelte';
	import NavMenu from '#lib/ui/NavMenu.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const homePreload = $derived(page.route.id === '/(app)/cv/[id]/edit' ? 'hover' : 'viewport');
	initIncognitoUiContext();
	const incognitoUi = getIncognitoUiContext();
	$effect(() => {
		syncAiSession();
		syncLetterOfferSession();
	});
	onMount(() => {
		// Housekeeping: delete photos no CV uses anymore (older than 24 h, so undo stays safe).
		void assetRepo.removeOrphans().catch(() => {});
		const stopExpire = incognito.onExpire(resetAiSession);
		const stopEnd = incognitoUi?.registerBeforeEnd(resetAiSession);
		const stopExternal = onExternalChange((event) => {
			if (event.type === 'wiped') {
				resetAiSession();
				clearLetterOffers();
			} else if (event.type === 'cv-removed') removeLetterOffer(event.id);
		});
		return () => {
			stopExpire();
			stopEnd?.();
			stopExternal();
		};
	});
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (incognito.active && incognito.hasData) event.preventDefault();
	}}
/>

{#if !page.route.id?.endsWith('/surat/[letterId]/print')}
	<header
		class="app-header"
		data-sveltekit-preload-code={page.route.id?.includes('/surat') ? 'hover' : 'viewport'}
	>
		<div class="site-container header-inner">
			<a
				class="brand"
				href={resolve('/(site)')}
				data-sveltekit-preload-code={homePreload}
				aria-label={t('nav.home')}
			>
				<Logo size={28} /><span class="brand-name">{t('app.name')}</span>
			</a>
			<LanguageSwitcher />
			<IncognitoHeader />
			<ThemeToggle />
			<NavMenu create account={!incognito.active} />
			{#if !incognito.active}<AccountAction />{/if}
		</div>
	</header>
	<IncognitoBanner />
{/if}
<main id="main" tabindex="-1">{@render children()}</main>

<style>
	@media print {
		.app-header {
			display: none;
		}
	}
	.app-header {
		view-transition-name: app-header;
		/* view-transition-name makes the header its own stacking context: lift it above the page
		   (sticky preview, etc.) so the menu dropdown is never covered. Below toasts (50). */
		position: relative;
		z-index: 30;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
	}
	.header-inner {
		display: flex;
		min-height: 66px;
		flex-wrap: nowrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding-block: 7px;
	}
	@media (max-width: 639px) {
		.header-inner {
			gap: 2px;
		}
		.header-inner :global(.language-switcher) {
			gap: 0;
			padding: 0;
		}
		.header-inner :global(.incognito-toggle) {
			padding-inline: 6px;
			gap: 4px;
		}
	}
	@media (max-width: 359px) {
		.header-inner .brand {
			font-size: 14px;
		}
	}
	.brand {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		margin-right: auto;
		min-width: 44px;
		min-height: 44px;
		color: var(--color-text);
		font-size: 20px;
		font-weight: 800;
		letter-spacing: -0.06em;
		text-decoration: none;
		white-space: nowrap;
	}
	@media (max-width: 479px) {
		.brand-name {
			position: absolute;
			width: 1px;
			height: 1px;
			padding: 0;
			margin: -1px;
			overflow: hidden;
			clip: rect(0, 0, 0, 0);
			white-space: nowrap;
			border: 0;
		}
	}
</style>
