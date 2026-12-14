/**
 * "Unggah CV untuk diedit" — shared by the upload button (PdfUpload.svelte) and the header menu.
 * Loaded on demand: the PDF reader, the converter and their texts never weigh on the first page.
 *
 *   const { uploadCvFile } = await import('#lib/ui/cv-upload.ts');
 *   <input type="file" accept={SCAN_ACCEPT}>      // core/scan/types.ts: PDF, DOCX, TXT
 *   await uploadCvFile(file);   // toasts, then opens the editor
 */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { ensureMessages, registerNamespace, t } from '#lib/i18n/index.svelte.ts';
import { homeId } from '#lib/i18n/messages/home.id.ts';
import type { CvFileImportFailure } from '#lib/core/pdf/import.ts';
import { toast } from '#lib/ui/toast.svelte.ts';

registerNamespace('home', homeId);

const FAILURE_MESSAGE = {
	'too-large': 'pdfUpload.tooLarge',
	unsupported: 'pdfUpload.unsupported',
	'no-text': 'pdfUpload.noText',
	protected: 'pdfUpload.protected',
	failed: 'pdfUpload.failed'
} as const satisfies Record<CvFileImportFailure, string>;

/** Imports the file and opens it in the editor. Returns false when it could not be used. */
export async function uploadCvFile(file: File, isActive: () => boolean = () => true) {
	try {
		const [{ importCvFile }] = await Promise.all([
			import('#lib/core/pdf/import.ts'),
			ensureMessages()
		]);
		const result = await importCvFile(file);
		if (!isActive()) return false;
		if (!result.ok) {
			toast.error(t(FAILURE_MESSAGE[result.reason]));
			return false;
		}
		toast.success(t(result.source === 'cvmaker' ? 'pdfUpload.done' : 'pdfUpload.converted'));
		await goto(resolve('/(app)/cv/[id]/edit', { id: result.id }));
		return true;
	} catch {
		if (isActive()) toast.error(t('pdfUpload.failed'));
		return false;
	}
}
