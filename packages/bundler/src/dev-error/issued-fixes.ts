// The dev server's record of the fixes it offered; the transform imports it, so it never touches the disk.
import { createHash, randomUUID } from 'node:crypto';
import type { SourceEdit } from './compile-payload.ts';

export const MARKLESS_DEV_FIX_APPLY_EVENT = 'markless:dev-fix-apply';
export const MARKLESS_DEV_FIX_RESULT_EVENT = 'markless:dev-fix-result';

export type IssuedFix = {
	readonly filename: string;
	readonly sourceHash: string;
	readonly edits: ReadonlyArray<SourceEdit>;
};

// Each diagnosis of a file mints new ids; old ones stay valid only while the file is unchanged.
const MOST_ISSUED = 200;
const issued = new Map<string, IssuedFix>();

export function contentHash(source: string): string {
	return createHash('sha256').update(source).digest('hex');
}

/** Records edits the compiler produced against `source`, returning the id the browser may send back. */
export function issueFix(
	filename: string,
	source: string,
	edits: ReadonlyArray<SourceEdit>,
): string {
	const id = randomUUID();
	issued.set(id, { filename, sourceHash: contentHash(source), edits });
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
