/** Site content — English (lazy-loaded). */
import type { SiteMessages } from '../translate';

export const siteEn: SiteMessages = {
	atsCheck: {
		pageTitle: 'ATS Check',
		description: 'Check CV readability and job keywords, using a file or a CV made in CV Maker.',
		loading: 'Preparing the check…',
		loadFailed: 'The checker could not load. Try again.',
		retry: 'Try again',
		needsJavaScript: 'Enable JavaScript to check your CV on this device.',
		source: 'CV source',
		uploadTab: 'Upload a CV file',
		savedTab: 'CVs from CV Maker',
		fileLabel: 'Choose a CV file',
		fileHint: 'PDF, DOCX, or TXT · max 5 MB',
		filePrivacy: 'Your file is read on your device and is not uploaded to a server.',
		anotherFile: 'Scan another file',
		chooseCv: 'Choose a CV to check',
		untitled: 'Untitled CV',
		modified: 'Updated {date}',
		noSaved: 'No CV on this device yet?',
		listFailed: 'The CV list could not load.',
		targetRole: 'Target role',
		jobLabel: 'Paste a job post (optional)',
		characterCount: '{count}/{max} characters',
		jobPrivacy:
			'The job post is checked on your device. Text is only sent if you choose AI feedback and agree.',
		reading: 'Reading file…',
		loadingCv: 'Opening CV…',
		analyzing: 'Analysing…',
		readFailed: 'The file could not be read. Choose it again to retry.',
		cvMissing: 'This CV is no longer available. Choose another CV.',
		cvLoadFailed: 'The CV could not open. Select it again to retry.',
		analysisFailed: 'The check did not complete. Try again.',
		fix: 'Fix',
		scanResultsTitle: 'File check results',
		imageOnlyTitle: 'This CV is an image or scan',
		sectionsTitle: 'Detected sections',
		noSections: 'No sections were recognised.',
		contactsTitle: 'Detected contact details',
		contactLinkedIn: 'LinkedIn',
		contactFound: '{label}: found',
		contactMissing: '{label}: not found',
		statsTitle: 'File summary',
		pagesLabel: 'Pages',
		wordsLabel: 'Words',
		createCta: 'Want an ATS-readable CV? Create one in CV Maker.',
		createAts: 'Create an ATS CV in CV Maker',
		ai: {
			title: 'AI feedback',
			request: 'Ask AI for feedback',
			busy: 'Requesting AI feedback…',
			quota: 'Uses 1 AI assistance request today ({remaining} left)',
			quotaUnknown: 'This feedback uses 1 AI assistance request.',
			consentTitle: 'AI feedback on your CV',
			consentIntro:
				'The CV text below will be sent to the CV Maker server and then to the AI provider. The text is not stored.',
			sentText: 'Text to be sent',
			redacted:
				'Names, email addresses, phone numbers, links, and addresses have been removed automatically.',
			contextSent: 'The target role and job post, when provided, are also sent.',
			send: 'Send & use 1 request',
			strengths: 'What works well',
			improvements: 'What to improve',
			rewrites: 'Rewrite examples',
			before: 'Before',
			after: 'After',
			missingKeywords: 'Missing job keywords',
			copy: 'Copy',
			copied: 'Text copied',
			copyFailed: 'Automatic copying is unavailable. Select the text below to copy it.',
			copyText: 'Text to copy',
			retry: 'Try again',
			noText:
				'There is not enough CV content for the AI to review yet. Add education, experience or skills first. Your name and contact details are never sent to the AI.'
		}
	},
	landing: {
		title: 'CV Maker — Create a free CV for your first job application',
		description:
			'Build an ATS or Creative CV with guidance for fresh graduates. Free, no sign-up, and your data stays on your device.',
		headline: 'Create a CV for your first job application.',
		visitor: 'visitor',
		visitors: 'visitors',
		visitorCount: '{count} visitor',
		visitorsCount: '{count} visitors',
		online: 'online now',
		onlineCount: '{count} online now',
		intro:
			'Pick a template, fill it in step by step with guidance, then download a PDF or Word file. Free, no account needed.',
		start: 'Start your CV',
		seeTemplates: 'See templates',
		reassure: 'No account. Your CV stays on your device.',
		haveCv: 'Already have a CV?',
		uploadInline: 'Upload it to edit',
		or: 'or',
		atsInline: 'check its ATS score',
		galleryTitle: 'Choose a CV template',
		galleryIntro: 'Every template is free. Switch any time without retyping.',
		kindLabel: 'CV type',
		kindAts: 'ATS CV',
		kindCreative: 'Creative CV',
		kindAtsNote:
			'One column, no photo, easy for ATS systems on job portals to read. It helps the system read your CV but does not guarantee you pass.',
		kindCreativeNote:
			'With a photo and an accent colour, for direct applications or a portfolio. Less suited to ATS portals.',
		useTemplate: 'Use',
		sampleNote: 'Examples use made-up data.',
		previewLoading: 'Loading the example…',
		previewError: 'The example could not be loaded.',
		tpl: {
			'ats-klasik': {
				name: 'ATS Classic',
				description: 'A simple layout with contact details at the top.'
			},
			'ats-modern': {
				name: 'ATS Modern',
				description: 'Generous spacing and easily scanned dates.'
			},
			'ats-ringkas': {
				name: 'ATS Compact',
				description: 'A compact layout that uses fewer pages.'
			},
			'creative-sidebar': {
				name: 'Creative Sidebar',
				description: 'Contact details and skills in a side panel.'
			},
			'creative-header': {
				name: 'Creative Header',
				description: 'Your name and photo in a colored top band.'
			},
			'creative-timeline': {
				name: 'Creative Timeline',
				description: 'Experience and education along a timeline.'
			}
		},
		privacyCopy:
			'Your CV is stored in your browser. Content is only sent to an AI provider if you choose AI assistance and agree.',
		privacyLink: 'Read the privacy policy',
		faqCopy: 'Have a question before you start?',
		faqLink: 'Read the FAQ'
	},
	faq: {
		aiInventedQuestion: 'Can AI add experience I do not have?',
		aiInventedAnswer:
			'No. Schools, companies, organisations, certificates, years, GPA, and skills are checked against the original CV. New numbers are replaced with [add number]. Additional skills are suggestions you choose yourself. Check the converted result before saving.',
		scanUploadQuestion: 'Is my CV file uploaded?',
		scanUploadAnswer:
			'No. PDF, DOCX, and TXT files are read on your device and are not stored. Only if you choose AI feedback and agree is text without names, contact details, links, or addresses sent for AI processing.',
		scanScoreQuestion: 'Why does my file score differ from a CV made in CV Maker?',
		scanScoreAnswer:
			'External files are assessed using text and layout that an ATS can read. CV Maker CVs are checked as structured data, so their sections and content can be identified more precisely. Scores guide improvements and do not guarantee selection.',
		title: 'FAQ — CV Maker',
		description:
			'Answers about ATS CVs, cost, data storage, mobile use, languages, and who makes CV Maker.',
		heading: 'FAQ',
		intro: 'Answers about using CV Maker and storing your CV data.',
		questionsTitle: 'Questions',
		atsQuestion: 'What is an ATS?',
		atsAnswer:
			'An ATS (Applicant Tracking System) helps companies manage applications. A CV with a simple structure is easier for systems to read, but does not guarantee selection.',
		freeQuestion: 'Is it really free?',
		freeAnswer: 'Yes. Creating and downloading a CV is free and does not require an account.',
		storageQuestion: 'Where is my data stored?',
		storageAnswer:
			'CV data is stored in your browser and does not automatically move to another device. If you choose AI assistance and agree, some content is sent for AI processing.',
		deletedQuestion: 'What if my browser data is erased?',
		deletedAnswer:
			'CVs stored in that browser will be lost. Download PDF/Word files for your records before clearing browser data.',
		incognitoQuestion: 'I use a public or shared computer. Is it safe?',
		incognitoAnswer:
			'On the Create CV page, use the Incognito button at the top to turn on Incognito Mode before creating a CV. Its content stays only in this tab and disappears when the tab is closed, refreshed, or left unchanged for 3 hours. For maximum privacy, also open an incognito/private browser window (Ctrl+Shift+N / ⌘+Shift+N). Download your CV before finishing, delete the files from the Downloads folder, choose End & erase, then close the tab. Do not save passwords or accounts in the browser.',
		mobileQuestion: 'Can I use it on my phone?',
		mobileAnswer: 'Yes, directly in your phone, tablet, or computer browser.',
		englishQuestion: 'Is English available?',
		englishAnswer: 'Yes. Choose ID or EN for the interface; choose the CV language separately.',
		makerQuestion: 'Who makes CV Maker?',
		aiQuestion: 'What is sent when I use AI assistance?',
		aiAnswer:
			'Only after you agree: target role, education, experience, organisations, projects, skills, certifications, and summary. Your name, email, phone, city, links, and photo are not sent. CV content is not stored on the server.',
		aiQuotaQuestion: 'How many AI uses do I get?',
		aiQuotaAnswer:
			'You get 3 free uses per device per day, resetting at 00:00 WIB. When no uses remain and ads are available, you can choose an ad in a separate tab for 1 extra use, up to 10 ads a day.',
		makerAnswer: 'CV Maker is created by Codiosity.',
		makerLink: 'Visit Codiosity',
		back: 'Back to home'
	},
	about: {
		title: 'About — CV Maker',
		description:
			'CV Maker is created and maintained by Codiosity to help fresh graduates build ATS or Creative CVs.',
		heading: 'About CV Maker',
		intro:
			'CV Maker helps fresh graduates build an ATS or Creative CV with guidance, without creating an account.',
		attribution: 'CV Maker is created and maintained by Codiosity.',
		codiosityLink: 'Visit Codiosity',
		back: 'Back to home'
	}
};
