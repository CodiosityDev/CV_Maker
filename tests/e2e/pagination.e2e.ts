import { readFile } from 'node:fs/promises';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { sampleCvAts } from '../../src/lib/core/fixtures/sample-cv-ats.ts';
import type { CVDocument } from '../../src/lib/core/schema/types.ts';

const cvId = 'pagination-regression-cv';
const templates = [
	{ id: 'ats-klasik', topMm: 16, bottomMm: 16 },
	{ id: 'ats-modern', topMm: 18, bottomMm: 18 },
	{ id: 'ats-ringkas', topMm: 10, bottomMm: 10 },
	{ id: 'creative-sidebar', topMm: 14, bottomMm: 14 },
	{ id: 'creative-header', topMm: 7, bottomMm: 16 },
	{ id: 'creative-timeline', topMm: 16, bottomMm: 16 }
] as const;

function fixture(templateId = 'ats-klasik'): CVDocument {
	const cv = structuredClone(sampleCvAts);
	cv.id = cvId;
	cv.locale = 'en';
	cv.templateId = templateId;
	cv.kind = templateId.startsWith('ats-') ? 'ats' : 'creative';
	cv.personal.fullName = 'Pagination Fixture';
	cv.personal.headline = 'Data Analyst';
	cv.personal.links = [];
	cv.summary =
		'Graduate with practical experience delivering research, volunteer programmes, and reliable reporting for community organisations.';
	cv.education = [];
	cv.organizations = [];
	cv.projects = [];
	cv.skills = { hard: [], soft: [], tools: [] };
	cv.languages = [];
	cv.certifications = [];
	cv.awards = [];
	cv.experience = Array.from({ length: templateId === 'ats-ringkas' ? 8 : 6 }, (_, index) => ({
		id: `experience-${index}`,
		type: 'fulltime',
		role: `ENTRY${index + 1}MARKER Research Coordinator`,
		company: `Community Programme ${index + 1}`,
		dates: { start: '2021-03', end: '2024-03', current: false },
		bullets: Array.from(
			{ length: 3 },
			(_, point) =>
				`NOTE${index + 1}POINT${point + 1} Maintained reliable research schedules and collaborated with volunteers to improve reporting processes for recurring community development events.`
		)
	}));
	return cv;
}

const test = base.extend<{ cvDocument: CVDocument }>({
	cvDocument: [fixture(), { option: true }],
	storageState: async ({ baseURL, cvDocument }, use) => {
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
									records: [{ value: cvDocument }]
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

interface PdfPage {
	text: string;
	top: number;
	bottom: number;
}

async function inspectPdf(bytes: Uint8Array): Promise<PdfPage[]> {
	const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, verbosity: 0 });
	try {
		const pdf = await task.promise;
		const pages: PdfPage[] = [];
		for (let number = 1; number <= pdf.numPages; number += 1) {
			const page = await pdf.getPage(number);
			const content = await page.getTextContent();
			const items = content.items.filter((item) => 'str' in item && item.str.trim());
			pages.push({
				text: items.map((item) => ('str' in item ? item.str : '')).join(''),
				top: Math.min(
					...items.map((item) =>
						'transform' in item ? page.view[3]! - item.transform[5] - item.height : Infinity
					)
				),
				bottom: Math.min(
					...items.map((item) => ('transform' in item ? item.transform[5] : Infinity))
				)
			});
		}
		return pages;
	} finally {
		await task.destroy();
	}
}

async function openPreview(page: Page) {
	await page.goto(`/cv/${cvId}/edit`);
	await expect(page.getByTestId('full-editor')).toBeVisible();
	if ((page.viewportSize()?.width ?? 0) < 1024) {
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
	}
	const preview = page.getByTestId('cv-preview');
	await expect(preview).toBeVisible();
	await expect(preview.getByTestId('cv-page')).toBeVisible();
	return preview;
}

async function pageCount(paper: Locator): Promise<number> {
	return Number(await paper.getByTestId('paginated-paper').getAttribute('data-page-count'));
}

async function downloadPdf(page: Page): Promise<Uint8Array> {
	await page.goto(`/cv/${cvId}/print`);
	await expect(page.getByTestId('print-paper')).toBeVisible();
	await page
		.getByRole('checkbox', { name: 'Kunci PDF agar tidak bisa diedit di aplikasi lain' })
		.uncheck();
	await page.evaluate(() => {
		Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
	});
	const event = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Simpan PDF', exact: true }).click();
	const downloaded = await event;
	const path = await downloaded.path();
	if (!path) throw new Error('Expected a downloaded PDF.');
	return new Uint8Array(await readFile(path));
}

for (const template of templates) {
	test.describe(template.id, () => {
		const cv = fixture(template.id);
		test.use({ cvDocument: cv });

		test('preview shows physical pages and the PDF keeps continuation margins and every entry', async ({
			page
		}, testInfo) => {
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			const preview = await openPreview(page);
			await expect.poll(() => pageCount(preview)).toBeGreaterThan(1);
			const count = await pageCount(preview);
			const sheet = preview.getByTestId('cv-page');
			await expect(sheet).toHaveAttribute('data-page-index', '0');
			await expect(
				preview.getByRole('button', { name: 'Halaman sebelumnya', exact: true })
			).toBeDisabled();
			const box = await sheet.boundingBox();
			expect(box).not.toBeNull();
			expect(Math.abs(box!.height / box!.width - 297 / 210)).toBeLessThan(0.015);
			for (let entry = 1; entry <= cv.experience.length; entry += 1) {
				expect((await preview.textContent())?.split(`ENTRY${entry}MARKER`)).toHaveLength(2);
			}
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				)
			).toBeLessThanOrEqual(0);

			const pdfPages = await inspectPdf(await downloadPdf(page));
			expect(pdfPages).toHaveLength(count);
			if (template.id === 'ats-klasik') expect(count).toBe(2);
			const text = pdfPages.map((item) => item.text).join('');
			for (let entry = 1; entry <= cv.experience.length; entry += 1) {
				expect(text.split(`ENTRY${entry}MARKER`)).toHaveLength(2);
				for (let point = 1; point <= 3; point += 1)
					expect(text.split(`NOTE${entry}POINT${point}`)).toHaveLength(2);
			}
			for (const [index, pdfPage] of pdfPages.entries()) {
				expect(pdfPage.top, `top margin on page ${index + 1}`).toBeGreaterThanOrEqual(
					(template.topMm * 72) / 25.4 - 3
				);
				expect(pdfPage.bottom, `bottom margin on page ${index + 1}`).toBeGreaterThanOrEqual(
					(template.bottomMm * 72) / 25.4 - 3
				);
			}

			const secondEntry = pdfPages[1]!.text.match(/ENTRY\d+MARKER/)?.[0];
			expect(secondEntry).toBeTruthy();
			const printPager = page.getByTestId('paginated-paper');
			await expect(printPager).toHaveAttribute('data-page-count', String(count));
			await printPager.getByRole('button', { name: 'Halaman berikutnya', exact: true }).click();
			await expect(printPager.getByTestId('cv-page')).toHaveAttribute('data-page-index', '1');
			const heading = printPager.getByRole('heading', { name: new RegExp(secondEntry!) });
			const headingBox = await heading.boundingBox();
			const pageBox = await printPager.getByTestId('cv-page').boundingBox();
			expect(headingBox).not.toBeNull();
			expect(pageBox).not.toBeNull();
			expect(headingBox!.x).toBeGreaterThanOrEqual(pageBox!.x);
			expect(headingBox!.x + headingBox!.width).toBeLessThanOrEqual(
				pageBox!.x + pageBox!.width + 1
			);
			expect(headingBox!.y - pageBox!.y).toBeGreaterThanOrEqual(
				(template.topMm / 210) * pageBox!.width - 2
			);
			await printPager.getByRole('button', { name: 'Halaman sebelumnya', exact: true }).click();
			await expect(printPager.getByTestId('cv-page')).toHaveAttribute('data-page-index', '0');

			if (template.id === 'ats-klasik' && testInfo.project.name === 'desktop-1280') {
				await page.emulateMedia({ media: 'print' });
				const nativePages = await inspectPdf(
					await page.pdf({ preferCSSPageSize: true, printBackground: true })
				);
				expect(nativePages).toHaveLength(count);
				for (const pdfPage of nativePages) {
					expect(pdfPage.top).toBeGreaterThanOrEqual((template.topMm * 72) / 25.4 - 3);
					expect(pdfPage.bottom).toBeGreaterThanOrEqual((template.bottomMm * 72) / 25.4 - 3);
				}
			}
			expect(errors).toEqual([]);
		});
	});
}

