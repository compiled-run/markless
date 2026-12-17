import type { LoadedAnswer } from '../../../../web/src/render-loaded-answers.ts';

/** A loaded value's answer and the names its load read, the same for every viewer of one page address. */
export type SameAnswer = { readonly snapshot: LoadedAnswer['snapshot']; readonly names: ReadonlySet<string> };

// The values of each page file that read nothing of the visitor, as the page's graph showed them.
const sameByFile = new Map<string, Set<string>>();
// One version's answers by address and value; a signal starts a new version, so nothing is kept past it.
let kept: { readonly version: string; readonly answers: Map<string, Promise<SameAnswer | undefined>> } | undefined;
const KEPT_MAX = 4_000;

function answersAt(version: string): Map<string, Promise<SameAnswer | undefined>> {
	if (kept?.version !== version) kept = { version, answers: new Map() };
	return kept.answers;
}

/** Remembers which of a page file's values read nothing of the visitor. */
export function learnSameValues(file: string, same: Iterable<string>, shown: Iterable<string>): void {
	const known = sameByFile.get(file) ?? new Set<string>();
	const alike = new Set(same);
	for (const key of shown) {
		if (alike.has(key)) known.add(key);
		else known.delete(key);
	}
	sameByFile.set(file, known);
}

/**
 * The answers of `keys` at `address` for this version when another viewer's ask already ran them, or a call that hands
 * them to every ask waiting meanwhile. Undefined when one of the values can differ per viewer.
 */
export function sameAnswers(
	file: string,
	address: string,
	version: string,
	keys: ReadonlySet<string>,
):
	| { readonly found: Promise<Map<string, SameAnswer> | undefined>; readonly settle?: (answers: Map<string, SameAnswer> | undefined) => void }
	| undefined {
	const same = sameByFile.get(file);
	if (!same || [...keys].some((key) => !same.has(key))) return undefined;
	const answers = answersAt(version);
	const waits = [...keys].map((key) => answers.get(`${address} ${key}`));
	if (waits.every(Boolean))
		return {
			found: Promise.all(waits).then((settled) =>
				settled.every(Boolean) ? new Map([...keys].map((key, at) => [key, settled[at]!])) : undefined,
			),
		};
	if (answers.size >= KEPT_MAX) answers.clear();
	let settle!: (found: Map<string, SameAnswer> | undefined) => void;
	const running = new Promise<Map<string, SameAnswer> | undefined>((done) => (settle = done));
	for (const key of keys)
		if (!answers.has(`${address} ${key}`)) answers.set(`${address} ${key}`, running.then((found) => found?.get(key)));
	return { found: Promise.resolve(undefined), settle };
}
