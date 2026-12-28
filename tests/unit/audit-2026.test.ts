/** Regression tests for the December 2026 audit: each one reproduces a finding. */
import 'fake-indexeddb/auto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDriveClient, type DriveClient } from '../../server/src/account/drive';
import type { GoogleClient } from '../../server/src/account/google';
import { createAccountRoutes } from '../../server/src/account/routes';
import { memoryAccountStore } from '../../server/src/account/store';
import { createApp } from '../../server/src/app';
import { HttpError, ipGroup, send } from '../../server/src/http';
import { memoryQuotaStore } from '../../server/src/quota';
import { buildMessages } from '../../server/src/tasks';
import { aiProfileFromCv } from '../../src/lib/core/ai/index';
import { redactContacts, redactField } from '../../src/lib/core/ai/redact';
import { analyzeCv } from '../../src/lib/core/ats/checks';
import { parseCvText } from '../../src/lib/core/convert/parse';
import { sampleCvAts, sampleCvCreative } from '../../src/lib/core/fixtures/index';
import { extractDocx } from '../../src/lib/core/scan/docx';
import { hasPhone, headingSection } from '../../src/lib/core/scan/analyze';
import { loadCvDocument } from '../../src/lib/core/schema/migrations';
import {
	buildShareSnapshot,
	DEFAULT_SHARE_SETTINGS,
	readerCopy
} from '../../src/lib/core/share/index';

const ORIGIN = 'https://cvmaker.codiosity.com';
const SECRET = '0123456789abcdef0123456789abcdef-test';
const PASSWORD = 'rahasia-panjang-1';
let server: Server | undefined;

afterEach(async () => {
	vi.unstubAllGlobals();
	await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
	server = undefined;
});

