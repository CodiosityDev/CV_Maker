/**
 * Daily counters. `consume` takes one unit from several scopes at once (device + IP + global) and
 * rolls back if any scope is full; `refund` gives units back when the AI could not be reached.
 * `refundAnswered` is for answers that were paid for but could not be used.
 */
/**
 * device/ip/global: AI uses · issue: new device tokens per IP · bonus: extra uses earned from ads
 * per device · bonusip: the same per IP · ticket: single-use ad tickets (replay protection) ·
 * visit: a visitor seen today (once per day) · visitip: new visitors per IP (anti-inflation) ·
 * lite/liteip/liteall: free light checks per device / IP / everyone (max 8 chars: DB column).
 */
export type QuotaScope =
	| 'device'
	| 'ip'
	| 'issue'
	| 'global'
	| 'bonus'
	| 'bonusip'
	| 'ticket'
	| 'visit'
	| 'visitip'
	| 'lite'
	| 'liteip'
	| 'liteall'
	// Unusable AI answers whose use was given back (per device; run / light check).
	| 'back'
	| 'liteback'
	// Accounts (scope column is VARCHAR(8)).
	| 'login'
	| 'loginbad'
	| 'register'
	| 'mail'
	| 'mailip'
	| 'sharepw'
	| 'report'
	| 'drive'
	// Site admin login (per IP) and failed logins (all IPs together), report emails.
	| 'adminip'
	| 'adminbad'
	| 'rptmail'
	| 'rptall';

/** All-time counters. visitors: sum of daily unique visitors since launch (starts at 0). */
export type TotalName = 'visitors';

export interface QuotaKey {
	scope: QuotaScope;
	subject: string;
	limit: number;
}

export interface QuotaStore {
	/** Atomically +1 when below `limit`; false when already at the limit. */
	increment(scope: QuotaScope, subject: string, day: string, limit: number): Promise<boolean>;
	/** −1 (never below 0). */
	decrement(scope: QuotaScope, subject: string, day: string): Promise<void>;
	used(scope: QuotaScope, subject: string, day: string): Promise<number>;
	/** Deletes counters older than `beforeDay`. */
	prune(beforeDay: string): Promise<void>;
	/** All-time counter (never pruned): +1, returns the new value. */
	addTotal(name: TotalName): Promise<number>;
	total(name: TotalName): Promise<number>;
	close(): Promise<void>;
}

/** Takes one unit from every key, or none. Returns the scope that was full, if any. */
export async function consume(
	store: QuotaStore,
	keys: readonly QuotaKey[],
	day: string
): Promise<QuotaScope | undefined> {
	const taken: QuotaKey[] = [];
	for (const key of keys) {
		if (await store.increment(key.scope, key.subject, day, key.limit)) {
			taken.push(key);
			continue;
		}
		await refund(store, taken, day);
		return key.scope;
	}
	return undefined;
}

export async function refund(
	store: QuotaStore,
	keys: readonly QuotaKey[],
	day: string
): Promise<void> {
	for (const key of keys) await store.decrement(key.scope, key.subject, day);
}

/** Unusable answers per device per day that do not cost the user a use. */
export const ANSWERED_REFUNDS = 3;

/**
 * The AI answered, but the answer could not be used. It has been paid for, so the IP and global
 * counters (the cost limits) keep it. The user still gets the use back, a few times a day: without
 * that cap, text that makes the model answer badly on purpose would be free forever.
 */
export async function refundAnswered(
	store: QuotaStore,
	key: QuotaKey,
	scope: 'back' | 'liteback',
	day: string
): Promise<void> {
	if (await store.increment(scope, key.subject, day, ANSWERED_REFUNDS))
		await refund(store, [key], day);
}

/** For development and tests. Counters are lost on restart. */
export function memoryQuotaStore(): QuotaStore {
	const counts = new Map<string, number>();
	const totals = new Map<TotalName, number>();
	const id = (scope: QuotaScope, subject: string, day: string) => `${day}|${scope}|${subject}`;
	return {
		async increment(scope, subject, day, limit) {
			const key = id(scope, subject, day);
			const value = counts.get(key) ?? 0;
			if (value >= limit) return false;
			counts.set(key, value + 1);
			return true;
		},
		async decrement(scope, subject, day) {
			const key = id(scope, subject, day);
			const value = counts.get(key) ?? 0;
			if (value > 1) counts.set(key, value - 1);
			else counts.delete(key);
		},
		async used(scope, subject, day) {
			return counts.get(id(scope, subject, day)) ?? 0;
		},
		async prune(beforeDay) {
			for (const key of counts.keys()) if (key.slice(0, 10) < beforeDay) counts.delete(key);
		},
		async addTotal(name) {
			const value = (totals.get(name) ?? 0) + 1;
			totals.set(name, value);
			return value;
		},
		async total(name) {
			return totals.get(name) ?? 0;
		},
		async close() {}
	};
}
