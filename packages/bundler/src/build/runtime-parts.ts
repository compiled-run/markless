/** The runtime parts a client build ships only when its app needs them, each behind the constant that folds it away. */
export const RUNTIME_PARTS = {
	joinedRepeatKeys: '__MARKLESS_JOINED_KEYS__',
	nestedRowCollections: '__MARKLESS_ROW_COLLECTIONS__',
	rowPropValues: '__MARKLESS_ROW_PROP_VALUES__',
	relayedCallbacks: '__MARKLESS_RELAYED_CALLBACKS__',
	rowBehaviors: '__MARKLESS_ROW_BEHAVIORS__',
	rowHandles: '__MARKLESS_ROW_HANDLES__',
	freshSharedSeeds: '__MARKLESS_FRESH_SHARED_SEEDS__',
	unbuiltRows: '__MARKLESS_UNBUILT_ROWS__',
	armWidgets: '__MARKLESS_ARM_WIDGETS__',
	blockCancels: '__MARKLESS_BLOCK_CANCELS__',
	closedRowLists: '__MARKLESS_CLOSED_ROW_LISTS__',
	widgets: '__MARKLESS_WIDGETS__',
	lateSpreads: '__MARKLESS_LATE_SPREADS__',
	elementProperties: '__MARKLESS_ELEMENT_PROPERTIES__',
} as const;

export type RuntimePart = keyof typeof RUNTIME_PARTS;
export type RuntimeParts = Readonly<Record<RuntimePart, boolean>>;

export const runtimePartNames = Object.keys(RUNTIME_PARTS) as RuntimePart[];

export const NO_RUNTIME_PARTS = Object.fromEntries(
	runtimePartNames.map((part) => [part, false]),
) as RuntimeParts;

export function runtimePartDefines(ships: (part: RuntimePart) => boolean): Record<string, string> {
	return Object.fromEntries(
		runtimePartNames.map((part) => [RUNTIME_PARTS[part], String(ships(part))]),
	);
}

const UNDECIDED_CODE = 'marklessUndecidedCode';

/** Module meta that keeps the code a runtime module had before its parts were decided. */
export const undecidedCodeMeta = (code: string) => ({ [UNDECIDED_CODE]: code });

/** A module's code as the pack planner weighs and hashes it: which parts an app ships never moves a chunk border. */
export function plannedCode(info: { readonly code?: string | null; readonly meta?: unknown }) {
	const undecided = (info.meta as { readonly [UNDECIDED_CODE]?: string } | undefined)?.[UNDECIDED_CODE];
	return undecided ?? info.code;
}

type ParsedModule = {
	readonly id: string;
	readonly importedIds: readonly string[];
	readonly dynamicallyImportedIds: readonly string[];
};
type Resolve = (id: string) => Promise<{ readonly id: string; readonly external?: unknown } | null>;

// Rolldown reports a module that fails to parse only once no hook waits, so a graph this long without news settles.
const QUIET_CHECK_MS = 500;
const QUIET_CHECKS = 4;
// A compile in progress is news to come, but nothing may hold a build for good.
const QUIET_CHECKS_COMPILING = 40;
// Few enough ids to ask the resolver whether each is external, which the module graph does not say.
const EXTERNAL_CHECK_LIMIT = 8;

const deferred = <T>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => ((resolve = yes), (reject = no)));
	// A build that already failed leaves nobody waiting.
	promise.catch(() => {});
	return { promise, resolve, reject };
};

/**
 * Holds the modules whose code depends on the whole graph until every other module of it is parsed. The components some
 * caller decides go first, and may add modules; then the runtime modules that read a part's constant, once. A guess it
 * had to make early is safe: the build compares it with the finished graph's facts.
 * Nothing may leave a held module waiting, so a decision that fails is told to `failed` and ships no part.
 */
