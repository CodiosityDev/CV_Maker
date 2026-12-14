/**
 * "Kunci PDF": the PDF Standard Security Handler (revision 3, RC4 128-bit) with an empty user
 * password and a random owner password nobody knows. Every reader opens the file without asking
 * for a password, and the permissions say: print and copy text (so ATS and screen readers still
 * read it), but no editing, annotating or page assembly. Acrobat, Preview, Edge, Word and most
 * online editors honour that.
 *
 *   const lock = createPdfLock();                 // per file
 *   lock.encrypt(objectNumber, bytes);            // every string and stream of that object
 *   trailer: `/Encrypt ${id} 0 R /ID [${lock.idHex} ${lock.idHex}]`, object `id` = lock.dictionary
 *
 * This is a lock, not secrecy: tools that ignore permissions can still remove it. That is why the
 * PDF also carries a hidden watermark (document.ts), and why the CV data inside is sealed apart
 * (payload.ts). RC4 rev. 3 is used on purpose: it is the variant every PDF library (and so every
 * ATS parser) can open; AES-256 would lock out older parsers.
 */

const PADDING = new Uint8Array([
	0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
	0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a
]);

/**
 * Allowed: print (bit 3), copy/extract text (5), extract for accessibility (10), high-quality print
 * (12). Refused: modify (4), annotate (6), fill forms (9), assemble (11). Bits 7–8 and 13–32 are
 * set as the spec requires for revision 3.
 */
export const PDF_LOCK_PERMISSIONS = 0xfffff000 | 0b1010_1101_0100;
/** The same value as the signed 32-bit integer written into the file. */
const P = PDF_LOCK_PERMISSIONS | 0;

const S = [
	7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
	20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
	10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));

/** MD5 (needed by the PDF key derivation; not used for anything security-relevant on its own). */
export function md5(input: Uint8Array): Uint8Array {
	const length = input.length;
	const blocks = ((length + 8) >>> 6) + 1;
	const words = new Uint32Array(blocks * 16);
	for (let i = 0; i < length; i++) words[i >> 2]! |= input[i]! << ((i % 4) * 8);
	words[length >> 2]! |= 0x80 << ((length % 4) * 8);
	words[blocks * 16 - 2] = (length * 8) >>> 0;
	words[blocks * 16 - 1] = Math.floor((length * 8) / 2 ** 32);
	let a0 = 0x67452301;
	let b0 = 0xefcdab89;
	let c0 = 0x98badcfe;
	let d0 = 0x10325476;
	for (let block = 0; block < blocks; block++) {
		let a = a0;
		let b = b0;
		let c = c0;
		let d = d0;
		for (let i = 0; i < 64; i++) {
			let f: number;
			let g: number;
			if (i < 16) {
				f = (b & c) | (~b & d);
				g = i;
			} else if (i < 32) {
				f = (d & b) | (~d & c);
				g = (5 * i + 1) % 16;
			} else if (i < 48) {
				f = b ^ c ^ d;
				g = (3 * i + 5) % 16;
			} else {
				f = c ^ (b | ~d);
				g = (7 * i) % 16;
			}
			f = (f + a + K[i]! + words[block * 16 + g]!) | 0;
			a = d;
			d = c;
			c = b;
			b = (b + ((f << S[i]!) | (f >>> (32 - S[i]!)))) | 0;
		}
		a0 = (a0 + a) | 0;
		b0 = (b0 + b) | 0;
		c0 = (c0 + c) | 0;
		d0 = (d0 + d) | 0;
	}
	const out = new Uint8Array(16);
	[a0, b0, c0, d0].forEach((word, i) => {
		for (let j = 0; j < 4; j++) out[i * 4 + j] = (word >>> (j * 8)) & 0xff;
	});
	return out;
}

/** RC4 (symmetric: the same call encrypts and decrypts). */
export function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
	const s = new Uint8Array(256);
	for (let i = 0; i < 256; i++) s[i] = i;
	for (let i = 0, j = 0; i < 256; i++) {
		j = (j + s[i]! + key[i % key.length]!) & 0xff;
		[s[i], s[j]] = [s[j]!, s[i]!];
	}
	const out = new Uint8Array(data.length);
	for (let n = 0, i = 0, j = 0; n < data.length; n++) {
		i = (i + 1) & 0xff;
		j = (j + s[i]!) & 0xff;
		[s[i], s[j]] = [s[j]!, s[i]!];
		out[n] = data[n]! ^ s[(s[i]! + s[j]!) & 0xff]!;
	}
	return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
}

/** RC4 with the key, then 19 more passes with the key XOR 1…19 (revision 3). */
function rc4Rounds(key: Uint8Array, data: Uint8Array): Uint8Array {
	let out = rc4(key, data);
	for (let round = 1; round <= 19; round++)
		out = rc4(
			key.map((byte) => byte ^ round),
			out
		);
	return out;
}

/** MD5, then 50 more MD5 passes over the first 16 bytes (revision 3). */
function md5Rounds(data: Uint8Array): Uint8Array {
	let hash = md5(data);
	for (let i = 0; i < 50; i++) hash = md5(hash);
	return hash;
}

export const toHex = (bytes: Uint8Array) =>
	`<${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}>`;

export interface PdfLock {
	/** The /Encrypt dictionary (an object of its own, itself not encrypted). */
	dictionary: string;
	/** The file identifier, as a PDF hex string, for the trailer's /ID. */
	idHex: string;
	/** Encrypts a string's or stream's bytes that belong to object `objectNumber` (generation 0). */
	encrypt(objectNumber: number, data: Uint8Array): Uint8Array;
}

/**
 * A lock for one file. `ownerPassword` and `fileId` are random unless given (tests); the owner
 * password is thrown away, so nobody can lift the restrictions with it.
 */
export function createPdfLock(
	options: { ownerPassword?: Uint8Array; fileId?: Uint8Array } = {}
): PdfLock {
	const owner = options.ownerPassword ?? crypto.getRandomValues(new Uint8Array(32));
	const fileId = options.fileId ?? crypto.getRandomValues(new Uint8Array(16));
	const ownerPadded = concat(owner, PADDING).subarray(0, 32);

	// Algorithm 3: the /O entry.
	const o = rc4Rounds(md5Rounds(ownerPadded), PADDING);
	// Algorithm 2: the file key (empty user password = the padding string).
	const permissions = new Uint8Array([P & 0xff, (P >>> 8) & 0xff, (P >>> 16) & 0xff, P >>> 24]);
	const key = md5Rounds(concat(PADDING, o, permissions, fileId));
	// Algorithm 5: the /U entry (16 bytes of hash, 16 arbitrary).
	const u = concat(rc4Rounds(key, md5(concat(PADDING, fileId))), new Uint8Array(16));

	const objectKeys = new Map<number, Uint8Array>();
	return {
		dictionary: `<< /Filter /Standard /V 2 /R 3 /Length 128 /O ${toHex(o)} /U ${toHex(u)} /P ${P} >>`,
		idHex: toHex(fileId),
		encrypt(objectNumber, data) {
			let objectKey = objectKeys.get(objectNumber);
			if (!objectKey) {
				// Algorithm 1: file key + object number (3 bytes) + generation (2 bytes), MD5.
				objectKey = md5(
					concat(
						key,
						new Uint8Array([
							objectNumber & 0xff,
							(objectNumber >>> 8) & 0xff,
							(objectNumber >>> 16) & 0xff,
							0,
							0
						])
					)
				);
				objectKeys.set(objectNumber, objectKey);
			}
			return rc4(objectKey, data);
		}
	};
}
