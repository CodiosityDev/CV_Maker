import { describe, expect, it } from 'vitest';
import { canTransferEntry, transferEntry } from '../../src/lib/core/collections/transfer';
import { sampleCvAts } from '../../src/lib/core/fixtures';
import { createLetter } from '../../src/lib/core/letter';
import { loadCvDocument, LIMITS, type CVDocument } from '../../src/lib/core/schema';
import { createCvStore } from '../../src/lib/core/store/cv-store.svelte';

const fresh = () => structuredClone(sampleCvAts);

function reload(cv: CVDocument): CVDocument {
	const result = loadCvDocument(JSON.parse(JSON.stringify(cv)));
	if (!result.ok) throw new Error('Expected a valid CV');
	return result.cv;
}

describe('entry transfer', () => {
	it('moves work experience into organizations and restores all its fields after a reload', () => {
		let cv = fresh();
		const entry = structuredClone(cv.experience[0]!);
		const originalOrganizations = structuredClone(cv.organizations);
		expect(canTransferEntry(cv, 'experience', entry.id)).toBe(true);
		expect(transferEntry(cv, 'experience', entry.id)).toBe(true);
		expect(cv.experience.some((item) => item.id === entry.id)).toBe(false);
		expect(cv.organizations.slice(0, -1)).toEqual(originalOrganizations);
		expect(cv.organizations.at(-1)).toEqual({
			id: entry.id,
			name: entry.company,
			role: entry.role,
			dates: entry.dates,
			bullets: entry.bullets,
			experienceDetails: { type: entry.type, location: entry.location }
		});
		cv = reload(cv);
		expect(transferEntry(cv, 'organizations', entry.id)).toBe(true);
		expect(cv.experience.at(-1)).toEqual(entry);
		expect(cv.organizations).toEqual(originalOrganizations);
	});

	it('moves an original organization into experience and keeps shared fields on a round-trip', () => {
		let cv = fresh();
		const entry = structuredClone(cv.organizations[0]!);
		expect(transferEntry(cv, 'organizations', entry.id)).toBe(true);
		expect(cv.organizations.some((item) => item.id === entry.id)).toBe(false);
		expect(cv.experience.at(-1)).toMatchObject({
			id: entry.id,
			company: entry.name,
			role: entry.role,
			type: 'volunteer',
			dates: entry.dates,
			bullets: entry.bullets
		});
		cv = reload(cv);
		expect(transferEntry(cv, 'experience', entry.id)).toBe(true);
		expect(cv.organizations.at(-1)).toMatchObject(entry);
	});

	for (const source of ['experience', 'organizations'] as const) {
		it(`leaves both sections untouched when the destination of ${source} is full`, () => {
			const cv = fresh();
			const destination = source === 'experience' ? 'organizations' : 'experience';
			const first = cv[destination][0]!;
			Object.assign(cv, {
				[destination]: Array.from({ length: LIMITS.itemsPerSection }, (_, index) => ({
					...structuredClone(first),
					id: `destination-${index}`
				}))
			});
			const before = structuredClone(cv);
			const id = cv[source][0]!.id;
			expect(canTransferEntry(cv, source, id)).toBe(false);
			expect(transferEntry(cv, source, id)).toBe(false);
			expect(cv).toEqual(before);
		});
	}

	it('does nothing for a missing or already moved entry', () => {
		const cv = fresh();
		const before = structuredClone(cv);
		expect(transferEntry(cv, 'experience', 'missing')).toBe(false);
		expect(cv).toEqual(before);
		const id = cv.experience[0]!.id;
		expect(transferEntry(cv, 'experience', id)).toBe(true);
		const moved = structuredClone(cv);
		expect(transferEntry(cv, 'experience', id)).toBe(false);
		expect(cv).toEqual(moved);
	});

	it('keeps cover-letter selections linked when an entry moves and avoids destination ID collisions', () => {
		const cv = fresh();
		const id = cv.experience[0]!.id;
		cv.organizations[0]!.id = id;
		const letter = createLetter(cv);
		letter.highlights = [
			{ section: 'experience', id },
			{ section: 'organizations', id }
		];
		cv.letters = [letter];
		expect(transferEntry(cv, 'experience', id)).toBe(true);
		const movedId = cv.organizations.at(-1)!.id;
		expect(movedId).not.toBe(id);
		expect(new Set(cv.organizations.map((entry) => entry.id)).size).toBe(cv.organizations.length);
		expect(letter.highlights).toEqual([
			{ section: 'organizations', id: movedId },
			{ section: 'organizations', id }
		]);
		expect(transferEntry(cv, 'organizations', movedId)).toBe(true);
		expect(letter.highlights[0]).toEqual({ section: 'experience', id: movedId });
	});

	it('supports one undo/redo step and saves the complete transfer atomically', async () => {
		const cv = fresh();
		const id = cv.experience[0]!.id;
		cv.letters = [createLetter(cv)];
		cv.letters[0]!.highlights = [{ section: 'experience', id }];
		let saved: CVDocument | undefined;
		const store = createCvStore(cv, {
			listenToPage: false,
			repo: {
				save: async (doc) => {
					saved = structuredClone(doc);
				},
				get: async () => saved ?? null
			}
		});
		try {
			store.update((draft) => {
				transferEntry(draft, 'experience', id);
			});
			store.undo();
			expect(store.cv.experience).toEqual(cv.experience);
			expect(store.cv.organizations).toEqual(cv.organizations);
			expect(store.cv.letters).toEqual(cv.letters);
			expect(store.canUndo).toBe(false);
			store.redo();
			await store.flush();
			expect(saved?.experience.some((entry) => entry.id === id)).toBe(false);
			expect(saved?.organizations.at(-1)?.id).toBe(id);
			expect(saved?.letters?.[0]?.highlights).toEqual([{ section: 'organizations', id }]);
		} finally {
			store.destroy();
		}
	});

	it('normalizes retained work fields in backups without keeping unknown metadata', () => {
		const cv = fresh();
		Object.assign(cv.organizations[0]!, {
			experienceDetails: { type: 'contract', location: 'x'.repeat(500), unknown: 'discard' }
		});
		expect(reload(cv).organizations[0]?.experienceDetails).toEqual({
			type: 'contract',
			location: 'x'.repeat(LIMITS.short)
		});
	});
});
