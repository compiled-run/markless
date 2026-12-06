// The dev server's record of offered fixes; the docs bundle the transform for the browser, so no Node imports.
import type { SourceEdit } from './compile-payload.ts';

export const MARKLESS_DEV_FIX_APPLY_EVENT = 'markless:dev-fix-apply';
export const MARKLESS_DEV_FIX_RESULT_EVENT = 'markless:dev-fix-result';

export type IssuedFix = {
	readonly filename: string;
	readonly source: string;
	readonly edits: ReadonlyArray<SourceEdit>;
};

// Each diagnosis of a file mints new ids; old ones stay valid only while the file is unchanged.
const MOST_ISSUED = 200;
const issued = new Map<string, IssuedFix>();

/** Records edits the compiler produced against `source`, returning the id the browser may send back. */
export function issueFix(
	filename: string,
	source: string,
	edits: ReadonlyArray<SourceEdit>,
): string {
	const id = globalThis.crypto.randomUUID();
	issued.set(id, { filename, source, edits });
	for (const oldest of issued.keys()) {
		if (issued.size <= MOST_ISSUED) break;
		issued.delete(oldest);
	}
	return id;
}

export function issuedFix(id: unknown): IssuedFix | undefined {
	return typeof id === 'string' ? issued.get(id) : undefined;
}

export function forgetIssuedFix(id: string): void {
	issued.delete(id);
}
