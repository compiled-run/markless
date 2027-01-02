/** @deprecated A computed is typed as its value, or as what its promise resolves to. */
export type AsyncComputedValue<T> = T extends Promise<infer Value> ? Awaited<Value> : T;

/**
 * What `element<T>()` gives a handler: the element itself when `T` is one element type, which the
 * compiler holds to being on the page whenever its component is; `T | undefined` when written so;
 * an ordered `E[]` when `T` is an array, empty before anything renders and never undefined.
 */
export type ElementHandle<T extends Element | readonly Element[] | undefined = Element> =
	T extends readonly (infer E extends Element)[] ? E[] : T;

/**
 * - `'app'` (the default): one copy per request on the server and per document in the browser, kept across in-place navigation.
 * - `'container'`: one copy per rendered container.
 * - `'subtree'`: one copy for the outermost component that uses it and everything inside it.
 */
export type SharedScope = 'app' | 'container' | 'subtree';

export type SharedOptions = {
	readonly scope: SharedScope;
};

export type FrameworkApiName =
	| 'state'
	| 'computed'
	| 'element'
	| 'shared'
	| 'storage';

export type FrameworkApiRuntimeDiagnostic = {
	readonly code: 'MARKLESS_FRAMEWORK_API_RUNTIME_CALL';
	readonly severity: 'error';
	readonly phase: 'runtime';
	readonly title: 'Framework API executed without compiler output';
	readonly message: string;
	readonly why: string;
	readonly apiName: FrameworkApiName;
	readonly suggestions: ReadonlyArray<{ readonly message: string }>;
	readonly docsUrl: string;
};

export class FrameworkApiRuntimeError extends Error implements FrameworkApiRuntimeDiagnostic {
	readonly code = 'MARKLESS_FRAMEWORK_API_RUNTIME_CALL' as const;
	readonly severity = 'error' as const;
	readonly phase = 'runtime' as const;
	readonly title = 'Framework API executed without compiler output' as const;
	readonly why: string;
	readonly apiName: FrameworkApiName;
	readonly suggestions: ReadonlyArray<{ readonly message: string }>;
	readonly docsUrl = 'https://markless.dev/errors/MARKLESS_FRAMEWORK_API_RUNTIME_CALL';

	constructor(apiName: FrameworkApiName) {
		super(frameworkApiRuntimeMessage(apiName));
		this.name = 'FrameworkApiRuntimeError';
		this.apiName = apiName;
		this.why = `${apiName}() is an markless framework API that must be rewritten by the .tsui compiler before runtime execution.`;
		this.suggestions = [
			{
				message:
					'Import this API from markless inside a .tsui file processed by the compiler. Do not call it from plain runtime JavaScript.',
			},
		];
	}
}

/**
 * A value the page watches: assign to it or change it in place, and whatever reads it updates. Typed `T`; widen it with `state<Todo[]>([])`.
 * Holds plain data (text, numbers, objects, arrays, Map, Set, Date), shown or not. Keep a class instance such as an `AbortController` in a variable of a plain `.ts` module instead.
 */
export function state<T>(initial: T): T {
	return frameworkApi<T>('state', initial);
}

/** @deprecated Destructure `{ signal }` from the argument an async computed's function receives instead. */
export type AsyncComputedRecipe = { readonly signal: AbortSignal };

/**
 * An async value, typed as what the promise resolves to, never a promise. Read it inside `@try`; `@pending` shows before the first answer and `@catch` shows a failed load or a rejected handler inside it.
 * Only the newest run's answer is shown; an older one that lands late is dropped. A save sent from a handler loads it again; one sent before the handler's first `await` also marks its button `aria-busy`, not disabled, until the new answer is shown.
 * Without `async`, `computed(() => ...)` is a value worked out from the state it reads, kept up to date as that state changes.
 */
