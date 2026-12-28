/**
 * Removes contact details from CV text before the AI review sees it (PROJECT_SPEC §12: the AI never
 * receives name, email, phone or links). Used by the browser AND again by the server.
 */
import { headingSection } from '../scan/analyze';
import { AI_CONCISE_LIMITS, type AiProfile } from './types';

// Bounded repeats: the server runs these on untrusted text (no quadratic backtracking).
const EMAIL = /[^\s@<>()[\]:;,]{1,64}@[^\s@<>()[\]:;,]{1,190}\.[a-z]{2,24}/gi;
const URL =
	/\b(?:https?:\/\/|www\.)\S+|\b[\w-]{1,63}(?:\.[\w-]{1,63}){0,4}\.(?:com|id|net|org|io|dev|me|co|app|xyz|link)\b(?:\/\S*)?/gi;
// Phone-like: 9+ digits with optional + ( ) . - and spaces between them — never across lines
// ("2021 - 2025" above a phone number must survive).
const PHONE = /\(?(?:\+|\b)\d[\d \t().‐-–-]{7,24}\d\b\)?/g;
const HANDLE = /(?<![\w.])@[\w.]{2,40}/g;
/** "Alamat:", "Address:", "Domisili:" lines carry the home address. */
const ADDRESS_LINE =
	/^(?:alamat|domisili|address|tempat(?:,)? tanggal lahir|ttl|date of birth)\b.*$/gim;
/** Personal data lines common in Indonesian CVs. */
const PERSONAL_LINE =
	/^(?:nama(?: lengkap)?|name|full name|jenis kelamin|gender|agama|religion|status(?: perkawinan)?|marital status|tanggal lahir|tempat lahir|nik|no\.? ktp|kewarganegaraan|nationality)\s*[:：].*$/gim;
/** Lines that are only one or two words like "Email", "Telepon", "LinkedIn" (labels left behind). */
const LABEL_ONLY =
	/^(?:e-?mail|telepon|telp|phone|hp|no\.? hp|whatsapp|wa|linkedin|github|portfolio|portofolio|website|instagram|kontak|contact)\s*[:：]?\s*$/gim;

/** "500.000.000" or "1.250.000.000": an amount, not a phone number. */
const AMOUNT = /^[1-9]\d{0,2}(?:\.\d{3}){2,}$/;
const isPhone = (match: string) =>
	(match.match(/\d/g) ?? []).length >= 9 && !AMOUNT.test(match.replace(/[()]/g, '').trim());

/** Email addresses, links, phone numbers, @handles and personal-data lines → removed. Idempotent. */
export function redactContacts(text: string): string {
	return text
		.replace(EMAIL, '')
		.replace(URL, '')
		.replace(PHONE, (match) => (isPhone(match) ? '' : match))
		.replace(HANDLE, '')
		.replace(ADDRESS_LINE, '')
		.replace(PERSONAL_LINE, '')
		.replace(LABEL_ONLY, '')
		.split('\n')
		.map((line) =>
			line
				.replace(/\s{2,}/g, ' ')
				// Leftover separators of removed contact details; bullet markers ("• ", "- ") stay.
				.replace(/^[\s|·,]+|[\s|•·,–-]+$/g, '')
		)
		.filter(Boolean)
		.join('\n');
}

/** Links in a short field. A bare name with a dot ("draw.io", "Booking.com") is a tool or company. */
const FIELD_URL =
	/\b(?:https?:\/\/|www\.)\S+|\b[\w-]{1,63}(?:\.[\w-]{1,63}){0,4}\.(?:com|id|net|org|io|dev|me|co|app|xyz|link)\/\S*/gi;

/** Email addresses, links and phone numbers typed into a short field (role, company, skill). */
export function redactField(text: string): string {
	return text
		.replace(EMAIL, '')
		.replace(FIELD_URL, '')
		.replace(PHONE, (match) => (isPhone(match) ? '' : match))
		.replace(/\s{2,}/g, ' ')
		.replace(/^[\s|·,]+|[\s|·,–-]+$/g, '');
}

/** Removes contact details the user typed into any text of the profile. Browser AND server. */
export function redactProfile(profile: AiProfile): AiProfile {
	const fields = (items: readonly string[]) => items.map(redactField).filter(Boolean);
	const bullets = (items: readonly string[]) => items.map(redactContacts).filter(Boolean);
	return {
		...profile,
		targetRole: redactField(profile.targetRole),
		education: profile.education.map((e) => ({
			...e,
			degree: redactField(e.degree),
			major: redactField(e.major),
			institution: redactField(e.institution)
		})),
		experience: profile.experience.map((e) => ({
			...e,
			role: redactField(e.role),
			company: redactField(e.company),
			bullets: bullets(e.bullets)
		})),
		organizations: profile.organizations.map((o) => ({
			...o,
			role: redactField(o.role),
			name: redactField(o.name),
			bullets: bullets(o.bullets)
		})),
		projects: profile.projects.map((p) => ({
			...p,
			name: redactField(p.name),
			role: redactField(p.role),
			bullets: bullets(p.bullets)
		})),
		skills: {
			hard: fields(profile.skills.hard),
			tools: fields(profile.skills.tools),
			soft: fields(profile.skills.soft)
		},
		certifications: fields(profile.certifications),
		summary: redactContacts(profile.summary)
	};
}

/**
 * CV text ready for the AI: the header block above the first section heading (name, headline,
 * contact line, address) is dropped, then `redactContacts`. Without any heading, the first line
 * (usually the name) is dropped.
 */
export function redactCvText(text: string, maxLength = Infinity): string {
	const lines = text.split('\n').filter((line) => line.trim());
	const first = lines.findIndex((line) => headingSection(line) !== undefined);
	const body = first >= 0 ? lines.slice(first) : lines.slice(1);
	const redacted = redactContacts(body.join('\n'));
	return redacted.length > maxLength ? redacted.slice(0, maxLength) : redacted;
}

/**
 * The exact text of one point for the free wordiness check (`aiClient.concise`): contacts removed,
 * trimmed, capped, and removed again (cutting can turn the end of a long token into a domain).
 * Stable: applying it to its own output changes nothing. '' = nothing left to send.
 */
export function conciseSendText(kind: 'bullet' | 'summary', text: string): string {
	const max = kind === 'summary' ? AI_CONCISE_LIMITS.summary : AI_CONCISE_LIMITS.bullet;
	let current = text;
	for (let round = 0; round < 3; round++) {
		const next = redactContacts(current).trim().slice(0, max).trim();
		if (next === current) break;
		current = next;
	}
	return current;
}