test.describe('content changes', () => {
	const cv = fixture();
	cv.experience = cv.experience.slice(0, 3).map((entry, index) => ({
		...entry,
		bullets: Array.from(
			{ length: 6 },
			(_, point) =>
				`NOTE${index + 1}POINT${point + 1} Maintained reliable research schedules and collaborated with volunteers to improve reporting processes for recurring community development events.`
		)
	}));
	test.use({ cvDocument: cv });

	test('editing long content recalculates the preview and returns to a valid page', async ({
		page
	}) => {
		const preview = await openPreview(page);
		await expect.poll(() => pageCount(preview)).toBe(2);
		await preview.getByRole('button', { name: 'Halaman berikutnya', exact: true }).click();
		await expect(preview.getByTestId('cv-page')).toHaveAttribute('data-page-index', '1');
		if ((page.viewportSize()?.width ?? 0) < 1024) {
			await page.getByRole('button', { name: 'Ubah', exact: true }).click();
		}
		const experience = page.locator(
			'[data-testid="editor-section"][data-section-key="experience"]'
		);
		const toggle = experience.locator('button[aria-expanded]').first();
		if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
		const cards = experience.locator('.item-card');
		for (let entry = 0; entry < cv.experience.length; entry += 1) {
			const card = cards.nth(entry);
			if ((await card.getAttribute('open')) === null) await card.locator('.card-summary').click();
			for (let point = 0; point < cv.experience[entry]!.bullets.length; point += 1)
				await card
					.locator('.bullets textarea')
					.nth(point)
					.fill(`NOTE${entry + 1}POINT${point + 1}`);
		}
		if ((page.viewportSize()?.width ?? 0) < 1024) {
			await page.getByRole('button', { name: 'Preview', exact: true }).click();
		}
		await expect.poll(() => pageCount(preview)).toBe(1);
		await expect(preview.getByTestId('cv-page')).toHaveAttribute('data-page-index', '0');
		await expect(
			preview.getByRole('button', { name: 'Halaman berikutnya', exact: true })
		).toBeDisabled();
		await expect(page.getByTestId('save-status')).toHaveAttribute('data-save-state', 'saved');
		const pdf = await inspectPdf(await downloadPdf(page));
		await expect(page.getByTestId('paginated-paper')).toHaveAttribute('data-page-count', '1');
		for (let entry = 1; entry <= cv.experience.length; entry += 1)
			expect(pdf[0]!.text).toContain(`ENTRY${entry}MARKER`);
		expect(pdf).toHaveLength(1);
	});
});