async function listen(handler: Parameters<typeof createServer>[1]): Promise<string> {
	server = createServer(handler);
	await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
	return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function accountServer() {
	const accounts = memoryAccountStore();
	const mails: { to: string; text: string }[] = [];
	const files = new Map<string, string>();
	const revoked: string[] = [];
	const logs: Record<string, unknown>[] = [];
	const state = { refresh: 'drive-penyerang', mailFails: false, onUpload: async () => {} };
	const drive: DriveClient = {
		connectUrl: (s) => `https://accounts.google.com/?scope=drive&state=${s}`,
		connect: async () => state.refresh,
		accessToken: async (token) => ({ ok: true, value: token }),
		upload: async (token, _id, json) => {
			await state.onUpload();
			files.set(token, json);
			return { ok: true, value: `file-${token}` };
		},
		download: async (token) => {
			const json = files.get(token);
			return json ? { ok: true, value: json } : { ok: false, reason: 'missing' };
		},
		findBackups: async (token) => ({ ok: true, value: files.has(token) ? [`file-${token}`] : [] }),
		email: async (token) => `${token}@gmail.com`,
		revoke: async (token) => void revoked.push(token)
	};
	const google: GoogleClient = {
		authUrl: (s) => `https://accounts.google.com/?state=${s}`,
		exchange: async () => ({ sub: 'google-korban', email: 'korban@example.com', name: 'Korban' })
	};
	const routes = createAccountRoutes({
		config: { appOrigin: ORIGIN, appSecret: SECRET },
		accounts,
		quota: memoryQuotaStore(),
		mailer: {
			send: async (mail) => {
				if (state.mailFails)
					throw Object.assign(new Error(`rejected ${mail.to}`), { code: 'EENVELOPE' });
				mails.push(mail);
			}
		},
		google,
		drive,
		log: (entry) => void logs.push(entry)
	});
	const base = await listen(async (req, res) => {
		try {
			const ip = String(req.headers['x-test-ip'] ?? '203.0.113.7');
			const path = (req.url ?? '/').split('?')[0] ?? '/';
			if (!(await routes.handle(req, res, path, ip))) send(res, 404, {});
		} catch (error) {
			if (error instanceof HttpError) send(res, error.status, { error: error.code });
			else send(res, 500, { error: String(error) });
		}
	});
	function browser(ip = '203.0.113.7') {
		const jar = new Map<string, string>();
		return async (method: string, path: string, body?: unknown, cross = false) => {
			const response = await fetch(base + path, {
				method,
				redirect: 'manual',
				headers: {
					'X-Test-Ip': ip,
					...(cross ? {} : { Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin' }),
					Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
					...(body === undefined ? {} : { 'Content-Type': 'application/json' })
				},
				...(body === undefined ? {} : { body: JSON.stringify(body) })
			});
			for (const line of response.headers.getSetCookie()) {
				const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
				if (/Max-Age=0/.test(line)) jar.delete(name);
				else jar.set(name, value);
			}
			const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
			return { status: response.status, json, location: response.headers.get('location') ?? '' };
		};
	}
	type Browser = ReturnType<typeof browser>;
	const register = (b: Browser, email: string) =>
		b('POST', '/api/auth/register', { email, password: PASSWORD, name: 'X', locale: 'id' });
	const token = () => /#token=([\w-]+)/.exec(mails.at(-1)?.text ?? '')?.[1] ?? '';
	const verified = async (b: Browser, email: string) => {
		await register(b, email);
		expect((await b('POST', '/api/auth/verify', { token: token() })).status).toBe(200);
	};
	const finish = (b: Browser, location: string) =>
		b(
			'GET',
			`/api/auth/google/callback?code=c&state=${new URL(location).searchParams.get('state')}`,
			undefined,
			true
		);
	const connect = async (b: Browser) =>
		finish(b, (await b('GET', '/api/drive/connect?next=%2Fakun')).location);
	return {
		accounts,
		mails,
		files,
		revoked,
		logs,
		state,
		browser,
		register,
		verified,
		token,
		connect,
		finish
	};
}

const backupFile = (cvs: unknown[] = [sampleCvAts]) => ({
	format: 'cvmaker-backup',
	version: 1,
	exportedAt: '2026-12-01T00:00:00.000Z',
	cvs,
	assets: []
});
const shareBody = {
	access: 'link',
	discoverable: false,
	settings: DEFAULT_SHARE_SETTINGS,
	photo: null
};

describe('CV-1: backups never reach the Drive of someone else', () => {
	it('an unconfirmed account cannot connect or use Drive', async () => {
		const h = await accountServer();
		const attacker = h.browser();
		await h.register(attacker, 'korban@example.com');
		expect((await attacker('GET', '/api/drive/connect')).location).toBe('/akun?drive=failed');
		expect((await attacker('POST', '/api/drive/backup', backupFile())).status).toBe(403);
		expect((await attacker('GET', '/api/drive')).json).toMatchObject({
			connected: false,
			needsVerification: true
		});
	});

	it('Google login by the real owner drops a Drive linked before (older accounts)', async () => {
		const h = await accountServer();
		const attacker = h.browser();
		await h.verified(attacker, 'korban@example.com');
		await h.connect(attacker);
		const user = (await h.accounts.userByEmail('korban@example.com'))!;
		// As it was before the fix: a Drive connected to an account whose email was never confirmed.
		await h.accounts.updateUser(user.id, { emailVerified: false });

		const victim = h.browser();
		const login = await h.finish(victim, (await victim('GET', '/api/auth/google')).location);
		expect(await h.accounts.driveLink(user.id)).toBeNull();
		expect(h.revoked).toEqual(['drive-penyerang']);
		// Not "already connected": Google asks the owner for THEIR Drive.
		expect(login.location).toContain('scope=drive');
		h.state.refresh = 'drive-korban';
		await h.finish(victim, login.location);
		expect((await victim('POST', '/api/drive/backup', backupFile())).status).toBe(200);
		expect([...h.files.keys()]).toEqual(['drive-korban']);
		expect((await victim('GET', '/api/drive?email=1')).json.email).toBe('drive-korban@gmail.com');
	});

	it('a password reset drops the Drive, also while a backup is running', async () => {
		const h = await accountServer();
		const intruder = h.browser();
		await h.verified(intruder, 'korban@example.com');
		await h.connect(intruder);
		const user = (await h.accounts.userByEmail('korban@example.com'))!;
		const owner = h.browser();
		h.state.onUpload = async () => {
			await owner('POST', '/api/auth/reset', { email: 'korban@example.com', locale: 'id' });
			await vi.waitFor(() => expect(h.mails).toHaveLength(2));
			const reset = { token: h.token(), password: 'kata-sandi-baru-9' };
			expect((await owner('POST', '/api/auth/reset/confirm', reset)).status).toBe(200);
		};
		expect((await intruder('POST', '/api/drive/backup', backupFile())).status).toBe(409);
		expect(await h.accounts.driveLink(user.id)).toBeNull();
	});
});

describe('shared links and logins', () => {
	const save = (id: string) =>
		['PUT', `/api/shares/${id}`, { ...shareBody, snapshot: sampleCvAts }] as const;

	it('requests at the same time cannot pass the limit of 3 links', async () => {
		const h = await accountServer();
		const b = h.browser();
		await h.verified(b, 'nadia@example.com');
		const results = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => b(...save(`cv-${i}`))));
		expect(results.filter((r) => r.status === 200)).toHaveLength(3);
	});

	it('a blocked link stays blocked after deleting and sharing again; its content is gone', async () => {
		const h = await accountServer();
		const b = h.browser();
		await h.verified(b, 'nadia@example.com');
		await b(...save('cv-1'));
		const user = (await h.accounts.userByEmail('nadia@example.com'))!;
		const share = (await h.accounts.share(user.id, 'cv-1'))!;
		await h.accounts.setShareBlocked(share.id, true);
		await b('DELETE', '/api/shares/cv-1');
		expect((await b('GET', '/api/shares')).json).toEqual({ shares: [] });
		expect((await h.accounts.share(user.id, 'cv-1'))?.snapshot).toBe('{}');
		const again = await b(...save('cv-1'));
		expect((await b('GET', `/api/s/${String(again.json.slug)}`)).status).toBe(404);
	});

	it('links saved before the fix are cleaned when a visitor opens them', async () => {
		const h = await accountServer();
		const b = h.browser();
		await h.verified(b, 'nadia@example.com');
		const saved = await b(...save('cv-1'));
		const user = (await h.accounts.userByEmail('nadia@example.com'))!;
		const share = (await h.accounts.share(user.id, 'cv-1'))!;
		const old = structuredClone(sampleCvAts);
		old.layout.hidden = ['experience'];
		old.experience[0]!.company = 'RAHASIA';
		await h.accounts.saveShare({ ...share, snapshot: JSON.stringify(old) });
		const seen = await b('GET', `/api/s/${String(saved.json.slug)}`);
		expect(seen.status).toBe(200);
		expect(JSON.stringify(seen.json)).not.toContain('RAHASIA');
	});

	it('a stranger cannot lock the owner out of their login', async () => {
		const h = await accountServer();
		await h.verified(h.browser(), 'nadia@example.com');
		const login = (ip: string, password: string) =>
			h.browser(ip)('POST', '/api/auth/login', { email: 'nadia@example.com', password });
		for (let i = 0; i < 12; i++) await login('198.51.100.1', 'salah-salah-salah');
		expect((await login('198.51.100.1', PASSWORD)).status).toBe(429);
		expect((await login('203.0.113.99', PASSWORD)).status).toBe(200);
	});

	it('a failed email never writes the address to the log', async () => {
		const h = await accountServer();
		h.state.mailFails = true;
		await h.register(h.browser(), 'nadia@example.com');
		expect(JSON.stringify(h.logs)).not.toContain('nadia');
		expect(h.logs).toContainEqual({
			event: 'account.mail_failed',
			kind: 'verify',
			code: 'EENVELOPE'
		});
	});
});

describe('CV-2: unusable answers still count for the cost limits', () => {
	it('60 calls that the model answers badly stop at the limits', async () => {
		let calls = 0;
		const base = await listen(
			createApp({
				config: {
					appOrigin: ORIGIN,
					appSecret: SECRET,
					limits: {
						device: 3,
						ip: 1000,
						global: 1000,
						devicesPerIp: 50,
						visitorsPerIp: 5,
						lite: { device: 5, ip: 100, global: 100 }
					},
					ads: {
						enabled: false,
						origin: 'https://iklan.codiosity.com',
						minSeconds: 15,
						perDevice: 10,
						perIp: 40
					}
				},
				store,
				provider: {
					complete: async () => {
						calls += 1;
						return { text: 'bukan JSON', model: 'm' };
					}
				}
			})
		);
		const post = (path: string, body: unknown, token = '', ip = '203.0.113.1') =>
			fetch(base + path, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Origin: ORIGIN,
					'X-Device-Token': token,
					'X-Real-IP': ip
				},
				body: JSON.stringify(body)
			});
		const { token } = (await (await post('/api/ai/device', {})).json()) as { token: string };
		const statuses: number[] = [];
		for (let i = 0; i < 60; i++) {
			const body = { task: 'headline', profile: aiProfileFromCv(sampleCvAts) };
			statuses.push((await post('/api/ai/run', body, token, `203.0.113.${i + 1}`)).status);
		}
		expect(calls).toBe(6); // 3 uses + 3 given back
		expect(statuses.at(-1)).toBe(429);
		const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
		expect(await store.used('global', 'all', day)).toBe(6);
	});
	const store = memoryQuotaStore();
});

