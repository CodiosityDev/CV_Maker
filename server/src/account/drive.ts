/**
 * "Simpan ke Google Drive": the user connects their own Drive with the narrow `drive.file` scope
 * (the app can only see files it created itself — never the rest of the Drive). The server keeps
 * the refresh token ENCRYPTED (secret-box.ts) and talks to Google directly, so no Google script
 * runs on our pages and the CSP stays `connect-src 'self'`. The backup file passes through the
 * server on its way and is not stored there.
 */
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const ABOUT_URL = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_FILE_NAME = 'CV Maker – cadangan.json';

export type DriveResult<T> =
	| { ok: true; value: T }
	| { ok: false; reason: 'unauthorized' | 'missing' | 'tooLarge' | 'failed' };

export interface DriveClient {
	connectUrl(state: string, challenge: string, loginHint?: string): string;
	/** The refresh token when the user granted Drive access, else null. */
	connect(code: string, verifier: string): Promise<string | null>;
	/** 'unauthorized' = the user revoked access (reconnect needed). */
	accessToken(refreshToken: string): Promise<DriveResult<string>>;
	/** Creates the backup file (marked with `owner`), or replaces its content when `fileId` still exists. */
	upload(
		accessToken: string,
		fileId: string | null,
		json: string,
		owner: string
	): Promise<DriveResult<string>>;
	/**
	 * Backup files this app made in this Drive before, best first: those of `owner`, then unmarked
	 * (older) ones, each newest first. Files marked for another account are left out.
	 */
	findBackups(accessToken: string, owner: string): Promise<DriveResult<string[]>>;
	/** 'tooLarge' = more than `maxBytes` (the user can put anything in their own Drive file). */
	download(accessToken: string, fileId: string, maxBytes: number): Promise<DriveResult<string>>;
	/** Email address of the connected Google account, or null. */
	email(accessToken: string): Promise<string | null>;
	revoke(refreshToken: string): Promise<void>;
}

/** The body as text, or null as soon as it is larger than `maxBytes` (never fully in memory). */
async function readCapped(response: Response, maxBytes: number): Promise<string | null> {
	const chunks: Uint8Array[] = [];
	let size = 0;
	const reader = response.body?.getReader();
	while (reader) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > maxBytes) {
			await reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(value);
	}
	return Buffer.concat(chunks).toString('utf8');
}

