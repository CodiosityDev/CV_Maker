/**
 * "Unggah CV untuk diedit": a CV file from anywhere becomes a CV in this browser.
 *
 *   const result = await importCvFile(file);
 *   if (result.ok) goto(`/cv/${result.id}/edit`);   // result.source: 'cvmaker' | 'converted'
 *
 * - A PDF downloaded from CV Maker carries its CV data (payload.ts): it comes back exactly as it
 *   was (template, photo, order), through the same checks as a backup file.
 * - Any other PDF, DOCX or TXT is read ON THE DEVICE (core/scan) and turned into a new ATS CV
 *   (core/convert, no AI); the user checks it in the editor. The file is never uploaded.
 */
import { convertLocally } from '../convert/index';
import { extractCvText } from '../scan/extract';
import { ScanError, type ScanErrorCode } from '../scan/types';
import { backupRepo, cvRepo } from '../storage/index';
import { PDF_IMPORT_LIMIT_BYTES, readCvPayload } from './payload';

export type CvFileImportFailure = 'too-large' | 'unsupported' | 'no-text' | 'protected' | 'failed';

export type CvFileImportResult =
	| { ok: true; id: string; source: 'cvmaker' | 'converted' }
	| { ok: false; reason: CvFileImportFailure };

const SCAN_FAILURE: Record<ScanErrorCode, CvFileImportFailure> = {
	unsupported: 'unsupported',
	tooLarge: 'too-large',
	encrypted: 'protected',
	damaged: 'failed',
	empty: 'no-text',
	failed: 'failed'
};

function isPdf(bytes: Uint8Array): boolean {
	// "%PDF" within the first KB (some writers put junk before it).
	return new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF');
}

export async function importCvFile(file: Blob & { name?: string }): Promise<CvFileImportResult> {
	if (file.size > PDF_IMPORT_LIMIT_BYTES) return { ok: false, reason: 'too-large' };
	let bytes: Uint8Array;
	try {
		bytes = new Uint8Array(await file.arrayBuffer());
	} catch {
		return { ok: false, reason: 'failed' };
	}

	if (isPdf(bytes)) {
		const json = await readCvPayload(bytes).catch(() => null);
		if (json) {
			try {
				// Same checks as a backup file (untrusted input); an existing CV is added as a copy.
				const result = await backupRepo.import(new Blob([json], { type: 'application/json' }));
				const id = result.ids[0];
				return id ? { ok: true, id, source: 'cvmaker' } : { ok: false, reason: 'failed' };
			} catch {
				return { ok: false, reason: 'failed' };
			}
		}
	}

	try {
		const extracted = await extractCvText(file);
		if (!extracted.text.trim()) return { ok: false, reason: 'no-text' };
		const { cv } = convertLocally(extracted);
		await cvRepo.save(cv);
		return { ok: true, id: cv.id, source: 'converted' };
	} catch (error) {
		return { ok: false, reason: error instanceof ScanError ? SCAN_FAILURE[error.code] : 'failed' };
	}
}
