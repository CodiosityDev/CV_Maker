import type { Component } from 'svelte';
import { ACCOUNT_HINT_STORAGE_KEY } from '#lib/core/account/hint.ts';
import { hasRecentCvs } from '#lib/core/home/index.ts';
import { mountBanner } from '#lib/ui/ad-banner.ts';

/**
 * The home page's "your CVs" strip, or `undefined` for first-time visitors (who then download
 * nothing more). The landing page imports THIS module dynamically, after hydration.
 */
export async function loadHomeRecent(): Promise<Component<{ showing?: boolean }> | undefined> {
	// The landing's other lazy extra: a small banner at the bottom (owner), before the closing
	// links. Created here so the landing's initial JS stays within its budget.
	const closing = document.querySelector('main .closing-links');
	if (closing && !document.querySelector('main .ad-slot')) {
		const slot = document.createElement('div');
		slot.className = 'ad-slot';
		closing.before(slot);
		mountBanner(slot);
	}
	if (!(await hasRecentCvs()) && !(await restoreFromDrive())) return undefined;
	return (await import('./RecentCvs.svelte')).default;
}

/**
 * Logged in on this browser but no CV here yet (a new device): the Drive backup is merged in first,
 * so the user's CVs show up on the home page by themselves. Guests never load this code.
 */
async function restoreFromDrive(): Promise<boolean> {
	if (!hasLoginHint()) return false;
	try {
		const { driveStartup } = await import('#lib/core/backup/cloud.ts');
		const { restored } = await driveStartup();
		return restored > 0 && (await hasRecentCvs());
	} catch {
		return false;
	}
}

function hasLoginHint(): boolean {
	try {
		return localStorage.getItem(ACCOUNT_HINT_STORAGE_KEY) === '1';
	} catch {
		return false;
	}
}