export function createClientGraphGate(
	decide: () => RuntimeParts,
	/** Compiles again the delayed modules a caller decides otherwise; `busy` when compiles were still running. */
	relink: (busy: boolean) => Promise<void>,
	failed: (error: unknown) => void,
) {
	const parsed = new Set<string>();
	const pending = new Set<string>();
	const held = new Set<string>();
	const delayed = new Set<string>();
	const last = new Set<string>();
	const lastRound = deferred<void>();
	let lastReleased = false;
	const published = new Map<string, ReturnType<typeof deferred<void>>>();
	const askedExternal = new Set<string>();
	let round = deferred<void>();
	let relinking = false;
	let gaveUp = false;
	let closed = false;
	let entriesKnown: Promise<void> | undefined;
	let entriesPending = true;
	let decided: RuntimeParts | undefined;
	let news = 0;
	let compiling = 0;
	let watch: ReturnType<typeof setInterval> | undefined;
	const parts = deferred<RuntimeParts>();

	const settle = () => {
		if (decided) return;
		try {
			decided = decide();
		} catch (error) {
			decided = NO_RUNTIME_PARTS;
			failed(error);
		} finally {
			parts.resolve(decided ?? NO_RUNTIME_PARTS);
		}
	};
	/** Names a module the graph will parse. */
	const expect = (id: string) => {
		if (!parsed.has(id) && !held.has(id) && !delayed.has(id) && !last.has(id)) pending.add(id);
	};
	const waiting = () => delayed.size > 0 || last.size > 0 || (held.size > 0 && !decided);
	const publication = (id: string) => {
		const known = published.get(id) ?? deferred<void>();
		published.set(id, known);
		return known;
	};
	const release = async (resolve: Resolve) => {
		relinking = true;
		const ids = [...delayed];
		const released = round;
		round = deferred();
		try {
			await relink(compiling > 0);
			released.resolve();
		} catch (error) {
			released.reject(error);
		}
		for (const id of ids) {
			delayed.delete(id);
			expect(id);
		}
		relinking = false;
		news++;
		check(resolve);
	};
	const proceed = (resolve: Resolve) => {
		if (delayed.size > 0) return void release(resolve);
		if (last.size === 0) return settle();
		lastReleased = true;
		const ids = [...last];
		last.clear();
		ids.forEach(expect);
		lastRound.resolve();
	};
	const dropExternals = (resolve: Resolve) => {
		for (const id of pending) {
			if (askedExternal.has(id)) continue;
			askedExternal.add(id);
			void resolve(id).then(
				(resolved) => {
					if (resolved?.external && pending.delete(id)) check(resolve);
				},
				() => {},
			);
		}
	};
	// Counted in ticks, not by the clock: a thread kept busy for seconds spends one tick, not all of them.
	const watchForQuiet = (resolve: Resolve) => {
		if (closed) return;
		let seen = news;
		let quiet = 0;
		watch ??= setInterval(() => {
			if (!waiting()) {
				clearInterval(watch);
				watch = undefined;
				return;
			}
			if (relinking) return;
			quiet = news === seen ? quiet + 1 : 0;
			seen = news;
			if (quiet >= (compiling > 0 ? QUIET_CHECKS_COMPILING : QUIET_CHECKS)) {
				quiet = 0;
				proceed(resolve);
			}
		}, QUIET_CHECK_MS);
	};
	const check = (resolve: Resolve) => {
		if (closed || entriesPending || relinking || !waiting()) return;
		if (pending.size === 0) return proceed(resolve);
		if (pending.size <= EXTERNAL_CHECK_LIMIT) dropExternals(resolve);
	};

	/** Lets everything go once the build is over, a failed one included. */
	const close = () => {
		closed = true;
		clearInterval(watch);
		settle();
		round.resolve();
		lastRound.resolve();
	};

	/** Lets everything go once the build is sure to fail: its error shows only once nothing waits. Half an app decides no parts. */
	const fail = () => {
		gaveUp = true;
		if (!decided) parts.resolve((decided = NO_RUNTIME_PARTS));
		close();
	};

	return {
		expect,
		decided: () => decided,
		settle,
		close,
		fail,
		/** Whether the build was taken for failed; one that succeeds after all was decided from half an app. */
		gaveUp: () => gaveUp,
		/** Entries are named before they are resolved, so nothing is settled until each has its module id. */
		enter(entries: readonly string[], resolve: Resolve) {
			entriesKnown ??= Promise.all(entries.map((entry) => resolve(entry).catch(() => null))).then(
				(resolved) => {
					for (const entry of resolved) if (entry && !entry.external) expect(entry.id);
					entriesPending = false;
					check(resolve);
				},
			);
		},
		async compile<T>(run: () => Promise<T>): Promise<T> {
			compiling++;
			try {
				return await run();
			} catch (error) {
				fail();
				throw error;
			} finally {
				compiling--;
				news++;
			}
		},
		parsed(module: ParsedModule, resolve: Resolve) {
			news++;
			parsed.add(module.id);
			pending.delete(module.id);
			for (const id of module.importedIds) expect(id);
			for (const id of module.dynamicallyImportedIds) expect(id);
			check(resolve);
		},
		async hold(id: string, resolve: Resolve): Promise<RuntimeParts> {
			held.add(id);
			pending.delete(id);
			watchForQuiet(resolve);
			check(resolve);
			return await parts.promise;
		},
		/** Waits, with the module's code not yet handed to the graph, until its callers are compiled. */
		async delay(id: string, resolve: Resolve, options: { readonly compiled: boolean }): Promise<void> {
			const released = round;
			delayed.add(id);
			pending.delete(id);
			publication(id).resolve();
			if (options.compiled) compiling--;
			news++;
			watchForQuiet(resolve);
			check(resolve);
			try {
				await released.promise;
			} finally {
				if (options.compiled) compiling++;
			}
		},
		/** Waits until no module but these and the runtime's is left to parse. Only the first such wait holds anything. */
		async afterCallers(id: string, resolve: Resolve): Promise<void> {
			if (lastReleased || closed) return;
			last.add(id);
			pending.delete(id);
			news++;
			watchForQuiet(resolve);
			check(resolve);
			await lastRound.promise;
		},
		/** Settles once a delayed module's first compile is registered, although the graph has no code of it yet. */
		published: (id: string) => publication(id).promise,
	};
}

export type ClientGraphGate = ReturnType<typeof createClientGraphGate>;
