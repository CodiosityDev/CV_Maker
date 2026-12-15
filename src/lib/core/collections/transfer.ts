import { newId } from '../schema/ids';
import { LIMITS } from '../schema/limits';
import type { CVDocument } from '../schema/types';

export type TransferSection = 'experience' | 'organizations';

export function canTransferEntry(cv: CVDocument, source: TransferSection, id: string): boolean {
	const destination = source === 'experience' ? 'organizations' : 'experience';
	return (
		cv[source].some((entry) => entry.id === id) && cv[destination].length < LIMITS.itemsPerSection
	);
}

/** Move one entry inside store.update so removal, insertion and references share one undo step. */
export function transferEntry(draft: CVDocument, source: TransferSection, id: string): boolean {
	if (!canTransferEntry(draft, source, id)) return false;
	const destination = source === 'experience' ? 'organizations' : 'experience';
	const movedId = draft[destination].some((entry) => entry.id === id) ? newId() : id;
	if (source === 'experience') {
		const index = draft.experience.findIndex((entry) => entry.id === id);
		const entry = draft.experience[index]!;
		draft.organizations.push({
			id: movedId,
			name: entry.company,
			role: entry.role,
			dates: { ...entry.dates },
			bullets: [...entry.bullets],
			experienceDetails: { type: entry.type, location: entry.location }
		});
		draft.experience.splice(index, 1);
	} else {
		const index = draft.organizations.findIndex((entry) => entry.id === id);
		const entry = draft.organizations[index]!;
		draft.experience.push({
			id: movedId,
			company: entry.name,
			role: entry.role,
			dates: { ...entry.dates },
			bullets: [...entry.bullets],
			type: entry.experienceDetails?.type ?? 'volunteer',
			location: entry.experienceDetails?.location
		});
		draft.organizations.splice(index, 1);
	}
	for (const letter of draft.letters ?? []) {
		for (const ref of letter.highlights) {
			if (ref.section === source && ref.id === id) {
				ref.section = destination;
				ref.id = movedId;
			}
		}
	}
	return true;
}
