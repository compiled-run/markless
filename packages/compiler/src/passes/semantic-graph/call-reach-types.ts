import type { HeldValueUse } from './held-uses.ts';

/**
 * What reaching code reads of the place it runs in, beyond its arguments and ECMAScript's own built-ins:
 * `page` (the document, the window, and any other host global), `gpu`, `clock`, `timer` (work scheduled for later:
 * `setTimeout`, `requestAnimationFrame`, ...), `random`, `network`, `worker`,
 * `locale`, `memory` (weak references and finalizers), `code` (source text run as code), `console`, and `node`
 * (globals only Node has, such as `process` and `require`).
 */
export type HostReadKind =
	| 'page'
	| 'gpu'
	| 'clock'
	| 'timer'
	| 'random'
	| 'network'
	| 'worker'
	| 'locale'
	| 'memory'
	| 'code'
	| 'console'
	| 'node';

export type CallReachHostRead = {
	readonly kind: HostReadKind;
	/** The global as read, with the property it reads when there is one (`Math.random`, `location.search`). */
	readonly name: string;
	readonly offset: number;
	/** The read runs only where this global exists (`typeof document !== 'undefined' ? ... : ...`). */
	readonly onlyWhere?: string;
};

export type UnfollowableReason =
	| 'code-from-text'
	| 'with'
	| 'proxy'
	| 'reflection'
	| 'property-descriptor'
	| 'dynamic-import'
	| 'commonjs-exports'
	| 'import-meta';

/** Code whose effect the analysis cannot follow: the reach that holds it is incomplete, never guessed. */
export type CallReachUnfollowable = {
	readonly reason: UnfollowableReason;
	readonly offset: number;
};

/** A write to a value that outlives the call: a module variable, or a property or method of one. */
export type CallReachModuleWrite = {
	readonly name: string;
	readonly how: 'assign' | 'property' | 'method-call';
	readonly offset: number;
	/** For a value a function keeps between calls: where it is declared. */
	readonly closure?: number;
	/** For a method called on an import: the function at this path of the export, which may be one its literal holds. */
	readonly through?: { readonly import: number; readonly name: string; readonly path: ReadonlyArray<string>; readonly exact: boolean };
};

/** A read of one of the module's own values (not an import) by a function or class. */
export type CallReachModuleRead = {
	readonly name: string;
	readonly offset: number;
	/** For a value a function keeps between calls (declared in a function around the reader): where it is declared. */
	readonly closure?: number;
};

/** A unit of this module, or an export of the module an import names (`*` for the whole namespace). */
export type CallReachTarget =
	| { readonly unit: number }
	| { readonly import: number; readonly name: string };

export type CallReachUse = {
	readonly target: CallReachTarget;
	/** `call` runs it, `construct` makes an instance, `member` reads a static member of it, `escape` hands it on. */
	readonly how: 'call' | 'construct' | 'member' | 'escape';
	readonly member?: string;
	/** For a function handed on: the function returns it, so this run does not call it. */
	readonly returned?: true;
	/** For a function handed on: a built-in runs it once per element, as a loop of the unit records. */
	readonly perElement?: true;
};

export type CallReachUnit = {
	readonly kind: 'module' | 'function' | 'class';
	readonly name: string;
	readonly offset: number;
	readonly end: number;
	readonly hostReads: ReadonlyArray<CallReachHostRead>;
	/** Calls to `Math` functions whose last bits ECMAScript leaves to each engine (`sin`, `exp`, `pow`, ...), and `**`. */
	readonly engineMath: number;
	readonly uses: ReadonlyArray<CallReachUse>;
	/** Property names it reads, writes or calls; a method or accessor of that name may run. */
	readonly members: ReadonlyArray<string>;
	/** It reads or calls a property whose name is computed, so any method or accessor may run. */
	readonly anyMember?: true;
	/** It reads or calls a property by a computed number, so a method or accessor named by a number may run. */
	readonly indexMember?: true;
	readonly moduleWrites: ReadonlyArray<CallReachModuleWrite>;
	readonly moduleReads: ReadonlyArray<CallReachModuleRead>;
	readonly unfollowable: ReadonlyArray<CallReachUnfollowable>;
	/** For a class: the class it extends. */
	readonly superClass?: CallReachTarget;
	/** The work one run of it does outside the functions it calls: see `CallReachWork`. */
	readonly work: CallReachWork;
};

/** A function stored under a property name: it can run once its owner exists (a class constructed, a unit run). */
export type CallReachMember = {
	readonly name: string;
	readonly unit: number;
	readonly owner: { readonly class: number } | { readonly unit: number };
	readonly accessor?: true;
};

