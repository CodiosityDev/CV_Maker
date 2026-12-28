<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { atsEditTarget, atsField, type AtsEditTarget } from '#lib/ui/ats-check/navigation.ts';
	import { applyConcisePoint } from '#lib/ui/ats-check/concise-target.ts';
	import type { CVDocument } from '#lib/core/schema/types.ts';
	import { LIMITS } from '#lib/core/schema/limits.ts';
	import { newId } from '#lib/core/schema/ids.ts';
	import type {
		AtsAnalyzer,
		AtsReport,
		KeywordReport,
		ConcisePoint,
		ConciseReport
	} from '#lib/core/ats/index.ts';
	import { createCvStore } from '#lib/core/store/cv-store.svelte.ts';
	import { assetRepo, incognito, storage } from '#lib/core/storage/index.ts';
	import { account } from '#lib/core/account/session.svelte.ts';
	import { shareSync } from '#lib/core/share/publish.ts';
	import { autoBackup } from '#lib/core/backup/cloud.ts';
	import { toRenderModel } from '#lib/core/render/index.ts';
	import { loadGuidance, type Guidance } from '#lib/core/content/index.ts';
	import { loadSuggestions, normalize, type SuggestionData } from '#lib/core/suggest/index.ts';
	import type { CustomSectionKey, SectionKey } from '#lib/core/schema/types.ts';
	import { t } from '#lib/i18n/index.svelte.ts';
	import { getIncognitoUiContext } from '#lib/ui/incognito-context.ts';
	import { toast } from '#lib/ui/toast.svelte.ts';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import CvPreview from '#lib/ui/CvPreview.svelte';
	import PersonalStep from '#lib/ui/wizard/PersonalStep.svelte';
	import SummaryFields from '#lib/ui/wizard/SummaryFields.svelte';
	import SectionList from './SectionList.svelte';

	let { initial }: { initial: CVDocument } = $props();
	const store = untrack(() => createCvStore(initial));
	const incognitoUi = getIncognitoUiContext();
	const openedAt = untrack(() => initial.updatedAt);
	let loadedAt = $state(openedAt);
	const savedAt = $derived(
		store.lastSavedAt && store.lastSavedAt > loadedAt ? store.lastSavedAt : loadedAt
	);
	const pendingSave = $derived(store.cv.updatedAt !== savedAt);
	const removed = $derived(store.externalChange === 'removed');
	const expired = $derived(incognito.active && Boolean(incognito.expiredAt));
	let mounted = true;
	let memory = $state(false);
	let view = $state<'edit' | 'preview' | 'visual'>('edit');
	let VisualEditor = $state<typeof import('./VisualEditor.svelte').default>();
	let visualLoading = $state(false);
	let visualFailed = $state(false);
	let visualRequest = 0;
	let visualMode = untrack(() => incognito.active);
	const visualAllowed = $derived(store.cv.kind === 'creative' && !removed && !expired);
	let tool = $state<'download' | 'ats' | 'jobs' | 'share'>();
	let toolOpen = $state(false);
	let ExportPanel = $state<typeof import('#lib/ui/ExportPanel.svelte').default>();
	let SharePanel = $state<typeof import('#lib/ui/share/SharePanel.svelte').default>();
	let AtsPanel = $state<typeof import('#lib/ui/AtsPanel.svelte').default>();
	let JobLinks = $state<typeof import('#lib/ui/JobLinks.svelte').default>();
	let toolLoading = $state(false);
	let toolFailed = $state(false);
	let toolRequest = 0;
	let appearanceOpen = $state(false);
	let targetOpen = $state(false);
	type OptionalField = 'target' | 'collection' | 'custom' | 'appearance';
	let CareerFields = $state.raw<typeof import('#lib/ui/wizard/CareerFields.svelte').default>();
	let CollectionSteps =
		$state.raw<typeof import('#lib/ui/wizard/CollectionSteps.svelte').default>();
	let CustomSectionFields = $state.raw<typeof import('./CustomSectionFields.svelte').default>();
	let TemplatePicker = $state.raw<typeof import('#lib/ui/TemplatePicker.svelte').default>();
	let careerImport: Promise<typeof import('#lib/ui/wizard/CareerFields.svelte')> | undefined;
	let collectionImport: Promise<typeof import('#lib/ui/wizard/CollectionSteps.svelte')> | undefined;
	let customImport: Promise<typeof import('./CustomSectionFields.svelte')> | undefined;
	let appearanceImport: Promise<typeof import('#lib/ui/TemplatePicker.svelte')> | undefined;
	const fieldFailed = $state<Record<OptionalField, boolean>>({
		target: false,
		collection: false,
		custom: false,
		appearance: false
	});
	let ForeignTermsControls = $state.raw<typeof import('./ForeignTermsControls.svelte').default>();
	let foreignFailed = $state(false);
	let foreignImport: Promise<typeof import('./ForeignTermsControls.svelte')> | undefined;
	let container = $state<HTMLDivElement>();
	let removalNotice = $state<HTMLDivElement>();
	let photoUrl = $state<string>();
	let photoError = $state(false);
	let photoMissing = $state(false);
	let suggestionsData = $state.raw<SuggestionData>();
	let examples = $state.raw<Guidance>();
	let suggestionsWanted = $state(false);
	let guidanceWanted = $state(false);
	let suggestionsFailed = $state(false);
	let guidanceFailed = $state(false);
	let guidanceRetry = $state(0);
	const model = $derived(toRenderModel(store.cv, { photoUrl }));
	let analyzer: AtsAnalyzer | undefined;
	let analyzerLoad: Promise<AtsAnalyzer> | undefined;
	let atsReport = $state.raw<AtsReport>();
	let atsKeywords = $state.raw<KeywordReport>();
	let atsConcise = $state.raw<ConciseReport>();
	let conciseSignature: string | undefined;
	const conciseSource = $derived(contentSignature());
	let atsLoading = $state(false);
	let atsFailed = $state(false);
	let atsRetry = $state(0);
	let jobPost = $state('');
	let analysisRequest = 0;
	let focusRequest = 0;
	let keywordUndo: number | undefined;
	let keywordSignature: string | undefined;

	onMount(() => {
		const target = atsEditTarget(page.url.searchParams);
		if (target) void jump(target);
		const beforeStart = incognitoUi?.registerBeforeStart(async () => {
			await store.flush();
			return store.saveState !== 'error';
		});
		const beforeEnd = incognitoUi?.registerBeforeEnd(() =>
			store.applyExternalChange({ type: 'wiped' })
		);
		void storage.getMode().then((mode) => {
			if (mounted) memory = mode === 'memory';
		});
		// Links with "Perbarui otomatis" follow the edits. Only browsers that logged in before ask.
		if (account.hinted() && !incognito.active) {
			void account.load().then(() => {
				if (mounted && account.user?.verified) void shareSync.load();
			});
		}
		return () => {
			beforeStart?.();
			beforeEnd?.();
		};
	});
	// After each successful save: re-upload the shared copy if its link updates automatically.
	let syncedAt = untrack(() => savedAt);
	$effect(() => {
		const at = savedAt;
		if (at === syncedAt || incognito.active || removed) return;
		syncedAt = at;
		untrack(() => {
			shareSync.cvSaved($state.snapshot(store.cv) as CVDocument);
			autoBackup.changed();
		});
	});
	onDestroy(() => {
		mounted = false;
		clearVisual();
		clearTool();
		analysisRequest += 1;
		analyzer?.dispose();
		clearKeywordUndo();
		void store.destroy();
	});
	$effect(() => {
		if (!removed) return;
		view = 'edit';
		clearVisual();
		clearTool();
		toolOpen = false;
		tool = undefined;
		jobPost = '';
		atsReport = undefined;
		atsKeywords = undefined;
		atsConcise = undefined;
		clearKeywordUndo();
		void tick().then(() => {
			if (mounted && removed) removalNotice?.focus({ preventScroll: true });
		});
	});
	$effect(() => {
		const mode = incognito.active;
		if (mode !== visualMode) {
			clearTool();
			toolOpen = false;
			tool = undefined;
		}
		if (mode !== visualMode || !visualAllowed) {
			visualMode = mode;
			if (view === 'visual') view = 'edit';
			clearVisual();
		}
	});
	$effect(() => {
		if (!toolOpen) clearTool();
	});
	$effect(() => {
		const locale = store.cv.locale;
		if (appearanceOpen && !removed && !expired)
			untrack(() => {
				void loadField('appearance');
				if (locale === 'id') void loadForeignTerms();
			});
	});
	$effect(() => {
		if (targetOpen && !removed && !expired)
			untrack(() => {
				void loadField('target');
				requestSuggestions();
			});
	});
	async function loadField(field: OptionalField) {
		if (
			!mounted ||
			removed ||
			expired ||
			(field === 'target' && CareerFields) ||
			(field === 'collection' && CollectionSteps) ||
			(field === 'custom' && CustomSectionFields) ||
			(field === 'appearance' && TemplatePicker)
		)
			return;
		const id = store.cv.id;
		const mode = incognito.active;
		const expires = incognito.expiredAt;
		const current = () =>
			mounted &&
			!removed &&
			!expired &&
			store.cv.id === id &&
			incognito.active === mode &&
			incognito.expiredAt === expires;
		fieldFailed[field] = false;
		try {
			if (field === 'target') {
				const module = await (careerImport ??= import('#lib/ui/wizard/CareerFields.svelte'));
				if (current()) CareerFields = module.default;
			} else if (field === 'collection') {
				const module = await (collectionImport ??= import('#lib/ui/wizard/CollectionSteps.svelte'));
				if (current()) CollectionSteps = module.default;
			} else if (field === 'custom') {
				const module = await (customImport ??= import('./CustomSectionFields.svelte'));
				if (current()) CustomSectionFields = module.default;
			} else {
				const module = await (appearanceImport ??= import('#lib/ui/TemplatePicker.svelte'));
				if (current()) TemplatePicker = module.default;
			}
		} catch {
			if (field === 'target') careerImport = undefined;
			else if (field === 'collection') collectionImport = undefined;
			else if (field === 'custom') customImport = undefined;
			else appearanceImport = undefined;
			if (current()) fieldFailed[field] = true;
		}
	}
	function openSection(key: SectionKey) {
		if (!mounted || removed || expired || key === 'summary') return;
		if (key.startsWith('custom:')) void loadField('custom');
		else {
			void loadField('collection');
			requestGuidance();
		}
	}
	function requestSuggestions() {
		if (mounted && !removed && !expired) suggestionsWanted = true;
	}
	function requestGuidance() {
		if (!mounted || removed || expired) return;
		guidanceWanted = true;
		requestSuggestions();
	}
	function suggestionFocus(event: FocusEvent) {
		if (event.target instanceof Element && event.target.matches('input[role="combobox"]'))
			requestSuggestions();
	}
	async function loadForeignTerms() {
		if (ForeignTermsControls) return;
		const id = store.cv.id;
		const mode = incognito.active;
		foreignFailed = false;
		try {
			const module = await (foreignImport ??= import('./ForeignTermsControls.svelte'));
			if (
				mounted &&
				!removed &&
				!expired &&
				store.cv.id === id &&
				incognito.active === mode &&
				store.cv.locale === 'id' &&
				appearanceOpen
			)
				ForeignTermsControls = module.default;
		} catch {
			foreignImport = undefined;
			if (
				mounted &&
				store.cv.id === id &&
				incognito.active === mode &&
				store.cv.locale === 'id' &&
				appearanceOpen
			)
				foreignFailed = true;
		}
	}
	$effect(() => {
		const locale = store.cv.locale;
		const mode = incognito.active;
		const id = store.cv.id;
		void guidanceRetry;
		let current = true;
		suggestionsData = undefined;
		suggestionsFailed = false;
		if (suggestionsWanted && !removed && !expired)
			void loadSuggestions(locale).then(
				(data) => {
					if (
						current &&
						mounted &&
						!removed &&
						!expired &&
						store.cv.id === id &&
						incognito.active === mode &&
						store.cv.locale === locale
					)
						suggestionsData = data;
				},
				() => {
					if (current && mounted) suggestionsFailed = true;
				}
			);
		return () => {
			current = false;
		};
	});
	$effect(() => {
		const locale = store.cv.locale;
		const mode = incognito.active;
		const id = store.cv.id;
		void guidanceRetry;
		let current = true;
		examples = undefined;
		guidanceFailed = false;
		if (guidanceWanted && !removed && !expired)
			void loadGuidance(locale).then(
				(data) => {
					if (
						current &&
						mounted &&
						!removed &&
						!expired &&
						store.cv.id === id &&
						incognito.active === mode &&
						store.cv.locale === locale
					)
						examples = data;
				},
				() => {
					if (current && mounted) guidanceFailed = true;
				}
			);
		return () => {
			current = false;
		};
	});
	$effect(() => {
		const id = store.cv.personal.photoAssetId;
		let current = true;
		let url: string | null = null;
		photoUrl = undefined;
		photoError = false;
		photoMissing = false;
		if (id && !removed && !expired)
			void assetRepo.getPhotoUrl(id).then(
				(loaded) => {
					if (!current) {
						if (loaded) URL.revokeObjectURL(loaded);
						return;
					}
					url = loaded;
					photoUrl = loaded ?? undefined;
					photoMissing = loaded === null;
				},
				() => {
					if (current) photoError = true;
				}
			);
		return () => {
			current = false;
			if (url) URL.revokeObjectURL(url);
		};
	});
	$effect(() => {
		void conciseSource;
		void incognito.active;
		void removed;
		void expired;
		atsConcise = undefined;
		conciseSignature = undefined;
	});
	$effect(() => {
		const request = ++analysisRequest;
		const source = conciseSource;
		const mode = incognito.active;
		void atsRetry;
		if (!toolOpen || tool !== 'ats' || removed || expired) {
			atsLoading = false;
			return;
		}
		const cv = $state.snapshot(store.cv);
		const text = jobPost;
		atsLoading = true;
		atsFailed = false;
		atsKeywords = undefined;
		const timer = setTimeout(() => {
			analyzerLoad ??= import('#lib/core/ats/index.ts').then(({ createAtsAnalyzer }) => {
				const created = createAtsAnalyzer();
				if (!mounted) created.dispose();
				else analyzer = created;
				return created;
			});
			void analyzerLoad
				.then((engine) => {
					if (!mounted || request !== analysisRequest) return undefined;
					return engine.analyze(cv, text.trim() ? text : undefined);
				})
				.then((result) => {
					if (
						!result ||
						!mounted ||
						request !== analysisRequest ||
						removed ||
						expired ||
						mode !== incognito.active ||
						source !== contentSignature()
					)
						return;
					atsReport = result.report;
					atsKeywords = result.keywords;
					atsConcise = result.concise;
					conciseSignature = source;
					atsLoading = false;
				})
				.catch(() => {
					if (!mounted || request !== analysisRequest) return;
					analyzerLoad = undefined;
					atsReport = undefined;
					atsKeywords = undefined;
					atsConcise = undefined;
					atsLoading = false;
					atsFailed = true;
				});
		}, 400);
		return () => {
			clearTimeout(timer);
			if (analysisRequest === request) analysisRequest += 1;
		};
	});
	$effect(() => {
		void store.cv.updatedAt;
		if (keywordSignature && untrack(contentSignature) !== keywordSignature) clearKeywordUndo();
	});
	function clearKeywordUndo() {
		if (keywordUndo !== undefined) toast.dismiss(keywordUndo);
		keywordUndo = undefined;
		keywordSignature = undefined;
	}
	function contentSignature() {
		const cv = $state.snapshot(store.cv);
		return JSON.stringify({ ...cv, status: undefined, updatedAt: undefined });
	}
	function openTool(next: 'download' | 'ats' | 'jobs' | 'share') {
		if (!mounted || removed || expired) return;
		if (next === 'jobs') requestSuggestions();
		tool = next;
		toolOpen = true;
		void loadTool();
	}
	function clearTool() {
		toolRequest += 1;
		toolLoading = false;
		toolFailed = false;
	}
	async function loadTool() {
		const requested = tool;
		if (!mounted || !toolOpen || !requested || removed || expired) return;
		const request = ++toolRequest;
		toolFailed = false;
		if (
			(requested === 'download' && ExportPanel) ||
			(requested === 'ats' && AtsPanel) ||
			(requested === 'jobs' && JobLinks) ||
			(requested === 'share' && SharePanel)
		) {
			toolLoading = false;
			return;
		}
		const id = store.cv.id;
		const mode = incognito.active;
		const expiredAt = incognito.expiredAt;
		const current = () =>
			mounted &&
			toolOpen &&
			tool === requested &&
			request === toolRequest &&
			!removed &&
			!expired &&
			store.cv.id === id &&
			incognito.active === mode &&
			incognito.expiredAt === expiredAt;
		toolLoading = true;
		try {
			if (requested === 'download') {
				const module = await import('#lib/ui/ExportPanel.svelte');
				if (current()) ExportPanel = module.default;
			} else if (requested === 'ats') {
				const module = await import('#lib/ui/AtsPanel.svelte');
				if (current()) AtsPanel = module.default;
			} else if (requested === 'share') {
				const module = await import('#lib/ui/share/SharePanel.svelte');
				if (current()) SharePanel = module.default;
			} else {
				const module = await import('#lib/ui/JobLinks.svelte');
				if (current()) JobLinks = module.default;
			}
		} catch {
			if (current()) toolFailed = true;
		} finally {
			if (mounted && request === toolRequest) toolLoading = false;
		}
	}
	function clearVisual() {
		visualRequest += 1;
		VisualEditor = undefined;
		visualLoading = false;
		visualFailed = false;
	}
	function selectView(next: 'edit' | 'preview' | 'visual') {
		if (next === 'visual' && !visualAllowed) return;
		if (next === view && (next !== 'visual' || VisualEditor || visualLoading)) return;
		focusRequest += 1;
		view = next;
		if (next === 'visual') void loadVisual();
		else clearVisual();
	}
	async function loadVisual() {
		if (!visualAllowed || view !== 'visual') return;
		const request = ++visualRequest;
		const id = store.cv.id;
		const mode = incognito.active;
		const expiredAt = incognito.expiredAt;
		const current = () =>
			mounted &&
			visualAllowed &&
			view === 'visual' &&
			request === visualRequest &&
			store.cv.id === id &&
			incognito.active === mode &&
			incognito.expiredAt === expiredAt;
		visualLoading = true;
		visualFailed = false;
		try {
			const module = await import('./VisualEditor.svelte');
			if (current()) VisualEditor = module.default;
		} catch {
			if (current()) visualFailed = true;
		} finally {
			if (mounted && request === visualRequest) visualLoading = false;
		}
	}
	async function flushBeforeLeave() {
		if (removed) return false;
		await store.flush();
		if (store.saveState === 'error') {
			toast.error(t('wizard.saveError'));
			return false;
		}
		return mounted && !removed;
	}
	async function dashboard(event: MouseEvent) {
		if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		if (await flushBeforeLeave()) await goto(resolve('/(app)/cv'));
	}
	async function letters(event: MouseEvent) {
		if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		if (await flushBeforeLeave())
			await goto(resolve('/(app)/cv/[id]/surat', { id: store.cv.id }), { invalidateAll: true });
	}
	async function reload() {
		if (await store.reloadFromRepo()) loadedAt = store.cv.updatedAt;
		else store.applyExternalChange({ type: 'wiped' });
	}
	function shortcut(event: KeyboardEvent) {
		if (
			removed ||
			event.defaultPrevented ||
			event.altKey ||
			!(event.ctrlKey || event.metaKey) ||
			document.querySelector('dialog[open]')
		)
			return;
		if (
			event.target instanceof Element &&
			event.target.closest('input, textarea, select, [contenteditable]')
		)
			return;
		const key = event.key.toLowerCase();
		if (key !== 'z' && key !== 'y') return;
		event.preventDefault();
		if (key === 'y' || event.shiftKey) store.redo();
		else store.undo();
	}
	async function focusField(field: string, section?: string) {
		const request = ++focusRequest;
		const id = store.cv.id;
		const mode = incognito.active;
		const expires = incognito.expiredAt;
		let focusAnchor: Element | null | undefined;
		const current = () =>
			mounted &&
			request === focusRequest &&
			view === 'edit' &&
			!removed &&
			!expired &&
			container?.isConnected &&
			store.cv.id === id &&
			incognito.active === mode &&
			incognito.expiredAt === expires &&
			(focusAnchor === undefined ||
				!document.activeElement?.isConnected ||
				document.activeElement === document.body ||
				document.activeElement === focusAnchor);
		toolOpen = false;
		view = 'edit';
		clearVisual();
		await tick();
		if (!current()) return;
		// Modal close restores its trigger before this tick; only later focus moves cancel the jump.
		focusAnchor = document.activeElement;
		const row = section
			? [...(container?.querySelectorAll<HTMLElement>('[data-section-key]') ?? [])].find(
					(node) => node.dataset.sectionKey === section
				)
			: undefined;
		const toggle = row?.querySelector<HTMLButtonElement>('[data-section-toggle]');
		if (toggle?.getAttribute('aria-expanded') === 'false') toggle.click();
		if (row instanceof HTMLDetailsElement) row.open = true;
		if (section === 'target') await loadField('target');
		else if (section?.startsWith('custom:')) await loadField('custom');
		else if (section && section !== 'personal' && section !== 'summary')
			await loadField('collection');
		await tick();
		if (!current()) return;
		const control =
			document.getElementById(field) ??
			document.getElementById(`${field}-month`) ??
			document.getElementById(`${field}.0`) ??
			document.getElementById(`${field}-add`);
		let disclosure = control?.closest('details') ?? row?.querySelector('details');
		while (disclosure) {
			disclosure.open = true;
			disclosure = disclosure.parentElement?.closest('details') ?? null;
		}
		await tick();
		if (!current()) return;
		const target = control ?? toggle ?? row?.querySelector<HTMLElement>('summary');
		target?.focus({ preventScroll: true });
		target?.scrollIntoView({ block: 'center', behavior: 'instant' });
	}
	async function jump(target: AtsEditTarget) {
		await focusField(atsField(target) ?? '', target.section ?? target.step);
	}
	function applyShorter(point: ConcisePoint, text: string): boolean {
		if (
			!mounted ||
			removed ||
			expired ||
			!atsConcise ||
			conciseSignature !== contentSignature() ||
			!atsConcise.points.some((item) => item.key === point.key && item.text === point.text)
		)
			return false;
		return applyConcisePoint(store, point, text);
	}
	function canAddKeyword(term: string) {
		return (
			!removed &&
			store.cv.skills.hard.length < LIMITS.skillsPerGroup &&
			![...store.cv.skills.hard, ...store.cv.skills.soft, ...store.cv.skills.tools].some(
				(skill) => normalize(skill) === normalize(term)
			)
		);
	}
	function addKeyword(term: string) {
		if (
			!canAddKeyword(term) ||
			!atsKeywords?.keywords.some((item) => item.term === term && !item.inCv)
		)
			return;
		clearKeywordUndo();
		store.update(
			(draft) => {
				draft.skills.hard.push(term);
			},
			{ coalesceKey: `ats.skill.${newId()}` }
		);
		keywordSignature = contentSignature();
		keywordUndo = toast.info(t('atsPanel.added', { term }), {
			labelKey: 'wizard.undo',
			run: () => {
				if (!removed && keywordSignature === contentSignature()) store.undo();
				clearKeywordUndo();
			}
		});
	}
