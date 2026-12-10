import { errorCodes } from './errors-codes.ts';
import type { ErrorEntry } from './types.ts';

function wanted(code: string): string {
	let text = code;
	try {
		text = decodeURIComponent(code);
	} catch {}
	return text.trim().toUpperCase();
}

function known(code: string) {
	return Object.hasOwn(errorCodes, code) ? errorCodes[code] : undefined;
}

type Facts = Omit<(typeof errorCodes)[string], 'load'>;

/** For a code as it appears in a URL, matched without regard to case: the code, its description, and which parts its page shows. */
export function findError(code: string): (Facts & { readonly code: string }) | undefined {
	const name = wanted(code);
	const found = known(name);
	if (!found) return undefined;
	const { load: _load, ...facts } = found;
	return { ...facts, code: name };
}

/** The whole entry for a code findError knows, loaded from its own module. */
export async function loadError(code: string): Promise<ErrorEntry> {
	const found = known(wanted(code));
	if (!found) throw new Error(`no error entry for ${code}`);
	return (await found.load()).entry;
}