/**
 * Where a build-time run counts one unit of work, as source offsets: `at` is a statement position inside a function
 * body, after its directives; a `statement` site is a loop body written without braces; an `expression` site is an
 * arrow's expression body, or an object, array or `new` expression (with any type assertion around it).
 */
export type CallReachWorkSite =
	| { readonly at: number }
	| { readonly start: number; readonly end: number; readonly statement?: true };

/**
 * A number a loop's trip count is made of: written in the code, a number argument of the function (by position), the
 * length of a list argument, or how many arguments a rest parameter from that position gets.
 */
export type CallReachTripValue =
	| { readonly number: number }
	| { readonly param: number }
	| { readonly length: number }
	| { readonly rest: number };

/**
 * How many times a loop's body runs, when the code states it: `for (let i = from; i < to; i += step)` with a counter
 * nothing else assigns, or `for (const x of list)` over a list of known length.
 */
export type CallReachLoopTrips =
	| {
			readonly from: CallReachTripValue;
			readonly to: CallReachTripValue;
			readonly step: CallReachTripValue;
			readonly inclusive: boolean;
			readonly down: boolean;
	  }
	| { readonly over: CallReachTripValue };

/**
 * Work sites and calls (`f()`, `new C()`, tagged templates) one run of a function passes outside its loops, and each
 * loop: its trip count when the code states it (null when not), the work of one trip, and, for a callback a built-in
 * runs once per element (`list.map((x) => ...)`), the function it runs.
 */
export type CallReachWork = {
	readonly sites: number;
	readonly calls: number;
	readonly loops?: ReadonlyArray<{
		readonly trips: CallReachLoopTrips | null;
		readonly work: CallReachWork;
		readonly callback?: number;
	}>;
};

/**
 * A value written out as a literal: `0` a primitive, `'f'` a function that cannot reach its holder through `this` (an
 * arrow, or a function that never reads `this`), `'r'` a regular expression without the `g` or `y` flag (its `test`
 * and `exec` never write its `lastIndex`), otherwise an object or array by its own keys (an array's `length`
 * included); `'?'` a value code made while the module loaded, whose shape is not read. `null` when code at the module's top level writes into it, so what it holds once loaded is not the literal.
 */
export type PlainShape = 0 | 'f' | 'r' | '?' | { readonly [key: string]: PlainShape };

/** A use of an imported value that may write into it, hand it on, or call a function stored in it. */
export type CallReachImportUse = HeldValueUse & {
	readonly import: number;
	/** The export used; `*` when a namespace object itself is handed on. */
	readonly name: string;
};

/** One module's call-reach facts, read from its own source: what callers link across the module graph. */
export type ModuleCallReach = {
	readonly units: ReadonlyArray<CallReachUnit>;
	/**
	 * Module values that can change after the module loads: a function or class assigns them, writes through them or
	 * calls a method on them, or code hands an object among them on to other code.
	 */
	readonly changing: ReadonlyArray<string>;
	/** Export names whose value is among `changing`. */
	readonly changingExports: ReadonlyArray<string>;
	/**
	 * Exports holding a literal (see `PlainShape`) the module itself never writes into after it loads nor hands on:
	 * they change only if an importer does, which the whole app's uses (`importUses`) decide. By local name.
	 */
	readonly plainExports?: Readonly<
		Record<string, { readonly local: string; readonly shape: PlainShape | null; readonly shaped?: true }>
	>;
	/**
	 * Module values computed while the module loads from other module values (`const N = TABLE.size + 1`), by local
	 * name: each is fixed after load only while the values it read are, its own module's by local name, imports by export.
	 */
	readonly fixedFrom?: Readonly<
		Record<
			string,
			ReadonlyArray<
				({ readonly local: string } | { readonly import: number; readonly name: string }) & {
					/** It holds this value, whose own uses were judged from its literal: a write into it while modules load undoes that. */
					readonly shaped?: true;
					/** It holds the value inside it, under some key: a write that only sets its own keys does not reach the value. */
					readonly inside?: true;
					/** It holds the value, rather than the value being computed from it. */
					readonly held?: true;
				}
			>
		>
	>;
	/** Literals of the module handed to imported functions, by local name: they change if those functions change them. */
	readonly plainPasses?: Readonly<
		Record<string, { readonly shape: PlainShape | null; readonly uses: ReadonlyArray<HeldValueUse>; readonly shaped?: true }>
	>;
	/** For each exported function, what it does with each value it is handed (see `HeldUsesAnalysis.parameterUses`). */
	readonly parameterUses?: Readonly<Record<string, ReadonlyArray<ReadonlyArray<HeldValueUse> | null>>>;
	/** How the module uses what it imports, where that may write into it, hand it on or call into it. */
	readonly importUses?: ReadonlyArray<CallReachImportUse>;
	/** Where the module reaches modules no specifier names (`import(name)`, `import.meta.glob`, `require`). */
	readonly opaqueImports?: ReadonlyArray<number>;
	/** The modules the Web Workers it starts load, by specifier: each runs as its own entry. */
	readonly workerStarts?: ReadonlyArray<string>;
	/** Function bodies entered, loop iterations and objects made, in source order, outer sites before inner ones. */
	readonly workSites: ReadonlyArray<CallReachWorkSite>;
	/** Static and literal dynamic imports, type-only ones left out; a dynamic import runs only when its unit runs. */
	readonly imports: ReadonlyArray<{
		readonly specifier: string;
		readonly dynamic?: true;
		readonly unit?: number;
	}>;
	readonly exports: Readonly<Record<string, CallReachTarget>>;
	/** `export * from` modules, by import index. */
	readonly starExports: ReadonlyArray<number>;
	readonly members: ReadonlyArray<CallReachMember>;
	/** The source did not parse: nothing it does can be followed. */
	readonly unparsed?: true;
	/** A data module (`.json`): importing it runs nothing and hands every importer the same object. */
	readonly data?: true;
};

