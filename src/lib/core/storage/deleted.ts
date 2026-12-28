/**
 * Which CVs were deleted on this device, and when (random ids only, no CV data). Merging the Google
 * Drive backup uses it: without this list, every deleted CV would come back with the next backup.
 */
import { DELETED_CVS_STORAGE_KEY } from '../account/hint';

const MAX_ENTRIES = 300;

/** CV id → ISO time of the deletion. */
export function deletedCvs(): Map<string, string> {
	try {
		const raw: unknown = JSON.parse(localStorage.getItem(DELETED_CVS_STORAGE_KEY) ?? '[]');
		if (!Array.isArray(raw)) return new Map();
		return new Map(
			raw.filter(
				(entry): entry is [string, string] =>
					Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string'
			)
		);
	} catch {
		return new Map();
	}
}

export function rememberDeleted(id: string, at: string = new Date().toISOString()): void {
	const entries = [...deletedCvs()].filter(([known]) => known !== id);
	entries.push([id, at]);
	try {
		localStorage.setItem(DELETED_CVS_STORAGE_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
	} catch {
		// localStorage unavailable: the CV may come back from the Drive backup.
	}
}
