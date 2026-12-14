/** Site content — Bahasa Indonesia. */
export const siteId = {
	atsCheck: {
		pageTitle: 'Cek ATS',
		description:
			'Periksa keterbacaan CV dan kata kunci lowongan, dari file atau CV yang dibuat di CV Maker.',
		loading: 'Menyiapkan pemeriksaan…',
		loadFailed: 'Pemeriksaan belum bisa dimuat. Coba lagi.',
		retry: 'Coba lagi',
		needsJavaScript: 'Nyalakan JavaScript untuk memeriksa CV di perangkat ini.',
		source: 'Sumber CV',
		uploadTab: 'Upload file CV',
		savedTab: 'CV dari CV Maker',
		fileLabel: 'Pilih file CV',
		fileHint: 'PDF, DOCX, atau TXT · maks 5 MB',
		filePrivacy: 'File dibaca di perangkatmu dan tidak di-upload ke server.',
		anotherFile: 'Scan file lain',
		chooseCv: 'Pilih CV yang ingin diperiksa',
		untitled: 'CV tanpa judul',
		modified: 'Diubah {date}',
		noSaved: 'Belum punya CV di perangkat ini?',
		listFailed: 'Daftar CV belum bisa dimuat.',
		targetRole: 'Posisi yang dituju',
		jobLabel: 'Tempel lowongan (opsional)',
		characterCount: '{count}/{max} karakter',
		jobPrivacy:
			'Lowongan diperiksa di perangkat. Teks hanya dikirim jika kamu memilih saran AI dan menyetujuinya.',
		reading: 'Membaca file…',
		loadingCv: 'Membuka CV…',
		analyzing: 'Menganalisis…',
		readFailed: 'File belum bisa dibaca. Pilih ulang file untuk mencoba lagi.',
		cvMissing: 'CV ini sudah tidak tersedia. Pilih CV lain.',
		cvLoadFailed: 'CV belum bisa dibuka. Pilih ulang untuk mencoba lagi.',
		analysisFailed: 'Pemeriksaan belum berhasil. Coba lagi.',
		fix: 'Perbaiki',
		scanResultsTitle: 'Hasil pemeriksaan file',
		imageOnlyTitle: 'CV ini berupa gambar atau hasil scan',
		sectionsTitle: 'Bagian yang ditemukan',
		noSections: 'Belum ada bagian yang dikenali.',
		contactsTitle: 'Kontak yang ditemukan',
		contactLinkedIn: 'LinkedIn',
		contactFound: '{label}: ditemukan',
		contactMissing: '{label}: tidak ditemukan',
		statsTitle: 'Ringkasan file',
		pagesLabel: 'Halaman',
		wordsLabel: 'Kata',
		createCta: 'Mau CV yang mudah dibaca ATS? Buat di CV Maker.',
		createAts: 'Buat CV ATS di CV Maker',
		ai: {
			title: 'Saran AI',
			request: 'Minta saran AI',
			busy: 'Meminta saran AI…',
			quota: 'Memakai 1 dari jatah bantuan AI hari ini (sisa {remaining})',
			quotaUnknown: 'Saran ini memakai 1 jatah bantuan AI.',
			consentTitle: 'Saran AI untuk CV',
			consentIntro:
				'Teks CV berikut akan dikirim ke server CV Maker lalu ke penyedia AI. Teks tidak disimpan.',
			sentText: 'Teks yang akan dikirim',
			redacted: 'Nama, email, nomor HP, tautan, dan alamat sudah dihapus otomatis.',
			contextSent: 'Posisi tujuan dan lowongan, bila diisi, juga dikirim.',
			send: 'Kirim & pakai 1 jatah',
			strengths: 'Yang sudah bagus',
			improvements: 'Yang perlu diperbaiki',
			rewrites: 'Contoh tulis ulang',
			before: 'Sebelum',
			after: 'Sesudah',
			missingKeywords: 'Kata kunci lowongan yang belum ada',
			copy: 'Salin',
			copied: 'Teks disalin',
			copyFailed: 'Tidak bisa menyalin otomatis. Pilih teks di bawah untuk menyalinnya.',
			copyText: 'Teks untuk disalin',
			retry: 'Coba lagi',
			noText:
				'Isi CV-nya masih terlalu sedikit untuk dinilai AI. Tambahkan pendidikan, pengalaman, atau keahlian dulu. Nama dan kontak memang tidak dikirim ke AI.'
		}
	},
	landing: {
		title: 'CV Maker — Buat CV gratis untuk lamaran pertamamu',
		description:
			'Buat CV ATS atau Creative dengan panduan untuk fresh graduate. Gratis, tanpa daftar, dan data tersimpan di perangkatmu.',
		headline: 'Buat CV untuk lamaran pertamamu.',
		visitor: 'pengunjung',
		visitors: 'pengunjung',
		visitorCount: '{count} pengunjung',
		visitorsCount: '{count} pengunjung',
		online: 'sedang online',
		onlineCount: '{count} sedang online',
		intro:
			'Pilih template, isi dengan panduan langkah demi langkah, lalu unduh PDF atau Word. Gratis dan tanpa daftar akun.',
		start: 'Mulai buat CV',
		seeTemplates: 'Lihat template',
		reassure: 'Tanpa akun. CV tersimpan di perangkatmu.',
		haveCv: 'Sudah punya CV?',
		uploadInline: 'Unggah untuk diedit',
		or: 'atau',
		atsInline: 'cek skor ATS-nya',
		galleryTitle: 'Pilih template CV',
		galleryIntro: 'Semua template gratis. Ganti kapan saja tanpa mengetik ulang.',
		kindLabel: 'Jenis CV',
		kindAts: 'CV ATS',
		kindCreative: 'CV Creative',
		kindAtsNote:
			'Satu kolom tanpa foto, mudah dibaca sistem ATS di portal rekrutmen. Membantu sistem membaca CV, tetapi tidak menjamin lolos seleksi.',
		kindCreativeNote:
			'Dengan foto dan warna aksen, untuk lamaran langsung atau portofolio. Kurang cocok untuk portal ATS.',
		useTemplate: 'Gunakan',
		sampleNote: 'Contoh memakai data fiktif.',
		previewLoading: 'Memuat contoh…',
		previewError: 'Contoh belum bisa dimuat.',
		tpl: {
			'ats-klasik': { name: 'ATS Klasik', description: 'Susunan sederhana dengan kontak di atas.' },
			'ats-modern': {
				name: 'ATS Modern',
				description: 'Ruang lega dan tanggal yang mudah dipindai.'
			},
			'ats-ringkas': {
				name: 'ATS Ringkas',
				description: 'Susunan padat agar isi lebih hemat halaman.'
			},
			'creative-sidebar': {
				name: 'Creative Sidebar',
				description: 'Kontak dan keahlian dalam panel samping.'
			},
			'creative-header': {
				name: 'Creative Header',
				description: 'Nama dan foto dalam band warna di atas.'
			},
			'creative-timeline': {
				name: 'Creative Timeline',
				description: 'Pengalaman dan pendidikan mengikuti garis waktu.'
			}
		},
		privacyCopy:
			'Data CV tersimpan di browser. Isi hanya dikirim ke penyedia AI jika kamu memilih Bantuan AI dan menyetujuinya.',
		privacyLink: 'Baca kebijakan privasi',
		faqCopy: 'Ada pertanyaan sebelum mulai?',
		faqLink: 'Baca FAQ'
	},
	faq: {
		aiInventedQuestion: 'Apakah AI bisa menambah pengalaman yang tidak saya punya?',
		aiInventedAnswer:
			'Tidak. Nama sekolah, perusahaan, organisasi, sertifikat, tahun, IPK, dan skill diperiksa agar ada di CV asli. Angka baru diganti dengan [isi angka]. Keahlian tambahan hanya berupa saran yang kamu pilih sendiri. Periksa kembali hasil konversi sebelum menyimpan.',
		scanUploadQuestion: 'Apakah file CV saya di-upload?',
		scanUploadAnswer:
			'Tidak. File PDF, DOCX, atau TXT dibaca di perangkat dan tidak disimpan. Hanya jika kamu memilih Minta saran AI dan menyetujuinya, teks tanpa nama, kontak, tautan, dan alamat dikirim untuk diproses AI.',
		scanScoreQuestion: 'Kenapa skor file saya berbeda dari CV yang dibuat di CV Maker?',
		scanScoreAnswer:
			'File dari luar dinilai dari teks dan susunan yang bisa dibaca ATS. CV dari CV Maker diperiksa dari data terstruktur, sehingga bagian dan isinya dikenali lebih tepat. Skor merupakan panduan perbaikan, bukan jaminan lolos seleksi.',
		title: 'FAQ — CV Maker',
		description:
			'Jawaban tentang CV ATS, biaya, penyimpanan data, penggunaan di HP, bahasa, dan pembuat CV Maker.',
		heading: 'FAQ',
		intro: 'Jawaban tentang penggunaan CV Maker dan penyimpanan data CV.',
		questionsTitle: 'Daftar pertanyaan',
		atsQuestion: 'Apa itu ATS?',
		atsAnswer:
			'ATS (Applicant Tracking System) adalah sistem yang membantu perusahaan mengelola lamaran. CV dengan struktur sederhana lebih mudah dibaca sistem, tetapi tidak menjamin lolos seleksi.',
		freeQuestion: 'Apakah gratis?',
		freeAnswer: 'Ya. Membuat dan mengunduh CV gratis dan tidak memerlukan akun.',
		storageQuestion: 'Di mana data saya disimpan?',
		storageAnswer:
			'Data CV disimpan di browser pada perangkatmu dan tidak otomatis berpindah ke perangkat lain. Jika kamu memilih Bantuan AI dan menyetujuinya, sebagian isi dikirim untuk diproses AI.',
		deletedQuestion: 'Bagaimana jika data browser terhapus?',
		deletedAnswer:
			'CV yang tersimpan di browser ikut hilang. Unduh PDF/Word sebagai arsip sebelum menghapus data browser.',
		incognitoQuestion: 'Saya memakai komputer umum/warnet. Apakah aman?',
		incognitoAnswer:
			'Di halaman Buat CV, tekan tombol Incognito di bagian atas untuk menyalakan Mode Incognito sebelum membuat CV. Isi hanya ada di tab ini dan hilang saat tab ditutup, di-refresh, atau setelah 3 jam tanpa perubahan. Untuk privasi maksimal, buka juga jendela incognito/private browser (Ctrl+Shift+N / ⌘+Shift+N). Unduh CV sebelum selesai, hapus file dari folder Download, pilih Akhiri & hapus, lalu tutup tab. Jangan simpan password/akun di browser.',
		mobileQuestion: 'Bisa digunakan di HP?',
		mobileAnswer: 'Bisa, langsung dari browser HP, tablet, atau komputer.',
		englishQuestion: 'Ada bahasa Inggris?',
		englishAnswer: 'Ada. Pilih ID atau EN untuk tampilan; bahasa isi CV dipilih terpisah.',
		makerQuestion: 'Siapa yang membuat CV Maker?',
		aiQuestion: 'Apa yang dikirim saat memakai Bantuan AI?',
		aiAnswer:
			'Hanya setelah kamu setuju: posisi tujuan, pendidikan, pengalaman, organisasi, proyek, skill, sertifikasi, dan ringkasan. Nama, email, telepon, kota, link, dan foto tidak dikirim. Isi CV tidak disimpan di server.',
		aiQuotaQuestion: 'Berapa jatah Bantuan AI?',
		aiQuotaAnswer:
			'Ada 3 bantuan gratis per perangkat per hari, direset pukul 00.00 WIB. Jika jatah habis dan iklan tersedia, kamu bisa memilih menonton iklan di tab terpisah untuk tambahan 1 bantuan, maksimal 10 iklan per hari.',
		makerAnswer: 'CV Maker dibuat oleh Codiosity.',
		makerLink: 'Kunjungi Codiosity',
		back: 'Kembali ke beranda'
	},
	about: {
		title: 'Tentang — CV Maker',
		description:
			'CV Maker dibuat dan dikelola oleh Codiosity untuk membantu fresh graduate menyusun CV ATS atau Creative.',
		heading: 'Tentang CV Maker',
		intro:
			'CV Maker membantu fresh graduate menyusun CV ATS atau Creative dengan panduan, tanpa membuat akun.',
		attribution: 'CV Maker dibuat dan dikelola oleh Codiosity.',
		codiosityLink: 'Kunjungi Codiosity',
		back: 'Kembali ke beranda'
	}
};
