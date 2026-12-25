/** The runtime parts a client build ships only when its app needs them, each behind the constant that folds it away. */
export const RUNTIME_PARTS = {
	joinedRepeatKeys: '__MARKLESS_JOINED_KEYS__',
	nestedRowCollections: '__MARKLESS_ROW_COLLECTIONS__',
	rowBehaviors: '__MARKLESS_ROW_BEHAVIORS__',
	freshSharedSeeds: '__MARKLESS_FRESH_SHARED_SEEDS__',
	unbuiltRows: '__MARKLESS_UNBUILT_ROWS__',
	armWidgets: '__MARKLESS_ARM_WIDGETS__',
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

/**
 * Holds the runtime modules that read a part's constant until every other module of the graph is parsed, then decides
 * the parts once. A guess it had to make early is safe: the build compares it with the finished graph's facts.
 * Nothing may leave a held module waiting, so a decision that fails is told to `failed` and ships no part.
 */
export function createRuntimePartsGate(
	decide: () => RuntimeParts,
	failed: (error: unknown) => void,
) {
	const parsed = new Set<string>();
	const pending = new Set<string>();
	const held = new Set<string>();
	const askedExternal = new Set<string>();
	let entriesKnown: Promise<void> | undefined;
	let entriesPending = true;
	let decided: RuntimeParts | undefined;
	let news = 0;
	let compiling = 0;
	let watch: ReturnType<typeof setInterval> | undefined;
	let open!: (parts: RuntimeParts) => void;
	const parts = new Promise<RuntimeParts>((resolve) => (open = resolve));

	const settle = () => {
		if (decided) return;
		clearInterval(watch);
		try {
			decided = decide();
		} catch (error) {
			decided = NO_RUNTIME_PARTS;
			failed(error);
		} finally {
			open(decided ?? NO_RUNTIME_PARTS);
		}
	};
	const expect = (id: string) => {
		if (!parsed.has(id) && !held.has(id)) pending.add(id);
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
	const watchForQuiet = () => {
		let seen = news;
		let quiet = 0;
		watch ??= setInterval(() => {
			quiet = news === seen ? quiet + 1 : 0;
			seen = news;
			if (quiet >= (compiling > 0 ? QUIET_CHECKS_COMPILING : QUIET_CHECKS)) settle();
		}, QUIET_CHECK_MS);
	};
	const check = (resolve: Resolve) => {
		if (decided || held.size === 0 || entriesPending) return;
		if (pending.size === 0) return settle();
		if (pending.size <= EXTERNAL_CHECK_LIMIT) dropExternals(resolve);
	};

	return {
		expect,
		decided: () => decided,
		settle,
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
			if (!decided) watchForQuiet();
			check(resolve);
			return await parts;
		},
	};
}

export type RuntimePartsGate = ReturnType<typeof createRuntimePartsGate>;
