import { readFile } from 'node:fs/promises';
import { expect, test as base, type Page } from '@playwright/test';
import { sampleCvAts } from '../../src/lib/core/fixtures/sample-cv-ats.ts';

const cvId = 'presentation-options-cv';

function fixture() {
	const cv = structuredClone(sampleCvAts);
	cv.id = cvId;
	cv.locale = 'en';
	cv.personal.links = [
		{ id: 'link-github', label: 'GitHub', url: 'https://github.com/nadia-presentation' }
	];
	cv.skills = { hard: ['TypeScript', 'SQL'], soft: ['Communication'], tools: ['Git'] };
	cv.languages = [
		{ id: 'language-english', name: 'English', level: 'professional', score: 'IELTS 7.0' }
	];
	return cv;
}

const test = base.extend({
	storageState: async ({ baseURL }, use) => {
		if (!baseURL) throw new Error('A local preview URL is required.');
		const state = {
			cookies: [],
			origins: [
				{
					origin: new URL(baseURL).origin,
					localStorage: [{ name: 'cvmaker.uiLocale', value: 'id' }],
					indexedDB: [
						{
							name: 'cvmaker',
							version: 1,
							stores: [
								{
									name: 'cvs',
									keyPath: 'id',
									autoIncrement: false,
									indexes: [],
									records: [{ value: fixture() }]
								},
								{ name: 'assets', keyPath: 'id', autoIncrement: false, indexes: [], records: [] },
								{ name: 'meta', autoIncrement: false, indexes: [], records: [] }
							]
						}
					]
				}
			]
		};
		await use(state);
	}
});

async function editView(page: Page) {
	if ((page.viewportSize()?.width ?? 0) < 1024) {
		await page.getByRole('button', { name: 'Ubah', exact: true }).click();
	}
}

async function openSection(page: Page, key: string) {
	await editView(page);
	const section = page.locator(`[data-testid="editor-section"][data-section-key="${key}"]`);
	const toggle = section.locator('button[aria-expanded]').first();
	if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
	return section;
}

async function preview(page: Page) {
	if ((page.viewportSize()?.width ?? 0) < 1024) {
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
	}
	const paper = page.getByTestId('cv-preview');
	await expect(paper).toBeVisible();
	return paper;
}

test('skill style and label choices persist and reach preview, text export and print', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`/cv/${cvId}/edit`);
	await expect(page.getByTestId('full-editor')).toBeVisible();
	const skills = await openSection(page, 'skills');
	await expect(skills.getByLabel('Tampilan skill di CV', { exact: true })).toHaveValue('inline');
	await expect(skills.getByLabel('Tampilkan nama kelompok skill', { exact: true })).toBeChecked();
	await skills.getByLabel('Tampilan skill di CV', { exact: true }).selectOption('bullets');
	await skills.getByLabel('Tampilkan nama kelompok skill', { exact: true }).uncheck();
	await page.getByLabel('Tampilkan nama tautan di CV', { exact: true }).uncheck();
	const languages = await openSection(page, 'languages');
	await languages.getByLabel('Tingkat kemampuan', { exact: true }).selectOption('');
	await expect(page.getByTestId('save-status')).toHaveAttribute('data-save-state', 'saved');
	await page.reload();
	const savedSkills = await openSection(page, 'skills');
	await expect(savedSkills.getByLabel('Tampilan skill di CV', { exact: true })).toHaveValue(
		'bullets'
	);
	await expect(
		savedSkills.getByLabel('Tampilkan nama kelompok skill', { exact: true })
	).not.toBeChecked();
	await expect(page.getByLabel('Tampilkan nama tautan di CV', { exact: true })).not.toBeChecked();
	const savedLanguages = await openSection(page, 'languages');
	await expect(savedLanguages.getByLabel('Tingkat kemampuan', { exact: true })).toHaveValue('');
	const paper = await preview(page);
	const skillsOutput = paper
		.locator('section')
		.filter({ has: page.getByRole('heading', { name: 'Skills', exact: true }) });
	await expect(skillsOutput.locator('li')).toHaveText([
		'TypeScript',
		'SQL',
		'Communication',
		'Git'
	]);
	await expect(paper).not.toContainText('Technical Skills:');
	await expect(paper).not.toContainText('GitHub:');
	await expect(
		paper.getByRole('link', { name: 'github.com/nadia-presentation', exact: true })
	).toBeVisible();
	await expect(paper).toContainText('IELTS 7.0');
	await expect(paper).not.toContainText('Professional');

	await page.getByRole('button', { name: 'Unduh', exact: true }).click();
	const exportPanel = page.getByTestId('export-panel');
	const downloadEvent = page.waitForEvent('download');
	await exportPanel.getByRole('button', { name: 'Teks (.txt)', exact: true }).click();
	const download = await downloadEvent;
	const filePath = await download.path();
	expect(filePath).toBeTruthy();
	const text = await readFile(filePath!, 'utf8');
	expect(text).toContain('- TypeScript\n- SQL');
	expect(text).not.toContain('Technical Skills:');
	expect(text).not.toContain('GitHub:');
	expect(text).not.toContain('Professional');
	await exportPanel.getByRole('link', { name: 'PDF untuk melamar', exact: true }).click();
	const printPaper = page.getByTestId('print-paper');
	await expect(
		printPaper
			.locator('section')
			.filter({ has: page.getByRole('heading', { name: 'Skills', exact: true }) })
			.locator('li')
	).toHaveText(['TypeScript', 'SQL', 'Communication', 'Git']);
	await expect(printPaper).not.toContainText('Technical Skills:');
	await expect(printPaper).not.toContainText('GitHub:');
	expect(errors).toEqual([]);
});

test('new language has no proficiency selected and an existing level can be restored', async ({
	page
}) => {
	await page.goto(`/cv/${cvId}/edit`);
	const languages = await openSection(page, 'languages');
	const existing = languages.getByLabel('Tingkat kemampuan', { exact: true });
	await expect(existing).toHaveValue('professional');
	await existing.selectOption('');
	await existing.selectOption('fluent');
	await expect(existing).toHaveValue('fluent');
	await languages.getByRole('button', { name: 'Tambah Bahasa', exact: true }).click();
	const added = languages.locator('.item-card').last();
	await expect(added.getByLabel('Tingkat kemampuan', { exact: true })).toHaveValue('');
	await added.getByRole('combobox', { name: 'Nama', exact: true }).fill('Japanese');
	await added.getByRole('combobox', { name: 'Nama', exact: true }).press('Escape');
	await expect(page.getByTestId('save-status')).toHaveAttribute('data-save-state', 'saved');
	const paper = await preview(page);
	await expect(paper).toContainText('Japanese');
	await expect(paper).toContainText('Fluent');
	await expect(paper).not.toContainText('undefined');
});