export function createDriveClient(options: {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	fetch?: typeof globalThis.fetch;
	timeoutMs?: number;
}): DriveClient {
	const doFetch = options.fetch ?? globalThis.fetch;
	const timeout = () => AbortSignal.timeout(options.timeoutMs ?? 20_000);
	const failure = (status: number): DriveResult<never> => ({
		ok: false,
		reason:
			status === 401 || status === 403 ? 'unauthorized' : status === 404 ? 'missing' : 'failed'
	});

	async function tokenRequest(
		body: Record<string, string>
	): Promise<Record<string, unknown> | null> {
		try {
			const response = await doFetch(TOKEN_URL, {
				method: 'POST',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					client_id: options.clientId,
					client_secret: options.clientSecret,
					...body
				}),
				signal: timeout()
			});
			const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
			return json ? { ...json, status: response.status } : { status: response.status };
		} catch {
			return null;
		}
	}

	return {
		connectUrl(state, challenge, loginHint) {
			const params = new URLSearchParams({
				client_id: options.clientId,
				redirect_uri: options.redirectUri,
				response_type: 'code',
				scope: DRIVE_SCOPE,
				access_type: 'offline',
				prompt: 'consent',
				state,
				code_challenge: challenge,
				code_challenge_method: 'S256',
				...(loginHint ? { login_hint: loginHint } : {})
			});
			return `${AUTH_URL}?${params}`;
		},
		async connect(code, verifier) {
			const json = await tokenRequest({
				code,
				redirect_uri: options.redirectUri,
				grant_type: 'authorization_code',
				code_verifier: verifier
			});
			const scopes = String(json?.scope ?? '').split(' ');
			if (typeof json?.refresh_token !== 'string' || !scopes.includes(DRIVE_SCOPE)) return null;
			return json.refresh_token;
		},
		async accessToken(refreshToken) {
			const json = await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' });
			if (typeof json?.access_token === 'string') return { ok: true, value: json.access_token };
			// invalid_grant = revoked or expired consent.
			if (json?.error === 'invalid_grant') return { ok: false, reason: 'unauthorized' };
			return { ok: false, reason: 'failed' };
		},
		async upload(accessToken, fileId, json, owner) {
			try {
				if (fileId) {
					const response = await doFetch(
						`${UPLOAD_URL}/${encodeURIComponent(fileId)}?uploadType=media&fields=id`,
						{
							method: 'PATCH',
							headers: {
								Authorization: `Bearer ${accessToken}`,
								'Content-Type': 'application/json'
							},
							body: json,
							signal: timeout()
						}
					);
					if (response.ok) return { ok: true, value: fileId };
					// The user deleted the file in Drive: create a new one below.
					if (response.status !== 404) return failure(response.status);
				}
				const boundary = `cvmaker-${crypto.randomUUID()}`;
				const metadata = JSON.stringify({
					name: DRIVE_FILE_NAME,
					mimeType: 'application/json',
					appProperties: { account: owner }
				});
				const body =
					`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
					`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${json}\r\n--${boundary}--`;
				const response = await doFetch(`${UPLOAD_URL}?uploadType=multipart&fields=id`, {
					method: 'POST',
					headers: {
						Authorization: `Bearer ${accessToken}`,
						'Content-Type': `multipart/related; boundary=${boundary}`
					},
					body,
					signal: timeout()
				});
				if (!response.ok) return failure(response.status);
				const created = (await response.json().catch(() => null)) as { id?: unknown } | null;
				return typeof created?.id === 'string' ? { ok: true, value: created.id } : failure(500);
			} catch {
				return failure(500);
			}
		},
		async findBackups(accessToken, owner) {
			try {
				const query = new URLSearchParams({
					q: `name = '${DRIVE_FILE_NAME}' and trashed = false`,
					orderBy: 'modifiedTime desc',
					pageSize: '100',
					fields: 'files(id,appProperties)'
				});
				const response = await doFetch(`${FILES_URL}?${query}`, {
					headers: { Authorization: `Bearer ${accessToken}` },
					signal: timeout()
				});
				if (!response.ok) return failure(response.status);
				const json = (await response.json().catch(() => null)) as { files?: unknown } | null;
				if (!Array.isArray(json?.files)) return failure(500);
				const files = json.files as { id?: unknown; appProperties?: { account?: unknown } }[];
				const ids = (account: string | undefined) =>
					files
						.filter((file) => file.appProperties?.account === account)
						.map((file) => file.id)
						.filter((id): id is string => typeof id === 'string');
				return { ok: true, value: [...ids(owner), ...ids(undefined)] };
			} catch {
				return failure(500);
			}
		},
		async download(accessToken, fileId, maxBytes) {
			try {
				const response = await doFetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
					headers: { Authorization: `Bearer ${accessToken}` },
					signal: timeout()
				});
				if (!response.ok) return failure(response.status);
				const text = await readCapped(response, maxBytes);
				return text === null ? { ok: false, reason: 'tooLarge' } : { ok: true, value: text };
			} catch {
				return failure(500);
			}
		},
		async email(accessToken) {
			try {
				const response = await doFetch(ABOUT_URL, {
					headers: { Authorization: `Bearer ${accessToken}` },
					signal: timeout()
				});
				const json = (await response.json().catch(() => null)) as {
					user?: { emailAddress?: unknown };
				} | null;
				const email = json?.user?.emailAddress;
				return response.ok && typeof email === 'string' ? email : null;
			} catch {
				return null;
			}
		},
		async revoke(refreshToken) {
			try {
				await doFetch(REVOKE_URL, {
					method: 'POST',
					headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
					body: new URLSearchParams({ token: refreshToken }),
					signal: timeout()
				});
			} catch {
				// The token is deleted on our side anyway; the user can also revoke it in their Google account.
			}
		}
	};
}
