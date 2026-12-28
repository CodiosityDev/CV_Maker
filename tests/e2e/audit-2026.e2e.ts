/** December 2026 audit: signing out with "delete all data", and the Drive section on /akun. */
import { expect, test, type Page } from '@playwright/test';

const USER = {
	id: 'akun-a',
	email: 'nadia@example.com',
	name: 'Nadia',
	google: true,
	hasPassword: false
};

async function api(page: Page, options: { verified?: boolean; logoutFails?: boolean } = {}) {
	const state = { signedIn: true, logouts: 0 };
	const { verified = true } = options;
	await page.route('**/api/**', async (route) => {
		const path = new URL(route.request().url()).pathname;
		const json = (body: unknown, status = 200) =>
			route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
		if (path === '/api/auth/me')
			return json({
				user: state.signedIn ? { ...USER, verified } : null,
				providers: { google: true, password: true }
			});
		if (path === '/api/auth/logout') {
			state.logouts += 1;
			if (options.logoutFails) return route.abort();
			state.signedIn = false;
			return json({ ok: true });
		}
		if (path === '/api/shares') return json({ shares: [] });
		if (path === '/api/drive')
			return json({
				available: true,
				connected: verified,
				needsVerification: !verified,
				account: USER.id,
				email: verified ? 'drive@example.com' : null,
				lastBackupAt: null,
				fileUrl: null
			});
		if (path === '/api/drive/backup') return json({ error: 'notFound' }, 404);
		return json({ error: 'unavailable' }, 503);
	});
	await page.addInitScript(() => {
		if (sessionStorage.getItem('seeded')) return;
		sessionStorage.setItem('seeded', '1');
		localStorage.setItem('cvmaker.account', '1');
	});
	return state;
}

async function wipe(page: Page) {
	await page.goto('/cv');
	await page.getByRole('button', { name: 'Hapus semua data di perangkat ini' }).click();
	await page.getByRole('textbox', { name: 'Kata konfirmasi' }).fill('HAPUS');
	await page.getByRole('dialog').getByRole('button', { name: /hapus/i }).last().click();
}

test('deleting all data also signs out', async ({ page }) => {
	const state = await api(page);
	await wipe(page);
	await expect(page.getByText('Semua data CV di perangkat ini dihapus.')).toBeVisible();
	expect(state.logouts).toBe(1);
	expect(await page.evaluate(() => localStorage.getItem('cvmaker.account'))).toBeNull();
});

test('data is deleted even when signing out fails, and the user is told', async ({ page }) => {
	await api(page, { logoutFails: true });
	await wipe(page);
	await expect(page.getByText(/akunmu belum keluar/)).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('cvmaker.account'))).toBeNull();
});

test('the account page shows which Google Drive is connected', async ({ page }) => {
	await api(page);
	await page.goto('/akun');
	await expect(page.getByTestId('drive-section')).toContainText('drive@example.com');
});

test('an unconfirmed email cannot connect Drive', async ({ page }) => {
	await api(page, { verified: false });
	await page.goto('/akun');
	const drive = page.getByTestId('drive-section');
	await expect(drive).toContainText('Konfirmasi emailmu dulu');
	await expect(drive.getByRole('link', { name: 'Hubungkan Google Drive' })).toHaveCount(0);
});