export function computed<T>(
	fn: (run: {
		/**
		 * Aborts when a newer run starts or this run's answer will no longer be used. Pass it to `fetch`.
		 * Event handlers get no signal: to cancel a save that a newer one replaces, keep an `AbortController` in a plain `.ts` module.
		 */
		signal: AbortSignal;
	}) => Promise<T>,
): Awaited<T>;
/** A value worked out from the state it reads, kept up to date as that state changes. */
export function computed<T>(fn: () => T): T;
export function computed(fn: (run: { signal: AbortSignal }) => unknown): unknown {
	return frameworkApi('computed', fn);
}

/**
 * A handle on one element the markup binds with `el={handle}`. `element<HTMLVideoElement>()` must be
 * bound once, outside any `@if`, `@switch`, `@try` arm or conditionally rendered children, and is
 * read as `clip.play()`. Write `element<HTMLDivElement | undefined>()` for one that may be missing,
 * and `element<HTMLLIElement[]>()` for many.
 */
export function element<T extends Element | Element[] | undefined = Element>(): ElementHandle<T> {
	return frameworkApi<ElementHandle<T>>('element');
}

/**
 * Read the value directly, `cart.items`; the `cart()` call form is still accepted while code moves to the direct form.
 */
export type SharedDefinition<T> = T & (() => T);

/** A value one request, container or rendered widget shares across every component that reads it. */
export function shared<T>(create: () => T, options?: SharedOptions): SharedDefinition<T> {
	return frameworkApi<SharedDefinition<T>>('shared', create, options);
}

// Arity is the discriminator, matching the compiler's rule in
// packages/compiler/src/passes/semantic-graph/collect-storage.ts: two or more
// arguments means an explicit key, and otherwise the sole argument IS the
// fallback and the key is derived from the binding identifier. An optional
// second parameter would type a lone argument as a KEY — the exact inverse — so
// these must stay overloads.
/** A string the browser keeps for the reader, so a reload doesn't reset it. `storage(fallback)` keys it by the variable's name; `storage(key, fallback)` names the key. `fallback` is the starting value. */
export function storage(fallback: string): string;
/** A string the browser keeps for the reader under `key`, so a reload doesn't reset it. `fallback` is the starting value. */
export function storage(key: string, fallback: string): string;
export function storage(...args: [fallback: string] | [key: string, fallback: string]): string {
	return frameworkApi<string>('storage', ...args);
}

/** The type check adds a key for each folder a `package.json` or `tsconfig.json` name leads to. */
export interface MarklessGeneratedFiles {}

/** A folder next to the calling file (`./posts`), or a name from `package.json` `imports` or `tsconfig.json` `paths`. */
export type FilesFolder = keyof MarklessGeneratedFiles | (string & {});

/** One `.md` or `.mdx` file of a folder: the details at the top of the file, its name, and the file itself as a tag, `<Post />`. */
export type FileItem<T extends object> = T & DrawnAsTag<keyof T> & {
	/** The name of the file without its ending. */
	readonly fileName: string;
};

// TypeScript only draws what can be called, and gives that the properties of a function; an item has none of them.
type DrawnAsTag<Details extends PropertyKey> = { (props: {}): void } & {
	readonly [Name in Exclude<'name' | 'length' | 'prototype' | 'arguments' | 'caller', Details>]?: never;
};

/**
 * The `.md` and `.mdx` files directly in a folder of the project, sorted by file name: `files<Post>('./posts')`.
 * `Post` is the type of the details at the top of each file. The build reads the files, so nothing is read while the app runs.
 * Call it in a component, or at the top level of a `.ts` or `.tsui` file to share one list, with the folder written out as text.
 */
export function files<T extends object = never>(
	folder: [T] extends [never]
		? { readonly 'Write the type of the details at the top of each file': "files<Post>('./posts')" }
		: FilesFolder,
): ReadonlyArray<FileItem<NoInfer<T>>> {
	throw new Error(
		`files(${JSON.stringify(folder)}) was not read by the build. Call it in a component, or at the top level of a .ts or .tsui file.`,
	);
}

function frameworkApi<T>(name: string, ..._args: unknown[]): T {
	throw new FrameworkApiRuntimeError(name as FrameworkApiName);
}

function frameworkApiRuntimeMessage(name: FrameworkApiName): string {
	return `markless ${name}() must be compiled from a .tsui file before it can run.`;
}
