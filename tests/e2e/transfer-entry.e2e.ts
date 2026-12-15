import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { sampleCvAts } from '../../src/lib/core/fixtures/sample-cv-ats.ts';
import { LIMITS, type CVDocument } from '../../src/lib/core/schema/index.ts';

const cvId = 'transfer-entry-cv';
const role = 'Koordinator Acara';
const company = 'Komunitas Nusantara';
const bullets = ['Mengelola 12 relawan.', 'Mengatur anggaran kegiatan Rp20 juta.'];

function fixture(): CVDocument {
	const cv = structuredClone(sampleCvAts);
	cv.id = cvId;
	cv.experience = [
		{
			id: 'experience-to-transfer',
			type: 'parttime',
			role,
			company,
			location: 'Jakarta',
			dates: { start: '2022-03', end: '2024-01', current: false },
			bullets
		}
	];
	cv.organizations = [
		{
			id: 'existing-organization',
			name: 'Himpunan Alumni',
			role: 'Ketua Divisi',
			dates: { start: '2021-09', current: true },
			bullets: ['Memimpin kegiatan alumni.']
		}
	];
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

const transferredCard = (section: Locator) =>
	section.locator('.item-card').filter({ hasText: `${role} — ${company}` });

async function openCard(card: Locator) {
	if ((await card.getAttribute('open')) === null) await card.locator('.card-summary').click();
}

async function actions(card: Locator) {
	const row = card.locator('..');
	await row.locator('.action-menu > summary').click();
	return row.locator('.menu-actions');
}

async function move(card: Locator, destination: 'Organisasi' | 'Pengalaman kerja') {
	await (
		await actions(card)
	)
		.getByRole('button', { name: `Pindahkan ke ${destination}`, exact: true })
		.click();
}

async function saved(page: Page) {
	await expect(page.getByTestId('save-status')).toHaveAttribute('data-save-state', 'saved');
}

async function assertSharedFields(card: Locator, isOrganization: boolean) {
	await openCard(card);
	await expect(card.getByRole('combobox', { name: 'Posisi / peran', exact: true })).toHaveValue(
		role
	);
	await expect(
		card.getByLabel(isOrganization ? 'Nama' : 'Perusahaan / tempat kerja', { exact: true })
	).toHaveValue(company);
	const start = card.getByRole('group', { name: 'Mulai', exact: true });
	await expect(start.getByLabel('Bulan', { exact: true })).toHaveValue('03');
	await expect(start.getByLabel('Tahun', { exact: true })).toHaveValue('2022');
	const end = card.getByRole('group', { name: 'Selesai', exact: true });
	await expect(end.getByLabel('Bulan', { exact: true })).toHaveValue('01');
	await expect(end.getByLabel('Tahun', { exact: true })).toHaveValue('2024');
	for (const [index, text] of bullets.entries()) {
		await expect(card.locator('.bullets textarea').nth(index)).toHaveValue(text);
	}
}

test('an entry moves between experience and organizations with undo and persists all its details', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`/cv/${cvId}/edit`);
	let experience = await openSection(page, 'experience');
	await move(transferredCard(experience), 'Organisasi');
	await expect(experience.locator('.item-card')).toHaveCount(0);
	await expect(
		experience.getByRole('button', { name: 'Tambah Pengalaman kerja / magang' })
	).toBeFocused();
	await page.locator('.toaster').getByRole('button', { name: 'Urungkan', exact: true }).click();
	await expect(experience.locator('.item-card')).toHaveCount(1);
	await expect(
		transferredCard(experience).getByLabel('Jenis pengalaman', { exact: true })
	).toBeFocused();
	await assertSharedFields(transferredCard(experience), false);
	await move(transferredCard(experience), 'Organisasi');
	await saved(page);
	await page.reload();
	experience = await openSection(page, 'experience');
	await expect(experience.locator('.item-card')).toHaveCount(0);
	let organizations = await openSection(page, 'organizations');
	await expect(organizations.locator('.item-card')).toHaveCount(2);
	await assertSharedFields(transferredCard(organizations), true);
	await expect(
		organizations.locator('.card-summary').filter({ hasText: 'Himpunan Alumni' })
	).toHaveCount(1);
	if ((page.viewportSize()?.width ?? 0) < 1024) {
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
	}
	const paper = page.getByTestId('cv-preview');
	await expect(paper.getByRole('heading', { name: 'Pengalaman Kerja', exact: true })).toHaveCount(
		0
	);
	const organizationOutput = paper.locator('section').filter({
		has: page.getByRole('heading', { name: 'Pengalaman Organisasi', exact: true })
	});
	await expect(organizationOutput).toContainText(role);
	for (const bullet of bullets) await expect(organizationOutput).toContainText(bullet);
	organizations = await openSection(page, 'organizations');
	await move(transferredCard(organizations), 'Pengalaman kerja');
	await expect(organizations.locator('.item-card')).toHaveCount(1);
	await saved(page);
	await page.reload();
	experience = await openSection(page, 'experience');
	await expect(experience.locator('.item-card')).toHaveCount(1);
	const restored = transferredCard(experience);
	await assertSharedFields(restored, false);
	await expect(restored.getByLabel('Jenis pengalaman', { exact: true })).toHaveValue('parttime');
	await expect(restored.getByLabel('Lokasi', { exact: true })).toHaveValue('Jakarta');
	expect(errors).toEqual([]);
});

test.describe('when the destination section is full', () => {
	const cv = fixture();
	cv.organizations = Array.from({ length: LIMITS.itemsPerSection }, (_, index) => ({
		...cv.organizations[0]!,
		id: `organization-${index}`,
		name: `Organisasi ${index + 1}`
	}));
	test.use({ cvDocument: cv });

	test('transfer is disabled without removing the source entry', async ({ page }) => {
		await page.goto(`/cv/${cvId}/edit`);
		const experience = await openSection(page, 'experience');
		const menu = await actions(transferredCard(experience));
		await expect(
			menu.getByRole('button', { name: 'Pindahkan ke Organisasi', exact: true })
		).toBeDisabled();
		await expect(menu).toContainText(
			`Organisasi sudah berisi ${LIMITS.itemsPerSection} entri. Hapus atau pindahkan satu entri terlebih dahulu.`
		);
		await expect(experience.locator('.item-card')).toHaveCount(1);
		await page.reload();
		await expect((await openSection(page, 'experience')).locator('.item-card')).toHaveCount(1);
		await expect((await openSection(page, 'organizations')).locator('.item-card')).toHaveCount(
			LIMITS.itemsPerSection
		);
	});
});

test.describe('while completing the wizard', () => {
	const cv = fixture();
	cv.status = { wizardCompleted: false, wizardStep: 4 };
	test.use({ cvDocument: cv });

	test('an experience entry can be moved into the next organization step', async ({ page }) => {
		await page.goto(`/buat/${cvId}`);
		await expect(page.locator('.step-heading h1')).toHaveText('Pengalaman kerja / magang');
		const source = page.locator('.collection-steps');
		await move(transferredCard(source), 'Organisasi');
		await expect(source.locator('.item-card')).toHaveCount(0);
		await page.getByRole('button', { name: 'Lanjut', exact: true }).click();
		await expect(page.locator('.step-heading h1')).toHaveText('Organisasi & kepanitiaan');
		await assertSharedFields(transferredCard(page.locator('.collection-steps')), true);
		await saved(page);
		await page.reload();
		await expect(page.locator('.step-heading h1')).toHaveText('Organisasi & kepanitiaan');
		await assertSharedFields(transferredCard(page.locator('.collection-steps')), true);
	});
});
