/** Home page "your CVs" strip — English (lazy-loaded). */
import type { HomeMessages } from '../translate';

export const homeEn: HomeMessages = {
	homeRecent: {
		title: 'Continue your CV',
		viewAll: 'See all CVs',
		newCv: 'Create a new CV',
		untitled: 'Untitled CV',
		edited: 'Edited {time}',
		editedNow: 'Edited just now',
		unfinished: 'Not finished',
		kindAts: 'ATS',
		kindCreative: 'Creative',
		thumbnailLoading: 'Loading preview…',
		thumbnailError: 'Preview unavailable',
		hide: 'Hide from home page',
		hidden: 'Your CVs no longer appear on the home page on this device.',
		show: 'Show again',
		delete: 'Delete {title}',
		confirm: 'Delete this CV? Any link you shared for it is deleted too. This cannot be undone.',
		confirmDelete: 'Delete',
		cancel: 'Cancel',
		deleted: 'CV deleted.',
		deleteFailed: 'The CV could not be deleted. Try again.'
	},
	/** Title of the banner frame (ui/ad-banner.ts; FAQ/About load this namespace through it). */
	adFrame: {
		title: 'Advertisement'
	},
	/** "Unggah CV untuk diedit" (ui/PdfUpload.svelte, ui/cv-upload.ts: home, Buat CV, CV Saya, menu). */
	pdfUpload: {
		button: 'Upload a CV to edit',
		hint: 'PDF, Word (DOCX), or TXT from anywhere. The file is read on your device and sent nowhere.',
		busy: 'Reading the CV…',
		done: 'The CV from your PDF was added. You can edit it now.',
		converted: 'Your CV is now in CV Maker. Check every section before you use it.',
		unsupported: 'This format cannot be read yet. Use PDF, DOCX, or TXT.',
		noText:
			'There is no readable text. If this is a scan or a photo, upload the original PDF or the Word file.',
		protected: 'This file is password protected. Unlock it first, then upload it again.',
		tooLarge: 'The file is too large. PDFs from CV Maker can be up to 20 MB, other files 5 MB.',
		failed: 'The file could not be read. Please try again.',
		cta: 'Have your CV as a PDF or Word file? Upload it to edit'
	}
};