export type CallReachStep = {
	readonly module: string;
	readonly name: string;
	readonly offset: number;
};

/** Where a reached read or write sits: the module and offset, and the chain of units from the call that reached it. */
export type CallReachSite<T> = T & {
	readonly module: string;
	readonly via: ReadonlyArray<CallReachStep>;
};

export type LinkUnfollowableReason =
	| UnfollowableReason
	| 'unresolved-import'
	| 'unparsed-module'
	| 'missing-export';

export type CallReachResult = {
	/** Every module the call's import graph evaluates, in the order they were reached. */
	readonly modules: ReadonlyArray<string>;
	readonly unitsReached: number;
	/**
	 * Modules the reached modules import that their other code uses too (a top level, or a function the call does not
	 * reach): storing the call's result leaves them in the bundle.
	 */
	readonly sharedImports: ReadonlyArray<string>;
	readonly hostReads: ReadonlyArray<
		CallReachSite<CallReachHostRead & { readonly atImport: boolean }>
	>;
	readonly moduleWrites: ReadonlyArray<CallReachSite<CallReachModuleWrite>>;
	/** Reads by reached functions of module values that can change after their module loads. */
	readonly changingReads: ReadonlyArray<CallReachSite<CallReachModuleRead & { readonly writer?: ExportWriter }>>;
	readonly engineMath: number;
	/**
	 * The most units of work (see `CallReachWorkSite`) one call can count, when its reach has no loop, no recursion,
	 * no function handed to other code and no member that runs without a call; null when it has any of them.
	 */
	readonly workBound: number | null;
	/** Everything the walk could not follow: when any is present the reach is incomplete. */
	readonly unfollowable: ReadonlyArray<
		CallReachSite<{
			readonly reason: LinkUnfollowableReason;
			readonly detail?: string;
			readonly offset: number;
		}>
	>;
};

/**
 * Where some module of the app may write into an export, or hands it to code that may. When no module does after it
 * loads: `atLoad`, the writes made while modules load, and `heldBy`, the module values it was stored into then.
 */
export type ExportWriter = {
	readonly module: string;
	readonly offset: number;
	readonly how: HeldValueUse['how'] | 'opaque-import' | 'dependency' | 'load-outside' | 'load-order';
	readonly atLoad?: ReadonlyArray<{ readonly module: string; readonly offset: number; readonly key?: true }>;
	readonly heldBy?: ReadonlyArray<{ readonly module: string; readonly local: string }>;
};

export type CallReachGraph = {
	/** The module's facts; undefined when the module cannot be read. */
	readonly moduleReach: (moduleId: string) => ModuleCallReach | undefined;
	/** The module an import resolves to; null when it does not resolve. */
	readonly resolve: (specifier: string, importer: string) => string | null;
	/**
	 * From the whole app's import uses: where some module may write into this export of a literal, or null when none
	 * does. Without it every exported object counts as changeable, and a data module as never changed.
	 */
	readonly exportWriter?: (moduleId: string, exportName: string) => ExportWriter | null;
};
