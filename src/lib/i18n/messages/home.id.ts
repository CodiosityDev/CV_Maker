/**
 * Home page "your CVs" strip — Bahasa Indonesia. Registered lazily by `ui/home/RecentCvs.svelte`
 * (only returning visitors need it), so it never weighs on the landing page's initial JS.
 */
export const homeId = {
	homeRecent: {
		title: 'Lanjutkan CV-mu',
		viewAll: 'Lihat semua CV',
		newCv: 'Buat CV baru',
		untitled: 'CV tanpa judul',
		edited: 'Diedit {time}',
		editedNow: 'Diedit baru saja',
		unfinished: 'Belum selesai',
		kindAts: 'ATS',
		kindCreative: 'Creative',
		thumbnailLoading: 'Memuat pratinjau…',
		thumbnailError: 'Pratinjau belum bisa ditampilkan',
		hide: 'Sembunyikan dari beranda',
		hidden: 'CV-mu tidak lagi tampil di beranda perangkat ini.',
		show: 'Tampilkan lagi',
		delete: 'Hapus {title}',
		confirm: 'Hapus CV ini? Link yang pernah dibagikan juga ikut dihapus. Tidak bisa dibatalkan.',
		confirmDelete: 'Hapus',
		cancel: 'Batal',
		deleted: 'CV dihapus.',
		deleteFailed: 'CV belum bisa dihapus. Coba lagi.'
	},
	/** Title of the banner frame (ui/ad-banner.ts; FAQ/About load this namespace through it). */
	adFrame: {
		title: 'Iklan'
	},
	/** "Unggah CV untuk diedit" (ui/PdfUpload.svelte, ui/cv-upload.ts: home, Buat CV, CV Saya, menu). */
	pdfUpload: {
		button: 'Unggah CV untuk diedit',
		hint: 'PDF, Word (DOCX), atau TXT dari mana saja. File dibaca di perangkatmu, tidak dikirim ke mana pun.',
		busy: 'Membaca CV…',
		done: 'CV dari PDF ditambahkan. Silakan edit.',
		converted: 'CV-mu sudah dipindahkan ke CV Maker. Periksa setiap bagian sebelum dipakai.',
		unsupported: 'Format ini belum bisa dibaca. Pakai PDF, DOCX, atau TXT.',
		noText:
			'Tidak ada teks yang bisa dibaca. Kalau ini hasil scan atau foto, unggah PDF asli atau file Word-nya.',
		protected: 'File ini dikunci kata sandi. Buka kuncinya dulu, lalu unggah lagi.',
		tooLarge: 'File terlalu besar. PDF dari CV Maker maksimal 20 MB, file lain 5 MB.',
		failed: 'File belum bisa dibaca. Coba lagi.',
		cta: 'Punya CV dalam PDF atau Word? Unggah untuk diedit'
	}
};
