import type { ReviewScope } from './review.ts';

// Which comparison each thread was left on, kept by this browser as T3 does.
export interface PickedComparisons {
	readonly scopes: Readonly<Record<string, ReviewScope>>;
	readonly baseRefs: Readonly<Record<string, string>>;
	/** What a thread without its own pick opens on. */
	readonly usual: ReviewScope;
}

const KEY = 'agent-chat:picked-comparisons';
const NOTHING: PickedComparisons = { scopes: {}, baseRefs: {}, usual: 'branch' };

export function parsePicked(text: string | null): PickedComparisons {
	try {
		const value = JSON.parse(text ?? 'null') as Partial<PickedComparisons> | null;
		return { scopes: value?.scopes ?? {}, baseRefs: value?.baseRefs ?? {}, usual: value?.usual ?? 'branch' };
	} catch {
		return NOTHING;
	}
}

export function withPick(before: PickedComparisons, threadId: string, scope: ReviewScope, baseRef: string): PickedComparisons {
	const isUsual = scope === 'latest' || scope === 'branch' || scope === 'unstaged';
	return {
		scopes: { ...before.scopes, [threadId]: scope },
		baseRefs: { ...before.baseRefs, [threadId]: baseRef },
		usual: isUsual ? scope : before.usual,
	};
}

function read(): PickedComparisons {
	try {
		return parsePicked(localStorage.getItem(KEY));
	} catch {
		return NOTHING;
	}
}

export function pickedFor(threadId: string): { readonly scope: ReviewScope; readonly baseRef: string } {
	const picked = read();
	return { scope: picked.scopes[threadId] ?? picked.usual, baseRef: picked.baseRefs[threadId] ?? '' };
}

/** Reads what is there first, because another window may have picked for its own thread. */
export function savePick(threadId: string, scope: ReviewScope, baseRef: string): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(withPick(read(), threadId, scope, baseRef)));
	} catch {
		// A browser that refuses storage keeps the pick for this visit only.
	}
}
