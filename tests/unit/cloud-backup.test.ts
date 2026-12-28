/** Google Drive backups with two devices and two accounts (December 2026 audit: CV-7, Low 2). */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleCvAts, sampleCvCreative } from '../../src/lib/core/fixtures/index';
import type { CVDocument } from '../../src/lib/core/schema/types';

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => void storage.set(key, value),
	removeItem: (key: string) => void storage.delete(key),
	key: (i: number) => [...storage.keys()][i] ?? null,
	get length() {
		return storage.size;
	}
});

let drive: { cvs: CVDocument[] } | null = null;
let account = 'akun-a';
let saveStatus = 200;
let fileUrl: string | null = null;
vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
	const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
	if (init.method === 'POST') {
		if (saveStatus !== 200) return new Response('<html>413</html>', { status: saveStatus });
		drive = JSON.parse(String(init.body));
		return json({ lastBackupAt: '2026-12-28T00:00:00.000Z' });
	}
	if (url.endsWith('/drive/backup')) return drive ? json(drive) : json({ error: 'notFound' }, 404);
	return json({ available: true, connected: true, account, needsVerification: false, fileUrl });
});

const { cvRepo, storage: control } = await import('../../src/lib/core/storage/index');
const cloud = await import('../../src/lib/core/backup/cloud');
const { onExternalChange } = await import('../../src/lib/core/storage/sync');

const at = (cv: CVDocument, updatedAt: string, name = cv.personal.fullName) => {
	const copy = structuredClone(cv);
	copy.updatedAt = updatedAt;
	copy.personal.fullName = name;
	return copy;
};
const file = (...cvs: CVDocument[]) =>
	({ format: 'cvmaker-backup', version: 1, exportedAt: '', cvs, assets: [] }) as {
		cvs: CVDocument[];
	};
const onDrive = () => (drive?.cvs ?? []).map((cv) => cv.id).sort();

beforeEach(async () => {
	await control.wipeAll();
	storage.clear();
	storage.set('cvmaker.account', '1');
	drive = null;
	account = 'akun-a';
	saveStatus = 200;
	fileUrl = null;
});

describe('two devices, one Drive', () => {
	it('a backup keeps what the other device saved, and takes its newer version', async () => {
		await cvRepo.save(at(sampleCvAts, '2026-01-01T00:00:00.000Z', 'Lama'));
		expect((await cloud.backupToDrive()).ok).toBe(true);
		// The other device adds a CV and edits the first one.
		drive = file(at(sampleCvAts, '2026-02-01T00:00:00.000Z', 'Baru'), sampleCvCreative);
		const seen: string[] = [];
		const stop = onExternalChange((event) => void seen.push(event.type));
		expect((await cloud.backupToDrive()).ok).toBe(true);
		stop();
		expect(onDrive()).toEqual([sampleCvAts.id, sampleCvCreative.id].sort());
		expect((await cvRepo.get(sampleCvAts.id))?.personal.fullName).toBe('Baru');
		expect(seen).toEqual(['cv-saved']); // an editor open in this tab hears about it
	});

	it('a CV deleted here does not come back from Drive', async () => {
		await cvRepo.save(structuredClone(sampleCvAts));
		await cvRepo.save(structuredClone(sampleCvCreative));
		await cloud.backupToDrive();
		await cvRepo.remove(sampleCvCreative.id);
		await cloud.backupToDrive();
		expect(onDrive()).toEqual([sampleCvAts.id]);
		expect(await cvRepo.get(sampleCvCreative.id)).toBeNull();
	});
});

describe('two people, one browser', () => {
	it('CVs of the previous account are not backed up by themselves', async () => {
		await cvRepo.save(structuredClone(sampleCvAts));
		expect(await cloud.autoBackup.check()).toBe(true);
		drive = null;
		storage.delete('cvmaker.lastBackup');
		account = 'akun-b';
		expect(await cloud.autoBackup.check()).toBe(false);
		expect(drive).toBeNull();
		expect(await cloud.otherAccountsCvs('akun-b')).toBe(true);
		// Pressing the button says: these are mine.
		await cloud.backupToDrive({ accountId: 'akun-b' });
		expect(onDrive()).toEqual([sampleCvAts.id]);
		expect(await cloud.otherAccountsCvs('akun-b')).toBe(false);
	});
});

it('a failed automatic backup is remembered until one works', async () => {
	await cvRepo.save(structuredClone(sampleCvAts));
	saveStatus = 413;
	expect(await cloud.autoBackup.check()).toBe(false);
	expect(cloud.lastBackupError()).toBe('tooLarge');
	saveStatus = 200;
	await cloud.backupToDrive();
	expect(cloud.lastBackupError()).toBeNull();
});

describe('Drive connected again', () => {
	it('takes in the earlier backup and saves everything anew, also in a browser synced before', async () => {
		await cvRepo.save(structuredClone(sampleCvAts));
		await cloud.backupToDrive();
		expect(cloud.driveSynced()).toBe(true);
		drive = file(structuredClone(sampleCvCreative)); // only in the earlier backup file
		expect((await cloud.driveStartup()).restored).toBe(1);
		expect((await cvRepo.list()).map((cv) => cv.id).sort()).toEqual(
			[sampleCvAts.id, sampleCvCreative.id].sort()
		);
		await vi.waitFor(() => expect(onDrive()).toEqual([sampleCvAts.id, sampleCvCreative.id].sort()));
	});

	it('does not read Drive again once this connection has its own file', async () => {
		await cvRepo.save(structuredClone(sampleCvAts));
		await cloud.backupToDrive();
		fileUrl = 'https://drive.google.com/file/d/x/view';
		drive = file(structuredClone(sampleCvCreative));
		expect((await cloud.driveStartup()).restored).toBe(0);
	});
});
