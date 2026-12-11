/**
 * What reaching code reads of the place it runs in, beyond its arguments and ECMAScript's own built-ins:
 * `page` (the document, the window, and any other host global), `gpu`, `clock`, `random`, `network`, `worker`,
 * `locale`, `memory` (weak references and finalizers), `code` (source text run as code), `console`, and `node`
 * (globals only Node has, such as `process` and `require`).
 */
export type HostReadKind =
	| 'page'
	| 'gpu'
	| 'clock'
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
};

export type CallReachUnit = {
	readonly kind: 'module' | 'function' | 'class';
	readonly name: string;
	readonly offset: number;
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
	readonly unfollowable: ReadonlyArray<CallReachUnfollowable>;
	/** For a class: the class it extends. */
	readonly superClass?: CallReachTarget;
};

/** A function stored under a property name: it can run once its owner exists (a class constructed, a unit run). */
export type CallReachMember = {
	readonly name: string;
	readonly unit: number;
	readonly owner: { readonly class: number } | { readonly unit: number };
	readonly accessor?: true;
};

/** How the code around an `import()` uses the module it loads. */
export type DynamicImportUse = {
	/** The code waits for the module: `await import()`, `.then` on it, or `Promise.all` over it, awaited. */
	readonly awaited?: true;
	/** Exports it reads from the loaded module; absent when the module object is handed on and any may be read. */
	readonly reads?: ReadonlyArray<string>;
	/** Exports whose own value the code waits for, such as a promise the module exports. */
	readonly awaitedReads?: ReadonlyArray<string>;
};

export type ModuleImport = {
	readonly specifier: string;
	readonly dynamic?: true;
	readonly unit?: number;
	/** For a dynamic import: where the `import()` is, and how its result is used. */
	readonly offset?: number;
	readonly use?: DynamicImportUse;
};

/** One module's call-reach facts, read from its own source: what callers link across the module graph. */
export type ModuleCallReach = {
	readonly units: ReadonlyArray<CallReachUnit>;
	/** Static and literal dynamic imports, type-only ones left out; a dynamic import runs only when its unit runs. */
	readonly imports: ReadonlyArray<ModuleImport>;
	readonly exports: Readonly<Record<string, CallReachTarget>>;
	/** `export * from` modules, by import index. */
	readonly starExports: ReadonlyArray<number>;
	readonly members: ReadonlyArray<CallReachMember>;
	/** The source did not parse: nothing it does can be followed. */
	readonly unparsed?: true;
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
	readonly hostReads: ReadonlyArray<
		CallReachSite<CallReachHostRead & { readonly atImport: boolean }>
	>;
	readonly moduleWrites: ReadonlyArray<CallReachSite<CallReachModuleWrite>>;
	/** Every literal `import()` the reached code runs, with the module it loads (null when it does not resolve). */
	readonly dynamicImports: ReadonlyArray<CallReachSite<CallReachDynamicImport>>;
	readonly engineMath: number;
	/** Everything the walk could not follow: when any is present the reach is incomplete. */
	readonly unfollowable: ReadonlyArray<
		CallReachSite<{
			readonly reason: LinkUnfollowableReason;
			readonly detail?: string;
			readonly offset: number;
		}>
	>;
};

export type CallReachDynamicImport = DynamicImportUse & {
	readonly specifier: string;
	readonly target: string | null;
	readonly offset: number;
};

export type CallReachOptions = {
	/** `boundary` records each `import()` the reached code runs without following into the module it loads. */
	readonly dynamicImports?: 'follow' | 'boundary';
};

export type CallReachGraph = {
	/** The module's facts; undefined when the module cannot be read. */
	readonly moduleReach: (moduleId: string) => ModuleCallReach | undefined;
	/** The module an import resolves to; null when it does not resolve. */
	readonly resolve: (specifier: string, importer: string) => string | null;
};
