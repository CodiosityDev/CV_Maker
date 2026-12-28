<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.svelte.ts';
	import PrimaryLink from '#lib/ui/PrimaryLink.svelte';
	import LanguageSwitcher from '#lib/ui/LanguageSwitcher.svelte';
	import Logo from '#lib/ui/Logo.svelte';
	import ThemeToggle from '#lib/ui/ThemeToggle.svelte';
	import AccountAction from '#lib/ui/AccountAction.svelte';
	import NavMenu from '#lib/ui/NavMenu.svelte';

	/** Site header: logo, language, theme, the menu (NavMenu, same as the app header), Masuk, "Buat CV". */
</script>

<header class="site-header" data-sveltekit-preload-code="viewport">
	<div class="site-container header-inner">
		<a class="brand" href={resolve('/(site)')} aria-label={t('nav.home')}>
			<Logo size={28} /><span class="brand-name">{t('app.name')}</span>
		</a>
		<LanguageSwitcher />
		<ThemeToggle />
		<NavMenu />
		<AccountAction />
		<div class="create-action">
			<PrimaryLink href="/buat" size="sm" class="header-cta">{t('nav.create')}</PrimaryLink>
		</div>
	</div>
</header>

<style>
	.site-header {
		view-transition-name: app-header;
		/* Own stacking context (view-transition-name): keep it above the page content. */
		position: relative;
		z-index: 30;
		background: var(--color-surface);
		border-bottom: 1px solid var(--color-border);
	}
	.header-inner {
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 66px;
		padding-block: 7px;
	}
	.brand {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 44px;
		min-height: 44px;
		margin-right: auto;
		color: var(--color-text);
		font-size: 1.25rem;
		font-weight: 700;
		letter-spacing: -0.04em;
		text-decoration: none;
		white-space: nowrap;
	}
	.create-action {
		flex-shrink: 0;
	}
	@media (max-width: 479px) {
		.header-inner {
			gap: 2px;
		}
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
		.header-inner :global(.language-switcher) {
			gap: 0;
			padding: 0;
		}
		.header-inner :global(.header-cta) {
			padding-inline: 10px;
			white-space: nowrap;
		}
	}
	/* Narrower than common phones: "Buat CV" stays in the hero and in the menu. */
	@media (max-width: 359px) {
		.create-action {
			display: none;
		}
	}
</style>
