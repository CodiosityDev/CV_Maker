<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { CVDocument, CVMeta } from '#lib/core/schema/types.ts';
	import type { RenderModel } from '#lib/core/render/index.ts';
	import { LIMITS } from '#lib/core/schema/limits.ts';
	import { cvRepo, incognito, storage, onExternalChange } from '#lib/core/storage/index.ts';
	import { ACCOUNT_HINT_STORAGE_KEY } from '#lib/core/account/hint.ts';
	import { homeRecentEnabled, setHomeRecentEnabled } from '#lib/core/home/index.ts';
	import { loadSuggestions, type SuggestionData } from '#lib/core/suggest/index.ts';
	import { i18n, t, type MessageKey } from '#lib/i18n/index.svelte.ts';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Input from '#lib/ui/Input.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import ExportPanel from '#lib/ui/ExportPanel.svelte';
	import TemplateThumbnail from '#lib/ui/TemplateThumbnail.svelte';
	import PdfUpload from '#lib/ui/PdfUpload.svelte';
	import { clearLetterOffers, removeLetterOffer } from '#lib/ui/letter/offer.svelte.ts';
	import JobLinks from '#lib/ui/JobLinks.svelte';
	import IncognitoEndDialog from '#lib/ui/IncognitoEndDialog.svelte';
	import { resolveTemplate } from '#lib/templates/registry.ts';
	import { toast } from '#lib/ui/toast.svelte.ts';
	import { resetAiSession } from '#lib/ui/ai/session.svelte.ts';
	import { getThemeContext } from '#lib/ui/theme.svelte.ts';
	const theme = getThemeContext();

	let cvs = $state<CVMeta[]>([]);
	let loading = $state(true);
	let listError = $state(false);
	let memory = $state(false);
	let busy = $state(false);
	let endOpen = $state(false);
	let menuOpen = $state(false);
	let menuCv = $state<CVMeta>();
	let exportOpen = $state(false);
	let exportCv = $state.raw<CVDocument>();
	let jobsOpen = $state(false);
	let jobsCv = $state.raw<CVDocument>();
	let jobsSuggestions = $state.raw<SuggestionData>();
	let shareOpen = $state(false);
	let shareCv = $state.raw<CVDocument>();
	let SharePanel = $state<typeof import('#lib/ui/share/SharePanel.svelte').default>();
	let jobsRequest = 0;
	let renameOpen = $state(false);
	let renameCv = $state<CVMeta>();
	let renameTitle = $state('');
	let renameError = $state(false);
	let deleteOpen = $state(false);
	let deleteCv = $state<CVMeta>();
	let wipeOpen = $state(false);
	let wipeText = $state('');
	const wipeInstruction = $derived(t('dashboard.wipeInput').split('{word}'));
	let active = $state(false);
	let listRequest = 0;
	/** Paper previews per CV id (the same render as the editor), loaded after the list. */
	let papers = $state.raw(new Map<string, RenderModel>());
	let releasePapers: (() => void) | undefined;
	let paperRequest = 0;

	/** Mini papers for the cards; the list shows at once, the previews follow. */
	async function loadPapers() {
		const request = ++paperRequest;
		try {
			const { loadRecentCvs } = await import('#lib/core/home/recent.ts');
			const list = await loadRecentCvs({ limit: Infinity });
			if (!active || request !== paperRequest) {
				list.release();
				return;
			}
			releasePapers?.();
			releasePapers = list.release;
			papers = new Map(list.items.map((item) => [item.meta.id, item.model]));
		} catch {
			// Cards stay usable without previews.
		}
	}
	const editHref = (cv: CVMeta) => (cv.wizardCompleted ? `/cv/${cv.id}/edit` : `/buat/${cv.id}`);
	let showOnHome = $state(homeRecentEnabled());
	/** Logged in, Google Drive not connected: invite to connect (automatic backup + other devices). */
	let drivePrompt = $state(false);
	let driveConnectHref = $state('/api/drive/connect');
	$effect(() => setHomeRecentEnabled(showOnHome));

	async function refresh() {
		const request = ++listRequest;
		const session = incognito.active;
		const expiredAt = incognito.expiredAt;
		try {
			const [list, mode] = await Promise.all([cvRepo.list(), storage.getMode()]);
			if (
				!active ||
				request !== listRequest ||
				session !== incognito.active ||
				expiredAt !== incognito.expiredAt
			)
				return;
			cvs = list;
			void loadPapers();
			memory = mode === 'memory';
			listError = false;
			const ids = new Set(list.map((cv) => cv.id));
			for (const cv of [menuCv, renameCv, deleteCv, exportCv, jobsCv, shareCv]) {
				if (cv && !ids.has(cv.id)) clearDialogs(cv.id);
			}
			if (exportOpen && exportCv) {
				const id = exportCv.id;
				const doc = await cvRepo.get(id);
				if (
					active &&
					request === listRequest &&
					session === incognito.active &&
					expiredAt === incognito.expiredAt &&
					exportOpen &&
					exportCv?.id === id
				) {
					exportCv = doc ?? undefined;
					if (!doc) exportOpen = false;
				}
			}
			if (jobsOpen && jobsCv) {
				const id = jobsCv.id;
				const doc = await cvRepo.get(id);
				if (
					active &&
					request === listRequest &&
					session === incognito.active &&
					expiredAt === incognito.expiredAt &&
					jobsOpen &&
					jobsCv?.id === id
				) {
					if (!doc) clearDialogs(id);
					else {
						jobsCv = doc;
						jobsSuggestions = undefined;
						void loadJobSuggestions(doc, ++jobsRequest, session, expiredAt);
					}
				}
			}
		} catch {
			if (active && request === listRequest) listError = true;
		} finally {
			if (active && request === listRequest) loading = false;
		}
	}

	onMount(() => {
		active = true;
		// Logged-in browsers: CVs from the Drive backup on a new device, the "connect Drive" prompt,
		// then the automatic backup when due (guests never load this code).
		// Back from Google (login with Google connects Drive too): `?drive=connected|failed`.
		const driveResult = page.url.searchParams.get('drive');
		let hinted = false;
		try {
			hinted = localStorage.getItem(ACCOUNT_HINT_STORAGE_KEY) === '1';
		} catch {
			// localStorage unavailable: no automatic backup.
		}
		if (!incognito.active && (hinted || driveResult)) {
			void (async () => {
				if (driveResult) {
					// A Google login lands here directly: learn the session (sets the login hint).
					const { account } = await import('#lib/core/account/session.svelte.ts');
					await account.load(true);
					if (!active) return;
					if (driveResult === 'connected') toast.success(t('backup.driveConnected'));
					else toast.error(t('backup.driveFailed'));
					replaceState(resolve('/(app)/cv'), page.state);
				}
				const cloud = await import('#lib/core/backup/cloud.ts');
				const startup = await cloud.driveStartup();
				if (!active) return;
				driveConnectHref = cloud.driveConnectUrl('/cv');
				drivePrompt = startup.promptConnect;
				if (startup.restored) {
					toast.success(t('backup.driveSyncRestored', { count: startup.restored }));
					void refresh();
				}
			})().catch(() => {});
		}
		const unsubscribe = onExternalChange((event) => {
			if (event.type === 'cv-removed') forgetCv(event.id);
			else if (event.type === 'wiped') forgetCv();
			void refresh();
		});
		const visible = () => {
			if (document.visibilityState === 'visible') void refresh();
		};
		document.addEventListener('visibilitychange', visible);
		return () => {
			active = false;
			listRequest += 1;
			jobsRequest += 1;
			paperRequest += 1;
			releasePapers?.();
			unsubscribe();
			document.removeEventListener('visibilitychange', visible);
		};
	});

	function clearDialogs(id?: string) {
		if (id === undefined || menuCv?.id === id) {
			menuOpen = false;
			menuCv = undefined;
		}
		if (id === undefined || renameCv?.id === id) {
			renameOpen = false;
			renameCv = undefined;
			renameTitle = '';
			renameError = false;
		}
		if (id === undefined || deleteCv?.id === id) {
			deleteOpen = false;
			deleteCv = undefined;
		}
		if (id === undefined || exportCv?.id === id) {
			exportOpen = false;
			exportCv = undefined;
		}
		if (id === undefined || jobsCv?.id === id) {
			jobsOpen = false;
			jobsCv = undefined;
			jobsSuggestions = undefined;
			jobsRequest += 1;
		}
		if (id === undefined || shareCv?.id === id) {
			shareOpen = false;
			shareCv = undefined;
		}
		if (id === undefined) {
			wipeOpen = false;
			wipeText = '';
		}
	}

	function forgetCv(id?: string) {
		cvs = id === undefined ? [] : cvs.filter((cv) => cv.id !== id);
		clearDialogs(id);
	}

	$effect(() => {
		void incognito.active;
		void incognito.expiredAt;
		if (!active) return;
		cvs = [];
		clearDialogs();
		memory = false;
		listError = false;
		loading = true;
		void refresh();
	});

	function more(cv: CVMeta) {
		menuCv = cv;
		menuOpen = true;
	}

	async function checkAts(cv: CVMeta) {
		if (busy) return;
		busy = true;
		menuOpen = false;
		try {
			await goto(resolve('/(app)/buat/[id]?step=review#ats-panel', { id: cv.id }));
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	async function showExport(cv: CVMeta, trigger: EventTarget | null) {
		if (busy) return;
		const session = incognito.active;
		const expiredAt = incognito.expiredAt;
		const sameSession = () =>
			active &&
			session === incognito.active &&
			expiredAt === incognito.expiredAt &&
			cvs.some((item) => item.id === cv.id);
		busy = true;
		try {
			const doc = await cvRepo.get(cv.id);
			if (!sameSession()) return;
			if (!doc) {
				toast.info(t('dashboard.missing'));
				await refresh();
				return;
			}
			exportCv = doc;
			busy = false;
			await tick();
			if (!sameSession() || exportCv?.id !== cv.id) return;
			// Touch activation need not focus buttons; give the dialog a reliable return target.
			if (trigger instanceof HTMLElement && trigger.isConnected)
				trigger.focus({ preventScroll: true });
			exportOpen = true;
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	async function loadJobSuggestions(
		cv: CVDocument,
		request: number,
		session: boolean,
		expiredAt: string | undefined
	) {
		try {
			const data = await loadSuggestions(cv.locale);
			if (
				active &&
				jobsOpen &&
				request === jobsRequest &&
				jobsCv === cv &&
				session === incognito.active &&
				expiredAt === incognito.expiredAt
			)
				jobsSuggestions = data;
		} catch {
			// Search links still work when optional related-title suggestions are unavailable.
		}
	}

	async function showShare(cv: CVMeta, trigger: EventTarget | null) {
		if (busy) return;
		busy = true;
		menuOpen = false;
		try {
			const [doc, module] = await Promise.all([
				cvRepo.get(cv.id),
				SharePanel ? undefined : import('#lib/ui/share/SharePanel.svelte')
			]);
			if (!active) return;
			if (module) SharePanel = module.default;
			if (!doc) {
				toast.info(t('dashboard.missing'));
				await refresh();
				return;
			}
			shareCv = doc;
			busy = false;
			await tick();
			if (trigger instanceof HTMLElement && trigger.isConnected)
				trigger.focus({ preventScroll: true });
			shareOpen = true;
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	async function showJobs(cv: CVMeta, trigger: EventTarget | null) {
		if (busy) return;
		const request = ++jobsRequest;
		const session = incognito.active;
		const expiredAt = incognito.expiredAt;
		const sameSession = () =>
			active &&
			request === jobsRequest &&
			session === incognito.active &&
			expiredAt === incognito.expiredAt &&
			cvs.some((item) => item.id === cv.id);
		busy = true;
		menuOpen = false;
		jobsSuggestions = undefined;
		try {
			const doc = await cvRepo.get(cv.id);
			if (!sameSession()) return;
			if (!doc) {
				toast.info(t('dashboard.missing'));
				await refresh();
				return;
			}
			jobsCv = doc;
			busy = false;
			await tick();
			if (!sameSession() || jobsCv?.id !== cv.id) return;
			if (trigger instanceof HTMLElement && trigger.isConnected)
				trigger.focus({ preventScroll: true });
			jobsOpen = true;
			void loadJobSuggestions(doc, request, session, expiredAt);
		} catch {
			if (active && request === jobsRequest) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	async function duplicate(cv: CVMeta) {
		if (busy) return;
		busy = true;
		menuOpen = false;
		try {
			const copy = await cvRepo.duplicate(cv.id);
			if (!active) return;
			toast[copy ? 'success' : 'info'](t(copy ? 'dashboard.duplicated' : 'dashboard.missing'));
			await refresh();
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	function openRename(cv: CVMeta) {
		menuOpen = false;
		renameCv = cv;
		renameTitle = cv.title;
		renameError = false;
		renameOpen = true;
	}

	async function rename(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !renameCv) return;
		renameError = !renameTitle.trim();
		if (renameError) return;
		const id = renameCv.id;
		const title = renameTitle.trim();
		busy = true;
		try {
			const existing = await cvRepo.get(id);
			if (!existing) {
				if (active) toast.info(t('dashboard.missing'));
			} else {
				await cvRepo.rename(id, title);
				if (active) toast.success(t('dashboard.renamed'));
			}
			if (!active) return;
			if (renameCv?.id === id) renameOpen = false;
			await refresh();
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	function openDelete(cv: CVMeta) {
		menuOpen = false;
		deleteCv = cv;
		deleteOpen = true;
	}

	async function remove() {
		if (busy || !deleteCv) return;
		const id = deleteCv.id;
		const startedInIncognito = incognito.active;
		busy = true;
		try {
			await cvRepo.remove(id);
			// Its shared link (if any) is deleted from the server too.
			if (!startedInIncognito)
				void import('#lib/core/share/publish.ts').then((m) => m.removeSharedCopy(id));
			removeLetterOffer(id, !startedInIncognito);
			if (!active) return;
			forgetCv(id);
			toast.success(t('dashboard.deleted'));
			await refresh();
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}

	/**
	 * Before deleting everything: on a shared computer the next person must not find the account
	 * open. False when that failed (offline, server down); the data is deleted all the same.
	 */
	async function signOutForWipe(): Promise<boolean> {
		if (localStorage.getItem(ACCOUNT_HINT_STORAGE_KEY) !== '1') return true;
		const [{ account }, cloud, publish] = await Promise.all([
			import('#lib/core/account/session.svelte.ts'),
			import('#lib/core/backup/cloud.ts'),
			import('#lib/core/share/publish.ts')
		]);
		cloud.autoBackup.cancel();
		publish.shareSync.reset();
		return account.logout();
	}

	async function wipe(event: SubmitEvent) {
		event.preventDefault();
		if (busy || wipeText.trim().toUpperCase() !== t('dashboard.wipeWord')) return;
		const startedInIncognito = incognito.active;
		busy = true;
		try {
			const signedOut = startedInIncognito || (await signOutForWipe().catch(() => false));
			await storage.wipeAll();
			clearLetterOffers(!startedInIncognito);
			resetAiSession();
			theme.reset();
			if (!active) return;
			forgetCv();
			if (signedOut) toast.success(t('dashboard.wipeDone'));
			else toast.error(t('dashboard.wipeStillSignedIn'));
			await refresh();
		} catch {
			if (active) toast.error(t('dashboard.actionError'));
		} finally {
			if (active) busy = false;
		}
	}
</script>

<svelte:head>
	<title>{t('dashboard.pageTitle')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet actions(cv: CVMeta)}
	<button
		type="button"
		disabled={busy}
		onclick={() => {
			menuOpen = false;
			void goto(resolve('/(app)/cv/[id]/surat', { id: cv.id }));
		}}
	>
		{t('nav.letter')} · {t('letterEditor.count', { count: cv.letterCount })}
	</button>
	{#if !incognito.active}
		<button type="button" disabled={busy} onclick={(event) => showShare(cv, event.currentTarget)}>
			{t('share.button')}
		</button>
	{/if}
	<button type="button" disabled={busy} onclick={(event) => showJobs(cv, event.currentTarget)}>
		{t('dashboard.findJobs')}
	</button>
	<button type="button" disabled={busy} onclick={() => checkAts(cv)}>
		{t('dashboard.checkAts')}
	</button>
	<button type="button" disabled={busy} onclick={() => duplicate(cv)}>
		{t('dashboard.duplicate')}
	</button>
	<button type="button" disabled={busy} onclick={() => openRename(cv)}>
		{t('dashboard.rename')}
	</button>
	<button type="button" class="delete-action" disabled={busy} onclick={() => openDelete(cv)}>
		{t('dashboard.delete')}
	</button>
{/snippet}

<div class="site-container dashboard">
	<div class="page-heading">
		<div class="heading-text">
			<h1>{t('dashboard.title')}</h1>
			{#if incognito.active}<p class="session-label">{t('incognito.sessionLabel')}</p>
			{:else}<p class="local-note">{t('dashboard.localNote')}</p>{/if}
		</div>
		<div class="heading-actions">
			<PdfUpload />
			<Button href="/buat">{t('dashboard.create')}</Button>
		</div>
	</div>
	{#if drivePrompt && !incognito.active}
		<section class="drive-prompt" aria-labelledby="drive-prompt-title" data-testid="drive-prompt">
			<div>
				<h2 id="drive-prompt-title">{t('backup.drivePromptTitle')}</h2>
				<p>{t('backup.drivePromptBody')}</p>
			</div>
			<div class="drive-prompt-actions">
				<!-- Full-page navigation to the server (Google consent), back to /cv?drive=… -->
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="drive-prompt-connect" href={driveConnectHref} data-sveltekit-reload>
					{t('backup.driveConnect')}
				</a>
			</div>
		</section>
	{/if}
	{#if memory}<p class="memory-warning" role="status">{t('dashboard.memoryWarning')}</p>{/if}
	{#if incognito.active && incognito.expiredAt}
		<p class="session-notice" role="status">{t('incognito.expiredMessage')}</p>
	{/if}

	{#if listError}
		<div class="list-error" role="alert">
			<p>{t('dashboard.loadError')}</p>
			<Button variant="secondary" onclick={() => void refresh()}>{t('dashboard.retry')}</Button>
		</div>
	{/if}
	{#if loading}
		<p class="loading" role="status">{t('dashboard.loading')}</p>
	{:else if !cvs.length && !listError}
		<div class="empty" data-testid="dashboard-empty">
			<p>{t('dashboard.empty')}</p>
			<Button href="/buat">{t('dashboard.create')}</Button>
		</div>
	{:else if cvs.length}
		<div class="cv-list">
			{#each cvs as cv (cv.id)}
				<article class="cv-card" data-testid="cv-card" aria-labelledby="cv-title-{cv.id}">
					<!-- The paper is a second way to open the CV; the "Ubah" button is the accessible one. -->
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a class="card-paper" href={editHref(cv)} tabindex="-1" aria-hidden="true">
						{#if papers.get(cv.id)}
							<TemplateThumbnail
								meta={resolveTemplate(cv.templateId, cv.kind)}
								model={papers.get(cv.id)!}
							/>
						{:else}<span class="paper-placeholder"></span>{/if}
					</a>
					<div class="card-body">
						<div class="card-heading">
							<h2 id="cv-title-{cv.id}">{cv.title || t('dashboard.untitled')}</h2>
							<button
								class="more"
								type="button"
								disabled={busy}
								onclick={() => more(cv)}
								aria-label={t('dashboard.more', { title: cv.title || t('dashboard.untitled') })}
							>
								<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
									<circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle
										cx="19"
										cy="12"
										r="1.8"
									/>
								</svg>
							</button>
						</div>
						<p class="full-name">{cv.fullName || t('dashboard.nameMissing')}</p>
						<p class="target-role">{cv.targetRole || t('dashboard.roleMissing')}</p>
						<div class="cv-meta">
							<span class="tag">
								{t(cv.kind === 'ats' ? 'dashboard.kindAts' : 'dashboard.kindCreative')}
							</span>
							<span class="tag">
								{t(`templates.${resolveTemplate(cv.templateId, cv.kind).id}.name` as MessageKey)}
							</span>
							{#if cv.letterCount}<span class="tag">
									{t('letterEditor.count', { count: cv.letterCount })}
								</span>{/if}
							{#if !cv.wizardCompleted}<span class="tag unfinished">
									{t('dashboard.unfinished')}
								</span>{/if}
						</div>
						<p class="updated">
							{t('dashboard.updatedAt')}
							<time datetime={cv.updatedAt}>
								{new Intl.DateTimeFormat(i18n.locale === 'id' ? 'id-ID' : 'en-GB', {
									dateStyle: 'medium',
									timeStyle: 'short'
								}).format(new Date(cv.updatedAt))}
							</time>
						</p>
						<div class="primary-actions">
							<Button href={editHref(cv)} variant="secondary">
								{t(cv.wizardCompleted ? 'dashboard.edit' : 'dashboard.continue')}
							</Button>
							<Button disabled={busy} onclick={(event) => showExport(cv, event.currentTarget)}>
								{t('dashboard.download')}
							</Button>
						</div>
					</div>
				</article>
			{/each}
		</div>
	{/if}

	<div class="device-settings">
		{#if cvs.length && !incognito.active}
			<Toggle
				class="home-toggle"
				label={t('dashboard.homeRecent')}
				hint={t('dashboard.homeRecentHint')}
				bind:checked={showOnHome}
			/>
		{/if}

		{#if incognito.active}
			<section class="session-end" aria-labelledby="session-end-heading">
				<div>
					<h2 id="session-end-heading">{t('incognito.endTitle')}</h2>
					<p>{t('incognito.endDescription')}</p>
				</div>
				<Button variant="secondary" disabled={busy || loading} onclick={() => (endOpen = true)}>
					{t('incognito.endAction')}
				</Button>
			</section>
		{:else}
			<section class="danger-zone" aria-labelledby="wipe-heading">
				<div>
					<h2 id="wipe-heading">{t('dashboard.wipeTitle')}</h2>
					<p>{t('dashboard.wipeDescription')}</p>
				</div>
				<Button
					variant="ghost"
					disabled={busy || loading}
					onclick={() => {
						wipeText = '';
						wipeOpen = true;
					}}
				>
					{t('dashboard.wipeAction')}
				</Button>
			</section>
		{/if}
	</div>
</div>

<IncognitoEndDialog bind:open={endOpen} />

<Dialog
	bind:open={menuOpen}
	title={menuCv?.title || t('dashboard.untitled')}
	presentation="sheet"
	closeOnBackdrop
>
	{#if menuCv}<div class="menu-actions">{@render actions(menuCv)}</div>{/if}
</Dialog>

<Dialog bind:open={exportOpen} title={t('dashboard.download')} presentation="sheet" closeOnBackdrop>
	{#if exportOpen && exportCv}
		{#if !exportCv.status.wizardCompleted}
			<p class="incomplete-note">{t('dashboard.unfinishedDownload')}</p>
		{/if}
		<ExportPanel cv={exportCv} />
	{/if}
</Dialog>

<Dialog bind:open={shareOpen} title={t('share.title')} presentation="sheet" closeOnBackdrop>
	{#if shareOpen && shareCv && SharePanel}<SharePanel cv={shareCv} />{/if}
</Dialog>

<Dialog bind:open={jobsOpen} title={t('jobLinks.dialogTitle')} presentation="sheet" closeOnBackdrop>
	{#if jobsOpen && jobsCv}
		<JobLinks cv={jobsCv} suggestionData={jobsSuggestions} />
	{/if}
</Dialog>

<Dialog bind:open={renameOpen} title={t('dashboard.renameTitle')}>
	<form onsubmit={rename}>
		<Input
			label={t('dashboard.titleLabel')}
			bind:value={renameTitle}
			maxlength={LIMITS.cvTitle}
			showCounter
			autocomplete={incognito.active ? 'off' : undefined}
			required
			disabled={busy}
			error={renameError ? t('dashboard.titleRequired') : undefined}
			oninput={() => (renameError = false)}
		/>
		<div class="dialog-actions">
			<Button variant="ghost" disabled={busy} onclick={() => (renameOpen = false)}>
				{t('common.cancel')}
			</Button>
			<Button type="submit" loading={busy}>{t('common.save')}</Button>
		</div>
	</form>
</Dialog>

<Dialog
	bind:open={deleteOpen}
	title={t('dashboard.deleteTitle')}
	description={t('dashboard.deleteDescription', {
		title: deleteCv?.title || t('dashboard.untitled')
	})}
>
	<div class="dialog-actions">
		<Button variant="ghost" disabled={busy} onclick={() => (deleteOpen = false)}>
			{t('common.cancel')}
		</Button>
		<Button variant="danger" loading={busy} onclick={remove}>{t('dashboard.delete')}</Button>
	</div>
</Dialog>

<Dialog
	bind:open={wipeOpen}
	title={t('dashboard.wipeConfirmTitle')}
	description={t('dashboard.wipeConfirmDescription')}
>
	<form onsubmit={wipe}>
		<p id="wipe-instruction" class="wipe-instruction">
			{wipeInstruction[0]}<strong class="confirm-word">
				{t('dashboard.wipeWord')}
			</strong>{wipeInstruction[1]}
		</p>
		<Input
			label={t('dashboard.wipeInputLabel')}
			bind:value={wipeText}
			disabled={busy}
			aria-describedby="wipe-instruction"
			autocomplete="off"
			autocapitalize="characters"
			spellcheck={false}
		/>
		<div class="dialog-actions">
			<Button variant="ghost" disabled={busy} onclick={() => (wipeOpen = false)}>
				{t('common.cancel')}
			</Button>
			<Button
				type="submit"
				variant="danger"
				loading={busy}
				disabled={wipeText.trim().toUpperCase() !== t('dashboard.wipeWord')}
			>
				{t('dashboard.wipeAction')}
			</Button>
		</div>
	</form>
</Dialog>

<style>
	.wipe-instruction {
		margin-bottom: 16px;
		font-size: 0.875rem;
		line-height: 1.8;
	}
	.confirm-word {
		padding: 2px 6px;
		border-radius: 4px;
		background: var(--color-coral-50);
		color: var(--color-text);
		font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
		font-weight: 700;
		white-space: nowrap;
	}
	.dashboard {
		max-width: 1120px;
		padding-block: 32px 64px;
	}
	.page-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 20px;
		margin-bottom: 24px;
	}
	.heading-text {
		max-width: 36rem;
	}
	h1 {
		font-size: clamp(1.875rem, 5vw, 2.75rem);
		font-weight: 650;
	}
	h2 {
		font-size: 1.25rem;
		font-weight: 650;
	}
	/* Phones: two full-width buttons of the same size; wider: side by side. */
	.heading-actions {
		display: grid;
		gap: 8px;
		width: 100%;
	}
	.heading-actions :global(.pdf-upload),
	.heading-actions :global(.pdf-upload .upload-button),
	.heading-actions :global(.button) {
		width: 100%;
		justify-content: center;
	}
	@media (min-width: 600px) {
		.heading-actions {
			display: flex;
			align-items: center;
			width: auto;
		}
		.heading-actions :global(.pdf-upload),
		.heading-actions :global(.pdf-upload .upload-button),
		.heading-actions :global(.button) {
			width: auto;
		}
	}
	.drive-prompt {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		max-width: 800px;
		margin-bottom: 16px;
		padding: 20px;
		border: 1px solid var(--color-brand-100);
		border-radius: var(--radius-lg);
		background: var(--color-brand-50);
	}
	.drive-prompt > div:first-child {
		flex: 1 1 22rem;
		min-width: 0;
	}
	.drive-prompt h2 {
		margin-bottom: 6px;
		font-size: 1rem;
	}
	.drive-prompt p {
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.7;
	}
	.drive-prompt-connect {
		display: inline-flex;
		min-height: 48px;
		align-items: center;
		padding: 12px 20px;
		border-radius: var(--radius-md);
		background: var(--color-brand);
		color: var(--color-on-brand);
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
	}
	.drive-prompt-connect:hover {
		background: var(--color-brand-hover);
	}
	.local-note {
		margin-top: 8px;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.7;
	}
	.session-label {
		margin-top: 4px;
		color: var(--color-brand-ink);
		font-size: 0.875rem;
	}
	.session-notice {
		margin-block: 20px;
		padding: 16px 20px;
		border-radius: var(--radius-lg);
		background: var(--color-brand-50);
		color: var(--color-text);
		font-size: 0.875rem;
		line-height: 1.7;
	}
	.memory-warning,
	.list-error {
		margin-top: 16px;
		padding: 16px;
		border-radius: var(--radius-md);
		background: var(--color-coral-50);
		color: var(--color-danger);
		font-size: 0.875rem;
	}
	.list-error {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
	}
	.loading {
		margin-block: 32px;
		color: var(--color-text-muted);
	}
	.empty {
		display: grid;
		justify-items: start;
		gap: 20px;
		padding-block: 40px;
	}
	.empty p {
		color: var(--color-text-muted);
	}
	.cv-list {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr));
		gap: 16px;
		margin-top: 8px;
	}
	.cv-card {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr);
		gap: 16px;
		min-width: 0;
		padding: 16px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		box-shadow: var(--shadow-card);
		transition: border-color var(--motion-duration) var(--motion-ease);
	}
	.cv-card:hover {
		border-color: var(--color-brand-100);
	}
	.card-paper {
		display: block;
		align-self: start;
		border-radius: 6px;
	}
	.card-paper :global(.thumbnail) {
		box-shadow: var(--shadow-card);
		transition: border-color var(--motion-duration) var(--motion-ease);
	}
	.card-paper:hover :global(.thumbnail) {
		border-color: var(--color-brand);
	}
	.paper-placeholder {
		display: block;
		aspect-ratio: 210 / 297;
		border: 1px solid var(--color-border);
		border-radius: 6px;
		background: var(--color-paper);
		opacity: 0.6;
	}
	.card-body {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.card-heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px;
	}
	.card-heading h2 {
		min-width: 0;
		padding-top: 6px;
		font-size: 1.0625rem;
		overflow-wrap: anywhere;
		line-height: 1.45;
	}
	.more {
		display: grid;
		width: 40px;
		min-width: 40px;
		height: 40px;
		margin: -2px -6px 0 0;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-brand-ink);
		cursor: pointer;
	}
	.more:hover:not(:disabled) {
		background: var(--color-brand-50);
	}
	.more svg {
		width: 22px;
		height: 22px;
	}
	.full-name {
		margin-top: 6px;
		font-size: 0.9375rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.target-role {
		margin-top: 2px;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		overflow-wrap: anywhere;
	}
	.cv-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 12px;
	}
	.tag {
		padding: 2px 8px;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.6;
	}
	.tag.unfinished {
		border-color: var(--color-brand-100);
		color: var(--color-brand-ink);
		font-weight: 600;
	}
	.updated {
		margin-top: 8px;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		overflow-wrap: anywhere;
	}
	.primary-actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
		margin-top: auto;
		padding-top: 16px;
	}
	.primary-actions :global(.button) {
		padding-inline: 12px;
	}
	.menu-actions button {
		min-height: 44px;
		padding: 8px 12px;
		border: 0;
		border-radius: var(--radius-md);
		background: transparent;
		color: var(--color-brand-ink);
		font: inherit;
		font-size: 0.875rem;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}
	.menu-actions button:hover:not(:disabled) {
		background: var(--color-brand-50);
	}
	.menu-actions button.delete-action {
		color: var(--color-danger);
	}
	button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.menu-actions {
		display: grid;
		gap: 8px;
	}
	.incomplete-note {
		margin-bottom: 20px;
		padding: 12px 16px;
		border-radius: var(--radius-md);
		background: var(--color-mint-50);
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.7;
	}
	.device-settings {
		display: grid;
		gap: 20px;
		margin-top: 40px;
		padding-top: 24px;
		border-top: 1px solid var(--color-border);
	}
	.danger-zone p,
	.session-end p {
		margin-top: 8px;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.7;
	}
	.danger-zone,
	.session-end {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 24px;
		padding: 16px 20px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
	}
	.danger-zone > div,
	.session-end > div {
		flex: 1 1 24rem;
		min-width: 0;
	}
	.session-end {
		background: var(--color-brand-50);
	}
	.danger-zone p,
	.session-end p {
		margin-top: 4px;
	}
	.danger-zone h2,
	.session-end h2 {
		font-size: 1rem;
	}
	.danger-zone :global(.button) {
		color: var(--color-danger);
		padding-inline: 0;
		text-align: left;
	}
	.dialog-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 12px;
		margin-top: 24px;
	}
	@media (min-width: 768px) {
		.dashboard {
			padding-top: 48px;
		}
		.cv-card {
			grid-template-columns: 112px minmax(0, 1fr);
		}
	}
</style>
