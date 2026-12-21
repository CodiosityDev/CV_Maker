<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { ACCOUNT_HINT_STORAGE_KEY } from '#lib/core/account/hint.ts';
	import { SCAN_ACCEPT } from '#lib/core/scan/types.ts';
	import { t } from '#lib/i18n/index.svelte.ts';

	/**
	 * The header menu (site and app headers): a short list in groups, no duplicates of the header.
	 * "Buat CV" and "Masuk" already sit in the header, the logo goes home, so they are left out
	 * (Masuk stays on narrow screens, where the header button is hidden).
	 *
	 * create: list "Buat CV" too (app header, which has no "Buat CV" button).
	 * account: list Masuk/Akun (off in incognito).
	 */
	let { create = false, account = true }: { create?: boolean; account?: boolean } = $props();

	type IconName = 'plus' | 'files' | 'upload' | 'letter' | 'check' | 'user';
	const ICONS: Record<IconName, string> = {
		plus: 'M12 5v14M5 12h14',
		files: 'M8 3h8l4 4v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm8 0v4h4M10 12h6M10 16h4',
		upload: 'M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
		letter: 'M4 6h16v12H4zM4 7l8 6 8-6',
		check: 'M9 12l2 2 4-4M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',
		user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0'
	};

	const menuId = $props.id();
	let open = $state(false);
	let root = $state<HTMLDivElement>();
	let toggle = $state<HTMLButtonElement>();
	let fileInput = $state<HTMLInputElement>();
	let uploading = $state(false);

	// "Akun" after a login on this browser, else "Masuk" — read locally, no request made.
	const signedIn = $derived.by(() => {
		void page.url;
		try {
			return localStorage.getItem(ACCOUNT_HINT_STORAGE_KEY) === '1';
		} catch {
			return false;
		}
	});

	const tools = $derived(
		[
			create && {
				href: resolve('/(app)/buat'),
				label: t('nav.create'),
				hint: t('nav.createHint'),
				icon: 'plus' as const
			},
			{
				href: resolve('/(app)/cv'),
				label: t('nav.myCvs'),
				hint: t('nav.myCvsHint'),
				icon: 'files' as const
			},
			{
				href: resolve('/(app)/surat'),
				label: t('nav.letter'),
				hint: t('nav.letterHint'),
				icon: 'letter' as const
			},
			{
				href: resolve('/(site)/cek-ats'),
				label: t('nav.atsCheck'),
				hint: t('nav.atsCheckHint'),
				icon: 'check' as const
			}
		].filter((item) => item !== false)
	);
	const help = $derived([
		{ href: resolve('/(site)/faq'), label: t('nav.faq') },
		{ href: resolve('/(site)/tentang'), label: t('nav.about') }
	]);
	const external = $derived([
		{ href: 'https://respawnsociety.web.id', label: t('nav.tools') },
		{ href: 'https://codiosity.com', label: t('nav.codiosity') }
	]);

	function current(href: string): boolean {
		const path = page.url.pathname;
		return path === href || (href !== '/' && path.startsWith(`${href}/`));
	}
	function close() {
		open = false;
	}
	function onKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !open) return;
		event.preventDefault();
		open = false;
		toggle?.focus();
	}
	function onWindowClick(event: MouseEvent) {
		// composedPath: the clicked icon may already be swapped out of the DOM (☰ → ✕).
		if (open && root && !event.composedPath().includes(root)) open = false;
	}

	/** "Unggah CV untuk diedit": the reading code loads only after a file is chosen. */
	async function upload(event: Event) {
		const field = event.currentTarget as HTMLInputElement;
		const file = field.files?.[0];
		field.value = '';
		if (!file || uploading) return;
		uploading = true;
		close();
		try {
			const { uploadCvFile } = await import('#lib/ui/cv-upload.ts');
			await uploadCvFile(file);
		} finally {
			uploading = false;
		}
	}
</script>

<svelte:window onkeydown={onKeydown} onclick={onWindowClick} />