describe('CV-3: one IPv6 customer is one address', () => {
	it('groups by /64 and keeps IPv4 apart', () => {
		expect(ipGroup('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
		expect(ipGroup('2001:0DB8:0001:0002:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64');
		expect(ipGroup('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64');
		expect(ipGroup('2001:db8::1')).toBe('2001:db8:0:0::/64');
		expect(ipGroup('::ffff:203.0.113.7')).toBe('203.0.113.7');
		expect(ipGroup('203.0.113.7')).toBe('203.0.113.7');
		expect(ipGroup('::1')).toBe('0:0:0:0::/64');
	});
});

describe('CV-4 and CV-5: hidden content stays on the device', () => {
	const cv = structuredClone(sampleCvCreative);
	cv.title = 'CV rahasia untuk PT Pesaing';
	cv.layout.hidden = ['experience', 'skills', 'summary'];
	cv.experience[0]!.bullets = ['RAHASIA pengalaman'];
	cv.skills.hard = ['RAHASIA skill'];
	cv.summary = 'RAHASIA ringkasan';

	it.each([
		['PDF', () => readerCopy(cv)],
		['link', () => buildShareSnapshot(cv, DEFAULT_SHARE_SETTINGS)]
	])('%s: no hidden sections, letters or private title, and still a valid CV', (_name, make) => {
		const copy = make();
		const json = JSON.stringify(copy);
		expect(json).not.toMatch(/RAHASIA|rahasia/);
		expect(copy.letters).toBeUndefined();
		expect(copy.education).toEqual(cv.education);
		expect(loadCvDocument(copy).ok).toBe(true);
		expect(cv.experience[0]!.bullets).toEqual(['RAHASIA pengalaman']); // the original is untouched
	});
});

describe('CV-9: a Drive file of any size does not fill the memory', () => {
	it('stops reading at the limit', async () => {
		let sent = 0;
		const endless = () =>
			new Response(
				new ReadableStream({
					pull(controller) {
						sent += 65_536;
						controller.enqueue(new Uint8Array(65_536));
					}
				})
			);
		const drive = createDriveClient({
			clientId: 'c',
			clientSecret: 's',
			redirectUri: 'r',
			fetch: async () => endless()
		});
		expect(await drive.download('t', 'f', 1_000_000)).toEqual({ ok: false, reason: 'tooLarge' });
		expect(sent).toBeLessThan(1_500_000);
	});
});

describe('CV-10: contact details typed into the CV do not reach the AI', () => {
	it('browser and server both remove them, amounts and tool names stay', () => {
		const cv = structuredClone(sampleCvAts);
		cv.personal.fullName = 'Nadia Putri';
		cv.experience[0]!.bullets = [
			'Nadia Putri mengelola toko, hubungi nadia@contoh.com atau 0812-3456-7890',
			'Mengelola anggaran Rp 1.500.000.000 dan Rp500.000.000'
		];
		cv.experience[0]!.company = 'Toko Nadia 081234567890';
		cv.skills.tools = ['draw.io', 'https://github.com/nadia'];
		cv.summary = 'Portofolio di https://nadia.dev/karya';
		const profile = aiProfileFromCv(cv);
		const secret = /contoh\.com|0812|nadia\.dev|github|Nadia Putri/;
		expect(JSON.stringify(profile)).not.toMatch(secret);
		expect(profile.skills.tools).toEqual(['draw.io']);
		expect(profile.experience[0]!.bullets[1]).toContain('Rp 1.500.000.000 dan Rp500.000.000');
		// A modified client that skips the redaction.
		profile.experience[0]!.bullets = ['WA 0812-3456-7890', 'nadia@contoh.com'];
		expect(JSON.stringify(buildMessages({ task: 'summary', profile }))).not.toMatch(secret);
	});
	it('phone numbers in any common form go, amounts stay', () => {
		for (const phone of ['0812 3456 7890', '+62 812-3456-7890', '(021) 5551 2345', '021.5551.2345'])
			expect(redactField(`Budi ${phone}`), phone).toBe('Budi');
		expect(redactContacts('Omzet 250.000.000 per tahun')).toBe('Omzet 250.000.000 per tahun');
	});
});

describe('CV-11: ATS score', () => {
	it('scores what the reader sees', () => {
		const cv = structuredClone(sampleCvAts);
		cv.layout.hidden = ['skills', 'experience', 'organizations', 'projects'];
		const ids = analyzeCv(cv).checks.map((check) => check.id);
		expect(ids).toContain('noSkills');
		expect(ids).toContain('noExperience');
	});
	it('knows common phone formats and is not fooled by dates', () => {
		for (const phone of [
			'(021) 555-1234',
			'0812/3456/7890',
			'+62 (812) 3456-7890',
			'0812–3456–7890',
			'021-5551234'
		])
			expect(hasPhone(`Kontak: ${phone}`), phone).toBe(true);
		for (const text of [
			'01/2020 - 03/2021',
			'01.02.2020 – 03.04.2021',
			'IPK 3.85 dari 4.00',
			'NIK 3174012345678901'
		])
			expect(hasPhone(text), text).toBe(false);
	});
	it('knows headings with a describing word, not job titles', () => {
		expect(headingSection('Pendidikan Formal')).toBe('education');
		expect(headingSection('Pendidikan Non-Formal')).toBe('education');
		expect(headingSection('Keahlian Teknis')).toBe('skills');
		expect(headingSection('Pengalaman Kerja Relevan')).toBe('experience');
		for (const line of [
			'Project Manager',
			'Training Coordinator',
			'Organization Development Intern',
			'Teknis'
		])
			expect(headingSection(line), line).toBeUndefined();
	});
});

describe('files', () => {
	it('conversion hands back everything that does not fit', () => {
		const points = Array.from({ length: 20 }, (_, i) => `• Poin nomor ${i + 1}`);
		const text = [
			'Nadia Putri',
			'PENGALAMAN KERJA',
			'Admin - PT Maju',
			'Jan 2020 - Des 2021',
			...points,
			'KEAHLIAN',
			'R, C, SQL'
		].join('\n');
		const { draft, unplaced, notes } = parseCvText(text);
		const kept = draft.experience.flatMap((e) => e.bullets);
		expect(new Set([...kept, ...unplaced].filter((l) => l.startsWith('Poin'))).size).toBe(20);
		expect(notes.map((note) => note.id)).toContain('notParsed');
		expect(draft.skills.hard).toEqual(['R', 'C', 'SQL']);
	});
	it('a hostile DOCX is refused or read quickly', () => {
		const docx = (xml: string) => zipSync({ 'word/document.xml': strToU8(xml) });
		expect(() => extractDocx(docx('x'.repeat(5 * 1024 * 1024)))).toThrow();
		const started = performance.now();
		try {
			extractDocx(docx('<w:a'.repeat(400_000)));
		} catch {
			// Empty text is fine: only the time matters.
		}
		expect(performance.now() - started).toBeLessThan(2000);
	});
	it('a PDF whose hidden data unpacks to gigabytes is refused early', async () => {
		// Same format and key as the app: the key ships with it, so anyone can build such a file.
		const { encodeCvPayload, readCvPayload } = await import('../../src/lib/core/pdf/payload');
		const small = await encodeCvPayload('{"ok":true}');
		expect(await readCvPayload(strToU8(small, true))).toBe('{"ok":true}');
		const bomb = await encodeCvPayload(' '.repeat(40 * 1024 * 1024));
		expect(await readCvPayload(strToU8(bomb, true))).toBeNull();
	});
});