</script>

<svelte:window onkeydown={shortcut} />

{#snippet fieldStatus(field: OptionalField)}
	<p role={fieldFailed[field] ? 'alert' : 'status'}>
		{t(fieldFailed[field] ? 'visualEditor.toolLoadError' : 'common.loading')}
	</p>
	{#if fieldFailed[field]}
		<Button variant="ghost" onclick={() => void loadField(field)}>{t('wizard.retry')}</Button>
	{/if}
{/snippet}

<div class="full-editor" bind:this={container} data-testid="full-editor">
	{#if removed}
		<Card>
			<div
				class="removed-notice"
				role="alert"
				tabindex="-1"
				bind:this={removalNotice}
				data-testid="removed-cv"
			>
				<p>{t(expired ? 'incognito.expiredMessage' : 'wizard.externalRemoved')}</p>
				<div class="button-row">
					<Button href="/buat">{t('wizard.startNew')}</Button><Button
						href="/cv"
						variant="secondary"
					>
						{t('nav.myCvs')}
					</Button>
				</div>
			</div>
		</Card>
	{:else}
		<header class="editor-heading">
			<div>
				<h1>{t('editor.title')}</h1>
				<p>{t('editor.description')}</p>
			</div>
			<Button href="/cv" variant="ghost" onclick={dashboard}>{t('nav.myCvs')}</Button>
		</header>
		{#if memory}<p class="notice" role="status">{t('wizard.memoryWarning')}</p>{/if}
		{#if store.externalChange === 'updated'}<div class="notice" role="alert">
				<p>{t('wizard.externalUpdated')}</p>
				<div class="button-row">
					<Button variant="secondary" onclick={reload}>{t('wizard.reload')}</Button><Button
						variant="ghost"
						onclick={() => store.keepLocalVersion()}
					>
						{t('wizard.keepLocal')}
					</Button>
				</div>
			</div>{/if}
		<div class="editor-toolbar">
			<div
				role="status"
				aria-live="polite"
				class="save-status"
				data-testid="save-status"
				data-save-state={store.saveState === 'error'
					? 'error'
					: store.saveState === 'saving' || pendingSave
						? 'saving'
						: 'saved'}
			>
				{#if store.saveState === 'error'}<span class="error">{t('wizard.saveError')}</span><Button
						variant="ghost"
						onclick={() => store.flush()}
					>
						{t('wizard.retry')}
					</Button>
				{:else if store.saveState === 'saving' || pendingSave}{t('wizard.saving')}
				{:else}{t(
						incognito.active ? 'incognito.saved' : memory ? 'wizard.savedMemory' : 'wizard.saved'
					)}{/if}
			</div>
			<div class="history">
				<Button
					variant="secondary"
					aria-label={t('wizard.undo')}
					title={t('wizard.undo')}
					disabled={!store.canUndo}
					onclick={() => store.undo()}
				>
					↶
				</Button><Button
					variant="secondary"
					aria-label={t('wizard.redo')}
					title={t('wizard.redo')}
					disabled={!store.canRedo}
					onclick={() => store.redo()}
				>
					↷
				</Button>
			</div>
			<div class="tools">
				<Button onclick={() => openTool('download')}>{t('editor.download')}</Button><Button
					href={`/cv/${store.cv.id}/surat`}
					variant="secondary"
					onclick={letters}
				>
					{t('nav.letter')}
				</Button><Button variant="secondary" onclick={() => openTool('ats')}>
					{t('dashboard.checkAts')}
				</Button>{#if !incognito.active}<Button
						variant="secondary"
						onclick={() => openTool('share')}
					>
						{t('share.button')}
					</Button>{/if}<Button variant="ghost" onclick={() => openTool('jobs')}>
					{t('jobLinks.dialogTitle')}
				</Button>
			</div>
		</div>
		<div
			class="view-switch"
			class:has-visual={store.cv.kind === 'creative'}
			role="group"
			aria-label={t('editor.view')}
		>
			<button type="button" aria-pressed={view === 'edit'} onclick={() => selectView('edit')}>
				{t('editor.edit')}
			</button><button
				type="button"
				aria-pressed={view === 'preview'}
				onclick={() => selectView('preview')}
			>
				{t('editor.preview')}
			</button>
			{#if store.cv.kind === 'creative'}<button
					type="button"
					aria-pressed={view === 'visual'}
					disabled={!visualAllowed}
					onclick={() => selectView('visual')}
				>
					{t('visualEditor.mode')}
				</button>{/if}
		</div>
		<div
			class="workspace"
			class:show-preview={view === 'preview'}
			class:visual-capable={store.cv.kind === 'creative'}
			hidden={view === 'visual'}
			inert={view === 'visual'}
		>
			<div class="editor-form" onfocusin={suggestionFocus}>
				{#if guidanceFailed || suggestionsFailed}<p class="notice">
						{t('wizard.loadError')}
						<Button variant="ghost" onclick={() => guidanceRetry++}>{t('wizard.retry')}</Button>
					</p>{/if}
				<form
					novalidate
					autocomplete={incognito.active ? 'off' : undefined}
					onsubmit={(event) => event.preventDefault()}
				>
					<details class="fixed-section" open data-section-key="personal">
						<summary>{t('wizard.steps.personal.title')}</summary>
						<div class="section-body">
							<PersonalStep
								{store}
								issues={[]}
								{suggestionsData}
								{photoUrl}
								deferAi={true}
							/>{#if photoError || photoMissing}<p class="error">
									{t(photoMissing ? 'wizard.photoMissing' : 'wizard.photoFailed')}
								</p>{/if}
						</div>
					</details>
					<details class="fixed-section" data-section-key="target" bind:open={targetOpen}>
						<summary>{t('wizard.steps.target.title')}</summary>
						<div class="section-body">
							{#if CareerFields}<CareerFields {store} {suggestionsData} />
							{:else if targetOpen}{@render fieldStatus('target')}{/if}
						</div>
					</details>
				</form>
				<SectionList {store} onopen={openSection}>
					{#snippet renderSection(section, opened)}
						<form
							novalidate
							autocomplete={incognito.active ? 'off' : undefined}
							onsubmit={(event) => event.preventDefault()}
						>
							{#if section.key === 'summary'}<SummaryFields
									{store}
									{examples}
									{suggestionsData}
									deferAi={true}
									onrequestGuidance={requestGuidance}
									{guidanceFailed}
								/>
							{:else if opened && section.custom}
								{#if CustomSectionFields}<CustomSectionFields
										{store}
										sectionKey={section.key as CustomSectionKey}
									/>
								{:else}{@render fieldStatus('custom')}{/if}
							{:else if opened && CollectionSteps}
								{#if section.key === 'education' || section.key === 'experience' || section.key === 'organizations' || section.key === 'projects'}<CollectionSteps
										{store}
										step={section.key}
										issues={[]}
										{examples}
										{suggestionsData}
										deferAi={true}
									/>
								{:else if section.key === 'skills' || section.key === 'languages' || section.key === 'certifications' || section.key === 'awards'}<CollectionSteps
										{store}
										step="skills"
										skillSection={section.key}
										issues={[]}
										{examples}
										{suggestionsData}
										deferAi={true}
									/>
								{/if}
							{:else if opened}{@render fieldStatus('collection')}{/if}
						</form>
					{/snippet}
				</SectionList>
				<details class="fixed-section" bind:open={appearanceOpen}>
					<summary>{t('editor.appearance')}</summary>
					<div class="section-body">
						{#if TemplatePicker}<TemplatePicker {store} {model} />
						{:else if appearanceOpen}{@render fieldStatus('appearance')}{/if}
						{#if store.cv.locale === 'id'}
							{#if ForeignTermsControls}<ForeignTermsControls {store} />
							{:else if foreignFailed}<p role="alert">{t('foreignTerms.loadError')}</p>
								<Button variant="secondary" onclick={() => void loadForeignTerms()}>
									{t('wizard.retry')}
								</Button>
							{:else if appearanceOpen}<p role="status">{t('common.loading')}</p>{/if}
						{/if}
					</div>
				</details>
			</div>
			<aside class="preview-panel" aria-label={t('preview.label')}>
				<div class="preview-sticky"><CvPreview {model} /></div>
			</aside>
		</div>
		{#if view === 'visual' && visualAllowed}<div
				class="visual-workspace"
				aria-busy={visualLoading || undefined}
			>
				{#if VisualEditor}<VisualEditor {store} {photoUrl} onformrequest={focusField} />
				{:else}<div class="visual-placeholder" role="status" data-testid="visual-editor-loading">
						<p>{t(visualFailed ? 'visualEditor.loadError' : 'visualEditor.loading')}</p>
						{#if visualFailed}<Button variant="secondary" onclick={loadVisual}>
								{t('visualEditor.retry')}
							</Button>{/if}
					</div>{/if}
			</div>{/if}
		<Dialog
			bind:open={toolOpen}
			title={tool === 'download'
				? t('editor.download')
				: tool === 'ats'
					? t('atsPanel.title')
					: tool === 'share'
						? t('share.title')
						: t('jobLinks.dialogTitle')}
		>
			{#if toolOpen}
				{#if toolLoading}
					<p role="status">{t('common.loading')}</p>
				{:else if toolFailed}
					<div role="alert">
						<p>{t('visualEditor.toolLoadError')}</p>
						<Button variant="secondary" onclick={() => void loadTool()}>
							{t('visualEditor.retry')}
						</Button>
					</div>
				{:else if tool === 'download' && ExportPanel}<ExportPanel
						cv={store.cv}
						beforeLeave={flushBeforeLeave}
						returnToEditor
					/>
				{:else if tool === 'share' && SharePanel}<SharePanel
						cv={store.cv}
						beforeSave={flushBeforeLeave}
					/>
				{:else if tool === 'ats' && AtsPanel}<AtsPanel
						report={atsReport}
						keywords={atsKeywords}
						concise={atsConcise}
						locale={store.cv.locale}
						conciseResetKey={`${store.cv.id}:${conciseSource}:${incognito.active}`}
						onapply={applyShorter}
						loading={atsLoading}
						failed={atsFailed}
						bind:jobPost
						onjump={jump}
						onadd={addKeyword}
						onretry={() => atsRetry++}
						canAdd={canAddKeyword}
					/>
				{:else if tool === 'jobs' && JobLinks}<JobLinks
						cv={store.cv}
						suggestionData={suggestionsData}
						onfillTarget={(event) => {
							event.preventDefault();
							void focusField('targetRole', 'target');
						}}
					/>{/if}
			{/if}
		</Dialog>
	{/if}
</div>

<style>
	.full-editor {
		max-width: 90rem;
		margin: 0 auto;
		padding: 1.25rem 1rem 3rem;
		min-width: 0;
	}
	.editor-heading,
	.editor-toolbar,
	.button-row,
	.history,
	.tools {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.editor-heading {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		margin-bottom: 1.25rem;
		gap: 0.375rem 0.75rem;
	}
	.editor-heading > div {
		display: contents;
	}
	.editor-heading > :global(.button) {
		grid-column: 2;
		grid-row: 1;
	}
	h1 {
		font-size: clamp(1.65rem, 3vw, 2rem);
		font-weight: 650;
	}
	.editor-heading p {
		grid-column: 1 / -1;
		grid-row: 2;
		color: var(--color-text-muted);
		margin-top: 0.375rem;
		line-height: 1.6;
	}
	.editor-toolbar {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 0.75rem;
		margin-bottom: 1rem;
		padding: 0.875rem;
		background: var(--color-brand-50);
		border-radius: var(--radius-lg);
	}
	.save-status {
		flex: 1 1 12rem;
		min-width: 0;
		font-size: 0.875rem;
	}
	.history {
		flex-wrap: nowrap;
	}
	.tools {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr);
		align-items: stretch;
	}
	.tools :global(.button) {
		min-width: 0;
		padding-inline: 0.625rem;
		text-align: center;
	}
	.notice {
		padding: 1rem;
		margin-block: 1rem;
		border-radius: var(--radius-md);
		background: var(--color-cream);
		line-height: 1.6;
	}
	.error {
		color: var(--color-danger);
	}
	.view-switch {
		display: flex;
		margin-bottom: 1rem;
		padding: 0.25rem;
		border-radius: var(--radius-md);
		background: var(--color-mint);
	}
	.view-switch button {
		flex: 1;
		min-height: 44px;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		font: inherit;
		color: var(--color-text);
		cursor: pointer;
	}
	.view-switch button[aria-pressed='true'] {
		background: var(--color-surface);
	}
	.view-switch button:focus-visible {
		outline: 2px solid var(--color-brand-ink);
		outline-offset: 2px;
	}
	.workspace,
	.editor-form,
	.preview-panel,
	.visual-workspace {
		min-width: 0;
	}
	.workspace[hidden] {
		display: none;
	}
	.visual-workspace {
		min-height: calc(100svh - 10rem);
	}
	.visual-placeholder {
		display: grid;
		justify-items: start;
		align-content: start;
		gap: 1rem;
		padding-block: 1rem;
		color: var(--color-text-muted);
	}
	.preview-panel {
		display: none;
	}
	.show-preview .editor-form {
		display: none;
	}
	.show-preview .preview-panel {
		display: block;
	}
	.fixed-section {
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
		background: var(--color-surface);
		margin-bottom: 1rem;
		overflow-wrap: anywhere;
	}
	.fixed-section > summary {
		padding: 1rem;
		scroll-margin-top: 6rem;
		min-height: 52px;
		cursor: pointer;
		font-weight: 600;
	}
	.section-body {
		padding: 0 1rem 1.25rem;
	}
	.fixed-section[open] > .section-body {
		animation: ui-content-reveal 160ms ease-out;
	}
	.removed-notice {
		padding: 0.5rem;
		line-height: 1.7;
	}
	.removed-notice .button-row {
		margin-top: 1rem;
	}
	@media (min-width: 640px) {
		.full-editor {
			padding: 1.75rem 1.5rem 3rem;
		}
		.tools {
			grid-column: auto;
			display: flex;
		}
		.editor-toolbar {
			grid-template-columns: minmax(0, 1fr) auto auto;
		}
	}
	@media (min-width: 1024px) {
		.workspace {
			display: grid;
			grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
			gap: 1.5rem;
			align-items: start;
		}
		.preview-panel {
			display: block;
			position: sticky;
			top: 5.5rem;
			max-height: calc(100svh - 6.5rem);
			overflow: auto;
			/* Prevents the CvPreview scale from oscillating as the scrollbar toggles. */
			scrollbar-gutter: stable;
		}
		.show-preview .editor-form {
			display: block;
		}
		.workspace.visual-capable.show-preview {
			grid-template-columns: minmax(0, 1fr);
		}
		.workspace.visual-capable.show-preview .editor-form {
			display: none;
		}
		.workspace.visual-capable.show-preview .preview-panel {
			position: static;
			justify-self: center;
			width: min(100%, 210mm);
			max-height: none;
			overflow: visible;
		}
		.view-switch:not(.has-visual) {
			display: none;
		}
	}
</style>