{#snippet icon(name: IconName)}
	<svg
		class="item-icon"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d={ICONS[name]} />
	</svg>
{/snippet}

<!-- Label + short hint; the hint is the item's description (aria-describedby), not its name. -->
{#snippet body(name: IconName, label: string, hint: string, hintId: string)}
	{@render icon(name)}<span class="text">
		<span class="label">{label}</span><span class="hint" id={hintId} aria-hidden="true">
			{hint}
		</span>
	</span>
{/snippet}

<div class="nav-menu" bind:this={root}>
	<button
		type="button"
		class="menu-toggle"
		bind:this={toggle}
		aria-label={t('nav.menu')}
		aria-expanded={open}
		aria-controls={menuId}
		aria-busy={uploading || undefined}
		onclick={() => (open = !open)}
	>
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.75"
			aria-hidden="true"
		>
			{#if open}<path d="M6 6l12 12M18 6 6 18" />{:else}<path d="M4 6h16M4 12h16M4 18h16" />{/if}
		</svg>
	</button>
	<nav id={menuId} hidden={!open} aria-label={t('nav.label')}>
		{#if account}
			{#if signedIn}
				<a
					class="item"
					href={resolve('/(app)/akun')}
					aria-current={current(resolve('/(app)/akun')) ? 'page' : undefined}
					aria-describedby="{menuId}-account"
					onclick={close}
				>
					{@render body('user', t('nav.account'), t('nav.accountHint'), `${menuId}-account`)}
				</a>
			{:else}
				<a
					class="item narrow-only"
					href={resolve('/(app)/masuk')}
					aria-current={current(resolve('/(app)/masuk')) ? 'page' : undefined}
					aria-describedby="{menuId}-signin"
					onclick={close}
				>
					{@render body('user', t('nav.signIn'), t('nav.signInHint'), `${menuId}-signin`)}
				</a>
			{/if}
		{/if}

		<p class="group-label" id="{menuId}-tools">{t('nav.groupTools')}</p>
		<ul aria-labelledby="{menuId}-tools">
			{#each tools as item, index (item.href)}
				<li>
					<a
						class="item"
						href={item.href}
						aria-current={current(item.href) ? 'page' : undefined}
						aria-describedby="{menuId}-tool{index}"
						onclick={close}
					>
						{@render body(item.icon, item.label, item.hint, `${menuId}-tool${index}`)}
					</a>
				</li>
			{/each}
			<li>
				<button
					type="button"
					class="item"
					disabled={uploading}
					aria-describedby="{menuId}-upload"
					onclick={() => fileInput?.click()}
				>
					{@render body('upload', t('nav.upload'), t('nav.uploadHint'), `${menuId}-upload`)}
				</button>
				<input
					bind:this={fileInput}
					class="file"
					type="file"
					accept={SCAN_ACCEPT}
					tabindex="-1"
					aria-hidden="true"
					data-testid="menu-upload-input"
					onchange={upload}
				/>
			</li>
		</ul>

		<p class="group-label" id="{menuId}-help">{t('nav.groupHelp')}</p>
		<ul class="inline" aria-labelledby="{menuId}-help">
			{#each help as item (item.href)}
				<li>
					<a
						class="pill"
						href={item.href}
						aria-current={current(item.href) ? 'page' : undefined}
						onclick={close}
					>
						{item.label}
					</a>
				</li>
			{/each}
		</ul>

		<ul class="external" aria-label={t('nav.groupOther')}>
			{#each external as link (link.href)}
				<li>
					<!-- External sites (fixed list above), not app routes. -->
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a href={link.href} target="_blank" rel="noopener noreferrer" onclick={close}>
						{link.label}<span aria-hidden="true">↗</span><span class="sr-only">
							{t('a11y.opensNewTab')}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</div>

<style>
	.nav-menu {
		position: relative;
		flex-shrink: 0;
	}
	.menu-toggle {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: var(--radius-md);
		background: var(--color-brand-50);
		color: var(--color-brand-ink);
		cursor: pointer;
	}
	.menu-toggle:hover,
	.menu-toggle[aria-expanded='true'] {
		background: var(--color-brand-100);
	}
	.menu-toggle svg {
		width: 20px;
		height: 20px;
	}
	nav {
		position: absolute;
		z-index: 40;
		top: calc(100% + 8px);
		right: 0;
		display: grid;
		gap: 2px;
		width: min(300px, calc(100vw - 24px));
		max-height: calc(100dvh - 88px);
		overflow-y: auto;
		padding: 8px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		background: var(--color-surface);
		box-shadow: var(--shadow-card);
	}
	nav[hidden] {
		display: none;
	}
	ul {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.group-label {
		margin: 10px 12px 2px;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.group-label:first-child {
		margin-top: 4px;
	}
	.item {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: 48px;
		padding: 6px 12px;
		border: 0;
		border-radius: var(--radius-md);
		background: none;
		color: var(--color-text);
		font: inherit;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}
	.item:hover,
	.pill:hover {
		background: var(--color-brand-50);
	}
	.item:disabled {
		cursor: progress;
		opacity: 0.7;
	}
	.item-icon {
		width: 20px;
		height: 20px;
		flex-shrink: 0;
		color: var(--color-brand-ink);
	}
	.text {
		display: grid;
		min-width: 0;
	}
	.label {
		font-size: 0.875rem;
		font-weight: 650;
		line-height: 1.35;
	}
	.hint {
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.4;
	}
	/* Current page: not by colour alone — a brand bar plus a stronger background. */
	.item[aria-current='page'],
	.pill[aria-current='page'] {
		background: var(--color-brand-100);
		box-shadow: inset 3px 0 0 var(--color-brand);
	}
	.inline {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding-inline: 4px;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		min-height: 40px;
		padding-inline: 12px;
		border-radius: var(--radius-md);
		color: var(--color-text);
		font-size: 0.875rem;
		font-weight: 600;
		text-decoration: none;
	}
	.external {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin-top: 8px;
		padding: 10px 12px 4px;
		border-top: 1px solid var(--color-border);
	}
	.external a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 32px;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		text-decoration: none;
	}
	.external a:hover {
		color: var(--color-brand-ink);
		text-decoration: underline;
	}
	.external span[aria-hidden='true'] {
		font-size: 0.75rem;
	}
	.file {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		opacity: 0;
	}
	/* Narrow screens: the toggle is not at the edge, so span the header (the positioned box)
	   instead of hanging off the toggle and out of the screen. */
	@media (max-width: 599px) {
		.nav-menu {
			position: static;
		}
		nav {
			top: calc(100% - 4px);
			right: 8px;
			left: 8px;
			width: auto;
		}
	}
	/* The header shows "Masuk" from 600px; the menu keeps it below that. */
	@media (min-width: 600px) {
		.narrow-only {
			display: none;
		}
	}
</style>
