// The one write path for fixes the dev server offered; only the dev server's socket handler imports it.
import { readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, relative } from 'pathe';
import type { ResolvedServerOptions } from 'vite';
import { contentHash, forgetIssuedFix, issuedFix } from './issued-fixes.ts';

type ApplyGuardConfig = {
	readonly legacy?: { readonly skipWebSocketTokenCheck?: boolean };
	readonly server: Pick<ResolvedServerOptions, 'allowedHosts' | 'cors'>;
};

// Apply writes files, so it needs Vite's guarantee that only this server's own pages hold the socket token.
export function applyRefusal(config: ApplyGuardConfig): string | undefined {
	if (config.legacy?.skipWebSocketTokenCheck)
		return 'Apply is off because legacy.skipWebSocketTokenCheck lets other sites reach this dev server.';
	if (config.server.allowedHosts === true)
		return 'Apply is off because server.allowedHosts is true, so a page on any host name can reach this dev server.';
	const cors = config.server.cors;
	const origin = typeof cors === 'object' ? cors.origin : undefined;
	if (cors === true || origin === true || origin === '*')
		return 'Apply is off because server.cors lets every site read this dev server.';
	return undefined;
}

export type ApplyResult =
	| { readonly ok: true; readonly path: string }
	| { readonly ok: false; readonly reason: string };

/** Writes an issued fix if its file is inside `root` and unchanged since the diagnosis. */
export async function applyIssuedFix(id: unknown, root: string): Promise<ApplyResult> {
	const fix = issuedFix(id);
	if (!fix)
		return {
			ok: false,
			reason: 'This fix is no longer offered. Reload the page to see the current error.',
		};
	const path = relative(root, fix.filename);
	if (path.startsWith('..') || isAbsolute(path) || path.split('/').includes('node_modules'))
		return {
			ok: false,
			reason: `${fix.filename} is outside the project, so the dev server will not write it.`,
		};
	let source: string;
	try {
		source = await readFile(fix.filename, 'utf8');
	} catch {
		return { ok: false, reason: `${path} could not be read.` };
	}
	if (contentHash(source) !== fix.sourceHash)
		return {
			ok: false,
			reason: `${path} changed since this error was found, so the fix was not applied. Save again to get a fresh suggestion.`,
		};
	let next = '';
	let from = 0;
	for (const edit of [...fix.edits].sort((left, right) => left.start - right.start)) {
		next += source.slice(from, edit.start) + edit.text;
		from = edit.end;
	}
	next += source.slice(from);
	await writeFile(fix.filename, next);
	forgetIssuedFix(id as string);
	return { ok: true, path };
}
