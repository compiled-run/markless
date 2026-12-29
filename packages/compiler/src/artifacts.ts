import type { BuildTarget } from '@markless/serializer/native-device';
import type {
	ProtocolEventActionKind,
	ProtocolStatePayload,
	ProtocolViewPayload,
} from '@markless/serializer';
import type { FieldProperty } from '@markless/web/fns/field-properties';
import type {
	ProtocolRepeatKeyParts,
	ProtocolSharedScope,
	RenderedPayloadScripts,
} from '@markless/serializer';
import type { JSXIfExpression } from '@markless/yuku';
import type {
	AssignmentOperator,
	CallExpression,
	Expression,
	JSXExpressionContainer,
	Node,
	Program,
	ProgramStatement,
	SwitchCase,
	UpdateOperator,
} from '@markless/yuku/yuku';
import type { FunctionNode } from './ast/nodes.ts';
import type { CompilerDiagnostic, SourceSpan } from './diagnostics.ts';
import type { WalkState } from './passes/semantic-graph/types.ts';

export type { CompilerDiagnostic, DiagnosticSuggestion, SourceSpan } from './diagnostics.ts';

export type SemanticGraphInput = {
	/** Where the file is on disk: diagnostics and module ownership read it. */
	readonly filename: string;
	/**
	 * The id every minted id is spelled from (shared definition, storage, element
	 * and scope ids, the render-data record): root-relative posix, never the
	 * machine path. Defaults to `filename`.
	 */
	readonly moduleId?: string;
	readonly source: string;
	/** Development: emitted modules say where their authored code was written, for the source maps it serves. */
	readonly authoredPositions?: boolean;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	/**
	 * Build-time values of plain-data `const` exports, by import specifier and
	 * export name. A component prop that reads one (`node={TREE[0]}`) reaches the
	 * browser as that value. The bundler fills this for the specifiers named by
	 * `importedConstants` on this module's props.
	 */
	readonly importedModuleConstants?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
	/** What each imported module's exported functions write below their arguments, by specifier and export name. */
	readonly importedFunctionWrites?: Readonly<Record<string, ModuleFunctionWrites>>;
	readonly artifactChildMaterializations?: Readonly<Record<string, ArtifactChildMaterialization>>;
	readonly additionalFrameworkApiSources?: readonly string[];
	/**
	 * Props that exist only while the component renders on the server. Browser code
	 * (handlers, attach, a computed that resumes, an arm the browser rebuilds) that
	 * reads one is refused, because what browser code reads is serialized into the page.
	 */
	readonly serverOnlyProps?: readonly ServerOnlyProp[];
	/**
	 * Props that hold the page's address (its query and path params) as the host hands them to a page. A server read
	 * whose only browser inputs are these asks the page's own address for its value, since a load of it gives the same.
	 */
	readonly pageAddressProps?: readonly PageAddressProp[];
	/**
	 * Import specifiers of this module whose module reaches server-only code (a Node built-in, a global
	 * only Node has, a server env value or an env file). The bundler fills it from the import graph.
	 */
	readonly serverModuleImports?: readonly string[];
	/**
	 * Set when the bundler checks every caller of a component once the whole graph is known: an async server read that
	 * depends on its component's props then asks the page. `refused` lists the reads some caller breaks, by graph node.
	 */
	readonly childServerReads?: {
		readonly refused: ReadonlyArray<{ readonly graphNodeId: string; readonly reason: string }>;
	};
	/**
	 * Attributes only one kind of element acts on. A component given one must pass
	 * it, through the spread of its props, to such an element, or the build fails:
	 * on any other element nothing would act on it and nothing would say so.
	 */
	readonly elementOnlyAttributes?: readonly ElementOnlyAttribute[];
	/**
	 * The router renders this module's root component as a page, and no module
	 * renders it as a child, so its props never change in the browser.
	 */
	readonly routeRoot?: boolean;
	/** The router renders this module as a page, inside a document that always has a `<title>`. */
	readonly documentTitle?: boolean;
	/**
	 * The exports of this module that plain script code imports (`render(App, ...)`). When none of them is the
	 * component the module would root at, the module roots at the first component exported under one of them.
	 */
	readonly scriptRenderedExports?: readonly string[];
	/**
	 * Props of this module's components that some caller passes a value that changes, by component name, as the
	 * build found across every caller; `true` when the compile cannot know its callers (a dev server). An `@if` such
	 * a prop decides, whose content only running it can produce, renders that content in the browser. Left out when no
	 * build looks, so a list drawn from an exported component's props counts as one that changes.
	 */
	readonly changingProps?: true | Readonly<Record<string, ReadonlyArray<string>>>;
	/**
	 * Collects the facts only native targets read (value expressions and handler bodies as trees). Passed by native
	 * builds alone, so web and browser compiles neither run nor bundle it.
	 */
	readonly nativeFacts?: NativeFactCollectors;
	/** What the build compiles for (`web` by default): `@markless/device` and `platform` fold to its constants. */
	readonly target?: BuildTarget;
	/**
	 * Folds `@markless/device` and `platform` to the target's constants and makes features absent on the web. Passed by
	 * Node builds (the bundler, native builds); the browser's in-page compiler leaves it out and folds nothing.
	 */
	readonly deviceTargetFacts?: DeviceTargetFacts;
	/**
	 * Calls the build ran ahead of time, by the offset each call starts at in `source`: the module whose default
	 * export reads the stored result. Emitted code calls that reader where the authored code made the call.
	 */
	readonly buildResults?: Readonly<Record<string, string>>;
};

/** A call the build ran ahead of time: emitted code calls `localName`, the default import of `specifier`, in its place. */
export type BuildResultCall = {
	readonly start: number;
	readonly end: number;
	/** The authored call, as each emitter sees its text. */
	readonly source: string;
	readonly localName: string;
	readonly specifier: string;
};

/** The target-constant analysis, over the parser's nodes and the analysis walk's state. */
export type DeviceTargetFacts = {
	readonly foldedIfArm: (node: JSXIfExpression, state: WalkState) => number | null | undefined;
	readonly foldedText: (container: JSXExpressionContainer, state: WalkState) => string | undefined;
	readonly componentsAbsentOnTarget: (program: Program, state: WalkState) => ReadonlySet<string>;
	readonly collectWebDeviceAbsence: (
		program: Program,
		state: WalkState,
	) => ReadonlyArray<{ readonly start: number; readonly end: number; readonly text: string }>;
	readonly deviceObjectOf: (init: Node | null, state: WalkState) => string | null;
	readonly collectDeviceObjects: (
		program: Program,
		state: WalkState,
	) => ReadonlyArray<SemanticDeviceObject>;
	/** Whether an assignment target is a field of a device object a component made (`cam.facing`): the device owns it. */
	readonly writesDeviceObject: (target: Node, state: WalkState) => boolean;
	/** Writes the analysis's web device edits into each event handler's code. */
	readonly applyWebDeviceEdits: (
		symbols: ReadonlyArray<PlannedSymbol>,
		semanticGraph: SemanticGraphArtifact,
	) => void;
};

/** A device object a component makes (`const cam = camera()`): owned by that component instance. */
export type SemanticDeviceObject = {
	readonly name: string;
	readonly componentName: string;
	/** The `@markless/device` export that made it: `camera`. */
	readonly device: string;
	/** Where its name is declared, so a read of it resolves to this object. */
	readonly bindingStart: number;
};

/** The collectors a native build passes to the analysis; their nodes are the parser's ESTree nodes. */
export type NativeFactCollectors = {
	readonly expression: (node: Node | null | undefined) => SemanticExpression;
	/** A computed's function as one tree: its block's statements, or its expression body; none without a body. */
	readonly computedValue: (fn: Node) => SemanticExpression | undefined;
	/** What a function can return, read off its syntax. */
	readonly returns: (fn: FunctionNode | undefined) => SemanticValueSet;
	/** A module-level function's parameters and body as one tree. */
	readonly functionBody: (node: FunctionNode) => SemanticModuleFunction['native'];
	/** Each top-level function that is not a component, with the names it is exported by. */
	readonly moduleFunctions: (
		statements: ReadonlyArray<ProgramStatement>,
		functions: ReadonlyMap<string, FunctionNode>,
	) => SemanticModuleFunction[];
	/** Each top-level `const` no statement of the module writes through (`mutated` names those that are written). */
	readonly moduleConstants: (
		statements: ReadonlyArray<ProgramStatement>,
		mutated: ReadonlySet<string>,
		filename: string,
	) => SemanticModuleConstant[];
	/** A `@switch`'s arm tests as `discriminant === test`, null for `@default`. */
	readonly switchArmTests: (
		discriminant: Expression,
		cases: ReadonlyArray<SwitchCase>,
	) => ReadonlyArray<SemanticExpression | null>;
	/** An `@if` chain's arm tests, then null for its `@else` when it has one. */
	readonly ifArmTests: (
		tests: ReadonlyArray<Node>,
		hasElse: boolean,
	) => ReadonlyArray<SemanticExpression | null>;
	/** A callback's parameter names in order; a destructured one is `''`. */
	readonly parameterNames: (node: Node) => ReadonlyArray<string>;
	readonly handlerStatements: (node: Node) => ReadonlyArray<SemanticHandlerStatement> | undefined;
	readonly component: (
		node: FunctionNode,
		isFrameworkCall: (call: CallExpression, api: 'state') => boolean,
	) => SemanticComponentNativeFacts;
};

/** A name a script reads that no declaration in its module gives (`setTimeout`, `document`). */
export type SemanticScriptGlobal = {
	readonly name: string;
	readonly span: SourceSpan;
	/**
	 * How the code reaches it: `typeof` only feature-detects, which the engine answers by itself; `ifPresent` reads it
	 * only past a `typeof name` test that found it defined, so never where it is absent.
	 */
	readonly reach: 'typeof' | 'ifPresent' | 'read';
	/** `window.x`, `globalThis.x`, `self.x`: the property read off the global object. */
	readonly property?: string;
	/** `document.activeElement`: the member this use reads straight off the global, when it reads one by name. */
	readonly member?: string;
	/** A module statement's use inside a function it declares: it runs when that function is called, not as the module loads. */
	readonly deferred?: true;
	/** `new X(…)` with at least one argument, `X` this use (read directly or off the global object). */
	readonly constructedWithArguments?: true;
	/**
	 * A bare read, in dependency code (under `node_modules`), of a global a phone's engine lacks: the script reads a stand-in
	 * that throws a ReferenceError naming the global and this line, and the build warns instead of refusing.
	 */
	readonly standIn?: true;
};

/** A handler's or computed's own JavaScript, as a phone's script engine runs it. Native builds only. */
export type SemanticScriptFunction = {
	/**
	 * A function body that returns the handler (or the computed's function): types erased, the local declarations it uses
	 * first. Each name from the component (state, props, row items) reads as `__s.<name>`, each import as `__i[n]...`
	 * (`n` indexes the module's `scriptModule.imports`); module-level names are left as written.
	 */
	readonly code: string;
	/** The component's names it reads as `__s.<name>`, and whether it assigns them. */
	readonly names: ReadonlyArray<{
		readonly name: string;
		readonly written: boolean;
		readonly span: SourceSpan;
		/** The methods called on it (`cam.takePhoto()`), when every use is such a call; absent once any use is not. */
		readonly calledOnly?: ReadonlyArray<string>;
		/** The members it reads by name (`toasts.queue`), when every use is such a read; absent once any use is not. */
		readonly membersOnly?: ReadonlyArray<string>;
	}>;
	/** Module-level names it reads as written, which its module's statements declare. */
	readonly module: ReadonlyArray<string>;
	/** What it reads from imports: `__i[slot]`, then `name` (null: the whole module). */
	readonly imports: ReadonlyArray<SemanticScriptImportUse>;
	/** Each use of its first parameter (the event), as the member path read off it (`['target', 'value']`; empty: whole). */
	readonly event?: ReadonlyArray<{ readonly path: ReadonlyArray<string>; readonly span: SourceSpan }>;
	readonly globals: ReadonlyArray<SemanticScriptGlobal>;
	/** Framework imports it uses that are not JavaScript a script can run. */
	readonly framework: ReadonlyArray<{ readonly name: string; readonly source: string; readonly span: SourceSpan }>;
	/** Each place it reaches `navigate` from `@markless/router`, which the host's route table stands in for. */
	readonly navigates: ReadonlyArray<SourceSpan>;
	/** Each `@markless/device` call it makes (`location.current()`), which the host makes for it. */
	readonly devices: ReadonlyArray<SemanticScriptDeviceCall>;
	readonly span: SourceSpan;
	/** Constructs the engine cannot run as written (an `enum`), from type erasure. */
	readonly unsupported: ReadonlyArray<{ readonly construct: string; readonly span: SourceSpan }>;
};

export type SemanticScriptImportUse = {
	readonly slot: number;
	readonly name: string | null;
	/** The members read on it (`toaster.say`), when every use reads one by name: of a namespace, only those reach the script. */
	readonly members?: ReadonlyArray<string>;
};

/** One top-level statement of a module as script code, with what it declares and reaches. */
export type SemanticScriptStatement = {
	readonly code: string;
	/** Module-level names it declares. */
	readonly declares: ReadonlyArray<string>;
	/** Module-level names of this module it reads. */
	readonly uses: ReadonlyArray<string>;
	readonly imports: ReadonlyArray<SemanticScriptImportUse>;
	/** It declares nothing, so it runs for its effect and is always kept. */
	readonly effect: boolean;
	readonly globals: ReadonlyArray<SemanticScriptGlobal>;
	/** Names it uses that a script leaves out (a component, top-level framework state). */
	readonly dropped: ReadonlyArray<{ readonly name: string; readonly span: SourceSpan }>;
	readonly framework: ReadonlyArray<{ readonly name: string; readonly source: string; readonly span: SourceSpan }>;
	readonly navigates: ReadonlyArray<SourceSpan>;
	readonly devices: ReadonlyArray<SemanticScriptDeviceCall>;
	readonly unsupported: ReadonlyArray<{ readonly construct: string; readonly span: SourceSpan }>;
};

/** A `@markless/device` call a script makes, by the name a build records (`location.current`). */
export type SemanticScriptDeviceCall = { readonly call: string; readonly span: SourceSpan };

/** An export of a script module: a local name, a name of another module (`from` null: the whole module), or `export *`. */
export type SemanticScriptExport =
	| { readonly name: string; readonly local: string }
	| { readonly name: string; readonly slot: number; readonly from: string | null }
	| { readonly star: number };

/** A module's top-level code as a script module: imports read through `__i`, exports defined on `exports`. */
export type SemanticScriptModule = {
	/** Import specifiers in `__i` order; side-effect imports (stylesheets) are left out. */
	readonly imports: ReadonlyArray<{ readonly specifier: string; readonly span: SourceSpan }>;
	readonly statements: ReadonlyArray<SemanticScriptStatement>;
	readonly exports: ReadonlyArray<SemanticScriptExport>;
	/** `require`, `module` or `exports`: CommonJS, which the script's modules are not. */
	readonly commonjs?: true;
};

export type ElementOnlyAttribute = {
	/** The attribute as the element carries it. */
	readonly name: string;
	/** The one element that acts on it, lowercase. */
	readonly tagName: string;
	/** How an author writes it, which is what the diagnostic quotes. */
	readonly authored: string;
};

/** A page prop a host derives from the page's address alone. */
export type PageAddressProp = {
	/** How the module exports the component: `default` or the export name. */
	readonly exportName: string;
	readonly propName: string;
};

export type ServerOnlyProp = {
	/** How the module exports the component: `default` or the export name. */
	readonly exportName: string;
	readonly propName: string;
	/** What the prop holds, in a reader's words; the diagnostic names it. */
	readonly description: string;
	/** Calls the host must know of: a method of the object at `path` in the prop, called with one of `names` (lower case) first. */
	readonly watchedCalls?: {
		readonly path: ReadonlyArray<string>;
		readonly methods: ReadonlyArray<string>;
		readonly names: ReadonlyArray<string>;
	};
};

export type ServerOnlyPropsDiagnostic = CompilerDiagnostic & {
	readonly code: 'MARKLESS_SERVER_ONLY_PROP_BROWSER_READ';
	readonly passId: 'server-only-props';
	readonly componentName: string;
	readonly propName: string;
};

export type ServerOnlyPropsArtifact = {
	readonly passId: 'server-only-props';
	readonly diagnostics: ReadonlyArray<ServerOnlyPropsDiagnostic>;
};

/** Code of this module that can run in the browser after the page wakes and reaches a server module import. */
export type BrowserRunSite = {
	readonly symbolId: string;
	readonly kind: PlannedSymbol['kind'];
	/** What the code is, in words: `the async computed "total"`. */
	readonly what: string;
	/** What makes it run in the browser after the page wakes, in words. */
	readonly runsWhen: string;
	/** The server module imports it reaches. */
	readonly importSources: ReadonlyArray<string>;
};

/**
 * Which code reaching a server module import runs only before the page is shown. Such a page is
 * never drawn in the browser, and its before-shown symbols ship in no browser chunk.
 */
export type ServerModuleReachArtifact = {
	readonly passId: 'server-only-props';
	/** False when component code of this module reads a server module import before the page is shown. */
	readonly drawnInBrowser: boolean;
	/** Symbols that reach a server module import and never run after the page wakes. */
	readonly beforeShownSymbolIds: ReadonlyArray<string>;
	/** Async values with no browser input that reach a server module import: the page asks its own address for them. */
	readonly pageReloads: ReadonlyArray<PageReload>;
	readonly browserRunSites: ReadonlyArray<BrowserRunSite>;
};

/** An async value the browser never runs: its runner ships as a request for the value from the page's own address. */
export type PageReload = {
	readonly symbolId: string;
	readonly graphNodeId: string;
	/** The props of its component it depends on; it holds only while every caller passes values the server knows. */
	readonly needs?: { readonly componentName: string; readonly props: ReadonlyArray<string> };
};

/** What makes children written at a call site stop working when an arm redraws them from fixed HTML. */
export type ProjectionLiveness = {
	/** Live on their own, in words: what handles an event or shows changing state. */
	readonly reason?: string;
	/** Props of the component that wrote the children: live while a caller can change one. */
	readonly props?: ReadonlyArray<string>;
	/** They pass on the writer's own `children`, so they are live when its callers' children are. */
	readonly forwardsChildren?: true;
	/** Components rendered inside them, live when that component handles events or shows changing state. */
	readonly componentEdgeIds?: ReadonlyArray<string>;
};

export type ProjectionArmsArtifact = {
	readonly passId: 'projection-arms';
	readonly liveChildren: ReadonlyArray<
		ProjectionLiveness & {
			readonly componentEdgeId: string;
			/** The verdict for an @if/@switch arm, when it differs: a keyed @for retargeted into the hole re-grows its rows there. Empty when nothing stays live. */
			readonly inBranch?: ProjectionLiveness;
		}
	>;
	/** Per component: whether its own markup handles events or shows changing state. */
	readonly components: ReadonlyArray<ProjectionLiveness & { readonly componentName: string }>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

export type ArtifactChildMaterialization = {
	readonly html: string;
	readonly elementCount: number;
	readonly state?: ProtocolStatePayload;
	readonly view?: ProtocolViewPayload;
	readonly coordinates?: Readonly<Record<string, unknown>>;
	readonly structure?: Readonly<Record<string, unknown>>;
	readonly structureTokens?: ReadonlyArray<Readonly<Record<string, unknown>>>;
};

export type SemanticComponent = {
	readonly name: string;
	/** How this module exports the component: `default`, the export name, or absent. */
	readonly exportName?: string;
	/** The other names it is exported under, such as `Row` of `export const Row = Card`. */
	readonly otherExportNames?: ReadonlyArray<string>;
	/** Native builds only (`nativeFacts`). */
	readonly native?: SemanticComponentNativeFacts;
};

/** What a native build lowers from a component's own body, collected only when `nativeFacts` is passed. */
export type SemanticComponentNativeFacts = {
	/** Destructured prop defaults (`open = false`) as trees, by local name. */
	readonly propDefaults: Readonly<Record<string, SemanticExpression>>;
	/** The local name of a `...rest` prop spread, when the component takes one. */
	readonly restProp?: string;
	/** Each `state(initial)` the body declares, its initializer as a tree, by local name. */
	readonly stateInitializers: Readonly<Record<string, SemanticExpression>>;
	/** Statements the body runs while it renders (`collapsible.open = open`), in order. */
	readonly renderStatements: ReadonlyArray<SemanticHandlerStatement>;
	/**
	 * Each `const` the body declares that is not `state()`, its initializer as a tree, by local name; a name destructured
	 * from an object (`const { a } = value`) reads that member of the initializer.
	 */
	readonly locals?: Readonly<Record<string, SemanticExpression>>;
};

// An authored prop binding is identified by its declaration span, not by the
// shared legacy prop graph cell. This lets lazy-symbol consumers distinguish
// same-named props declared by different components while package 2 migrates
// emitted reads away from `prop:props`.
export type SemanticResponseStatement = {
	readonly componentName: string;
	readonly sourceSpan: SourceSpan;
	/** The async values the statement reads, which the server awaits before running it. */
	readonly asyncGraphNodeIds: ReadonlyArray<string>;
	/** The body constants the statement reads that name a part of one of them. */
	readonly asyncParts?: ReadonlyArray<{
		readonly name: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

export type SemanticComponentPropDeclaration = {
	readonly componentId: string;
	readonly componentName: string;
	readonly bindingId: string;
	readonly localName: string;
	readonly propPath: ReadonlyArray<string>;
	// The authored destructuring default, applied only when the prop is undefined.
	readonly defaultSource?: string;
	/** The computed that applies `defaultSource`; every read of the local reads it instead of the prop. */
	readonly defaultedGraphNodeId?: string;
	readonly sourceSpan: SourceSpan;
};

/** What a callback prop hands back to its component: the states it writes, and the computeds over them that it is handed, each with the path handed. */
export type HandsBack = {
	readonly states: ReadonlyArray<string>;
	readonly computeds: ReadonlyArray<ReadonlyArray<string>>;
	/** What it hands back of an enclosing `@for` row's item. */
	readonly row?: HandedRow;
};

/** The row's name for its item, the child's instance under that row, the props it is handed from the item that the callback writes, and the shared() fields they fill. */
export type HandedRow = {
	readonly itemName: string;
	readonly instance?: string;
	readonly props: ReadonlyArray<string>;
	readonly copies: ReadonlyArray<Omit<PropCopy, 'prop'>>;
};

/** A shared() field a component fills from one of its props, itself or through the component at `instance` below it; no `prop` when it reads them all. */
export type PropCopy = { readonly prop?: string; readonly instance: string; readonly field: ReadonlyArray<string> };

export type SemanticComponentPropBinding =
	| {
			readonly name: string;
			readonly source: string;
			readonly kind: 'graph-reference';
			readonly graphNodeId: string;
			readonly graphBindingKind: SemanticGraphBinding['kind'];
			readonly path: ReadonlyArray<string>;
			readonly sourceSpan?: SourceSpan;
			/** The value as written at the call site, for native builds only (`nativeFacts`). */
			readonly nativeExpression?: SemanticExpression;
	  }
	| {
			readonly name: string;
			readonly source: string;
			readonly kind: 'callback' | 'serializable' | 'opaque';
			/** A callback the levels of a component that renders itself find by id. */
			readonly levelCallback?: true;
			readonly parameters?: ReadonlyArray<string>;
			readonly value?: unknown;
			readonly sourceSpan?: SourceSpan;
			// Body-local definitions spliced into a callback `source`; their reads are its too.
			readonly definitionSpans?: ReadonlyArray<SourceSpan>;
			readonly spellings?: ReadonlyArray<HandlerSpelling>;
			/** A callback's body as statements, collected for native builds only (`nativeFacts`). */
			readonly nativeStatements?: ReadonlyArray<SemanticHandlerStatement>;
			/** The name each callback parameter binds (`''` for a pattern), where `parameters` holds its source text. */
			readonly nativeParameters?: ReadonlyArray<string>;
			/** An opaque prop's value as a tree, collected for native builds only (`nativeFacts`). */
			readonly nativeExpression?: SemanticExpression;
			/** The states this callback writes that its component is also handed, where it may store something else than its argument. */
			readonly handsBack?: HandsBack;
			// `@catch (error, reset)` reset names a callback prop's own source calls, with the boundary each resets.
			readonly catchResets?: ReadonlyArray<{
				readonly name: string;
				readonly boundaryId: string;
			}>;
			// An async callback's rejection renders in this boundary's `@catch`, as for an event handler.
			readonly catchBoundaryId?: string;
			readonly returnsPromise?: true;
			// A callback the compiler wrote around a prop its composer received through a props spread: the read no authored span holds.
			readonly relayedRead?: LoweredStateRead;
			/** The received prop such a callback hands on, where a component below tells whether it was given: with none received, none is handed on. */
			readonly relays?: string;
			// An opaque prop that is plain constant data: the render still runs the
			// expression, and browser code reads this value instead.
			readonly buildTimeValue?: { readonly value: unknown };
			// The value is a plain member read of an enclosing `@for` row's item.
			readonly rowRead?: SemanticComponentRowRead;
			// The value is worked out from an enclosing `@for` row's item or index (`at={i + 1}`).
			readonly readsRow?: true;
			/** The `@for` whose rows are drawn again when what this row value reads outside its row changes (`on={selectedId === item.id}`); with `readsState`, a list that cannot do so stops the build. */
			readonly rowFollows?: { readonly repeatId: string; readonly readsState?: true };
			// The value is a text made of the row's key alone, the same for as long as the row stands.
			readonly rowKeyText?: true;
			/** Set when a handler of the child reads this row value: its code with the body locals written out, for the browser to work it out again. */
			readonly handlerValue?: {
				readonly source: string;
				readonly definitionSpans: ReadonlyArray<SourceSpan>;
				readonly spellings?: ReadonlyArray<HandlerSpelling>;
			};
			// The value reads nothing the browser can change, so the child keeps the one it rendered with.
			readonly fixedValue?: true;
			/** What a fixed value reads of the page's props, and its code with the body locals written out. */
			readonly fixedReads?: {
				readonly functionSource: string;
				/** An offset in the source whose scope its names resolve from. */
				readonly writtenAt: number;
				readonly dependencies: ReadonlyArray<SemanticGraphDependency>;
			};
			// A body local named as a handler whose function the browser cannot rebuild, and the rewrite that it can.
			readonly unroutableHandler?: { readonly why: string; readonly rewrite: string };
			// Imported `const` values an opaque prop reads that this compile was not
			// given; the bundler evaluates those modules and compiles again.
			readonly importedConstants?: ReadonlyArray<{
				readonly source: string;
				readonly exportName: string;
			}>;
			// A consumer's event callback becomes a real event record on whatever
			// element the child spreads it onto, so its browser-critical policy has
			// to cross the edge with it or the default action wins.
			readonly hasSyncPolicyCandidate?: boolean;
			readonly syncPolicy?: SemanticSyncPolicy;
			/** The properties of the event's form field this callback reads or writes. */
			readonly fieldReads?: ReadonlyArray<FieldProperty>;
			/** As on an event record. */
			readonly refill?: boolean;
	  }
	// An element() handle written into an IDREF attribute on a CHILD COMPONENT
	// tag. The value that crosses the edge is the id minted for the referenced
	// element, not the handle: the PARENT renders that element, so only the
	// parent can spell the id, and the child writes it as an ordinary attribute
	// through its `{...rest}`. Carrying the handle itself instead would hand the
	// child a DOM object to stringify into an IDREF that names nothing.
	// The field is `graphNodeId`, the same name the other id-carrying kinds use,
	// so the value rides the generic prop transport into the emitted component
	// definitions instead of needing a second passthrough. `kind` is what says
	// how to read it: an element node here is an identity to mint, never a value
	// to seed, and every consumer that treats a graph node as a dependency is
	// gated on `kind` rather than on the field being present.
	| {
			readonly name: string;
			readonly source: string;
			readonly kind: 'element-handle-id';
			readonly graphNodeId: string;
			// Always empty: a handle resolves to an element node with nothing left of
			// the path, or it is not a handle. Carried so the pair travels through
			// the generic transport that moves every id-carrying prop.
			readonly path: ReadonlyArray<string>;
			readonly sourceSpan?: SourceSpan;
	  }
	// `{...rest}` written on a CHILD COMPONENT tag. It carries no single name: the
	// whole props object the parent was handed crosses the edge, minus what the
	// parent's signature took out of the rest binding.
	| {
			readonly name: string;
			readonly source: string;
			readonly kind: 'spread';
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			readonly excludeNames: ReadonlyArray<string>;
			readonly sourceSpan?: SourceSpan;
	  };

/** A row item read: the `@for` it belongs to and the path on its item, or its index. */
export type SemanticComponentRowRead = {
	readonly repeatId: string;
	readonly path: ReadonlyArray<string>;
	readonly index?: true;
};

export type SemanticComponentEdge = SemanticAsyncArmPlacement & {
	readonly id: string;
	readonly parentComponentName: string;
	readonly childComponentName: string;
	// The nearest `@try` with a `@catch` whose @try arm holds this component: its handlers' rejections render there.
	readonly catchBoundaryId?: string;
	readonly importSource?: string;
	readonly importKind?: SemanticModuleImport['kind'];
	readonly importedName?: string;
	/** A member tag's path past its import: `['camera']` for `<base.camera>`. */
	readonly importedMemberPath?: ReadonlyArray<string>;
	readonly sourceSpan?: SourceSpan;
	readonly props: ReadonlyArray<SemanticComponentPropBinding>;
	readonly children: {
		readonly childCount: number;
		/** Text-only children: the graph value their one text node renders, for the child's `{children}`. */
		readonly text?: {
			readonly source: string;
			readonly graphNodeId: string;
			readonly graphBindingKind: SemanticGraphBinding['kind'];
			readonly path: ReadonlyArray<string>;
		};
		/** Texts of mixed children with no element beside them: the graph value of each, and the comment in front of its text node. */
		readonly markedTexts?: ReadonlyArray<
			NonNullable<SemanticComponentEdge['children']['text']> & { readonly mark: string }
		>;
	};
	readonly branchScopeIds: ReadonlyArray<string>;
	/** The `branch-site:` ids of the @if/@switch blocks the edge sits in, outermost first. */
	readonly branchSiteIds?: ReadonlyArray<string>;
	/** Which arm of each enclosing @if/@switch the edge sits in, outermost first. */
	readonly branchArms?: ReadonlyArray<SemanticBranchArm>;
	readonly keyedRepeatScopeIds: ReadonlyArray<string>;
	/** It hands on a callback its parent received to a child that tells whether one was given. */
	readonly handsTestedCallback?: true;
};

// Present when the component renders inside an @try: its graph-reference props are boundary
// reads, and the arm (0 = @try, 1 = @pending, 2 = @catch) is where its records are filed.
export type SemanticAsyncArmPlacement =
	| { readonly asyncBoundaryId: string; readonly asyncBoundaryArm: number }
	| { readonly asyncBoundaryId?: undefined; readonly asyncBoundaryArm?: undefined };

export type SemanticBranchArm = { readonly branchSiteId: string; readonly arm: number };

/** A branch condition that reads nothing but the component's props and literals. */
export type SemanticPropTest =
	| { readonly kind: 'prop'; readonly path: ReadonlyArray<string> }
	| { readonly kind: 'value'; readonly value: unknown }
	| { readonly kind: 'not'; readonly operand: SemanticPropTest }
	| {
			readonly kind: 'compare';
			readonly operator: '===' | '!==' | '==' | '!=';
			readonly left: SemanticPropTest;
			readonly right: SemanticPropTest;
	  }
	| {
			readonly kind: 'logical';
			readonly operator: '&&' | '||' | '??';
			readonly left: SemanticPropTest;
			readonly right: SemanticPropTest;
	  };

export type SemanticModuleImport = {
	readonly localName: string;
	readonly source: string;
	readonly kind: 'default' | 'named' | 'namespace';
	readonly importedName?: string;
	// `import type` or an inline `type` specifier. The binding exists for the
	// type checker only, so no emitted module may carry it as a value import:
	// the specifier need not have a runtime export behind it at all.
	readonly typeOnly?: boolean;
};

export type SemanticGraphBinding = {
	readonly id: string;
	readonly name: string;
	readonly kind: 'state' | 'computed' | 'element' | 'prop';
	readonly bindingId?: string;
	readonly componentId?: string;
	readonly componentName?: string;
	readonly sourceSpan?: SourceSpan;
	readonly sharedDefinitionId?: string;
	readonly declarationKind?: 'const' | 'let' | 'var';
	readonly writable: boolean;
	readonly valueKind?: 'scalar' | 'object' | 'array' | 'unknown';
	readonly initialValue?: unknown;
	readonly initialValueKnown?: boolean;
	readonly initializerSource?: string;
	/** State only: its value once the body's own statements changed it, for a page the browser draws. */
	readonly drawnSource?: string;
	readonly storage?: { readonly key: string };
	readonly async?: boolean;
	readonly asyncCapable?: boolean;
	readonly dependencies?: ReadonlyArray<SemanticGraphDependency>;
	/** A sync computed's body, or a state's first value that does not fold, as a tree, for native builds only (`nativeFacts`). */
	readonly nativeExpression?: SemanticExpression;
	/** Where a computed's function is written, for native builds only: the script engine runs it when data cannot. */
	readonly nativeFunctionSpan?: SourceSpan;
	/** What a computed's function can give (an async one: what it settles to), for native builds only. */
	readonly nativeReturns?: SemanticValueSet;
	readonly functionSource?: string;
	/** Computed only: an offset in the source whose scope the names in `functionSource` resolve from; its own name when it has one. */
	readonly writtenAt?: number;
	/** Inside `shared()` only: names a computed's function or a state's start value reads that are declared in the factory around it. */
	readonly factoryLocals?: ReadonlyArray<string>;
	/** Published shared() values only: the page asks its own address for this one after a save. */
	readonly asksPage?: true;
	/** The props of its component this computed holds as they are now, by name, for handlers in a component that renders itself. */
	readonly followsProps?: ReadonlyArray<string>;
	// A synthetic computed spelling one run of text: inside @try it waits on its async inputs, not on itself.
	readonly joinsText?: true;
	// element() only: the declared type argument was written as an array, so this
	// handle names an ordered SET of elements rather than one.
	readonly plural?: boolean;
	// element() only: the type argument was written `T | undefined`, so the element may be off the page.
	readonly optional?: boolean;
	// element() only: the type argument as written, so a diagnostic can quote the fix.
	readonly elementType?: string;
	// state() in an @if/@switch arm body: written back to `initialValue` each time that arm opens.
	readonly armScope?: SemanticBranchArm;
	// The arms around `armScope`'s site, outermost first: opening any of them rebuilds this arm, so it restarts the cell too.
	readonly enclosingArms?: ReadonlyArray<SemanticBranchArm>;
	// state() only: each `new X()` the initializer spells where X resolves to anything but a built-in the serializer encodes.
	readonly classInstances?: ReadonlyArray<SemanticStateClassInstance>;
	/** A computed over one value: what it is for each value its body names, or why that cannot be worked out. */
	readonly storageLookup?: SemanticStorageLookup;
};

/**
 * A computed's value as data over the one value it reads (`subject`), from its syntax: `value`
 * passes it through, `lookup` gives the result for each fixed string its body compares the value
 * with or keys a fixed object by, and `otherwise` for any other value. `refused` says why not.
 */
export type SemanticStorageLookup =
	| {
			readonly kind: 'value';
			readonly subject: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
			/** Written inside fixed text: `before` + value + `after`, or `empty` for the empty string. */
			readonly format?: { readonly before: string; readonly after: string; readonly empty: string };
	  }
	| {
			readonly kind: 'lookup';
			readonly subject: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
			readonly cases: ReadonlyArray<readonly [string, unknown]>;
			readonly otherwise: unknown;
	  }
	| {
			readonly kind: 'refused';
			readonly subject: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
			readonly reason: 'reshapes' | 'other-reads' | 'call';
			/** The computed's source and its line:column, for the build's warning. */
			readonly source: string;
			readonly at: string;
	  };

export type SemanticStateClassInstance = {
	/** The member path the instance sits at; empty for the whole value. */
	readonly path: ReadonlyArray<string>;
	/** Set when the instance is an element of the array literal at `path`. */
	readonly element?: true;
	readonly constructorName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
};

export type ModuleGraphInterfaceHelperReturn = {
	readonly kind: 'state' | 'computed';
	readonly localName: string;
	readonly declarationKind?: SemanticGraphBinding['declarationKind'];
	readonly writable: boolean;
	readonly valueKind?: SemanticGraphBinding['valueKind'];
	readonly initialValue?: unknown;
	readonly initializerSource?: string;
	/** The names `initializerSource` reads; a caller can supply only the helper's parameters. */
	readonly initializerNames?: ReadonlyArray<string>;
	/** The helper's parameter names in order, when every parameter is a plain name. */
	readonly parameters?: ReadonlyArray<string>;
	readonly async?: boolean;
	readonly asyncCapable?: boolean;
	readonly functionSource?: string;
};

export type ModuleGraphInterfaceExport =
	| {
			readonly exportName: string;
			readonly localName: string;
			readonly kind: 'function';
			readonly returns: ModuleGraphInterfaceHelperReturn;
	  }
	| {
			readonly exportName: string;
			readonly localName: string;
			readonly kind: 'graph-binding';
			readonly bindingKind: 'state' | 'computed';
	  };

/** `export { default as root } from './x.tsui'` as the module authored it. */
export type ModuleGraphInterfaceReexport = {
	/** The name this module exports it as, or `*` for `export * from`, which republishes every named export. */
	readonly exportName: string;
	readonly source: string;
	/** `default`, a named export, or `*` for `export * as ns from`. */
	readonly importedName: string;
};

/**
 * A component a barrel module re-exports, with the specifier already rebased to
 * the module that imports the barrel. Linkers produce this; compiling a module
 * alone cannot, because only the linker resolves specifiers.
 */
export type ModuleGraphInterfaceLinkedComponent = {
	readonly exportPath: ReadonlyArray<string>;
	readonly source: string;
	readonly importKind: SemanticModuleImport['kind'];
	readonly importedName?: string;
	readonly componentName: string;
};

export type ModuleGraphInterfaceFirstUseReach = {
	readonly props: ReadonlyArray<{
		readonly name: string;
		readonly reach: RuntimeDemandMapFirstUseReach;
	}>;
	// Every prop name the list above does not carry.
	readonly otherProps: RuntimeDemandMapFirstUseReach;
	readonly mount: RuntimeDemandMapFirstUseReach;
	// What resume start runs in this module and every module it composes, whichever action wakes it.
	readonly resume: RuntimeDemandMapFirstUseReach;
};

/**
 * A `shared()` definition this module exports, published whole: the definition
 * record its own parts resolve, plus the factory graph nodes its returned
 * properties name. An importing module adopts both, so `family.state()` there
 * resolves to the same definition — same id, same nodes — as `family()` here.
 *
 * The definition travels whole, so `factoryModuleImports` and
 * `factoryModuleScope` travel with it: that is how a module copying one of this
 * factory's expressions can bind the free names the copy carries.
 */
export type ModuleGraphInterfaceSharedDefinition = {
	readonly exportName: string;
	readonly definition: SemanticSharedDefinition;
	readonly graphBindings: ReadonlyArray<SemanticGraphBinding>;
	/** State the definition's methods read and write, so a handler in another module that calls one lowers them. */
	readonly methodAliases?: ReadonlyArray<SemanticGraphAlias>;
	readonly methodStateReads?: ReadonlyArray<SemanticStateRead>;
	readonly methodStateWrites?: ReadonlyArray<SemanticStateWrite>;
	/** True when no component of the declaring module uses the definition. */
	readonly unusedInDeclaringModule?: true;
	/** The instances this definition's factory resolves, and the definitions they name, so an importer reads through them. */
	readonly composedInstances?: ReadonlyArray<SemanticSharedInstance>;
	readonly composedDefinitions?: ReadonlyArray<ModuleGraphInterfaceSharedDefinition>;
};

/** The id an author gives the element of a shared() handle: a text, or the path it is read by from the component's props. */
export type ModuleGraphInterfaceOwnId = readonly [
	handle: string,
	from: string | ReadonlyArray<string>,
	/** The element stands in a branch that is drawn again while what names it is not. */
	redrawn?: true,
];

/** The line an element is written on, and its file when that is not the interface's own. */
export type ModuleGraphInterfaceElementPlace = readonly [line: number, filename?: string];

/** The elements of a component that decide whether a browser keeps it, or its `{children}`, where they are placed. */
export type ModuleGraphInterfaceNesting = {
	/** By a kind of outer element: the first element a browser would take out of it, and whether that is a top level one. */
	readonly breaksIn?: Readonly<Record<string, readonly [tag: string, root?: true]>>;
	/** The elements around `{children}`, nearest first; absent when they have no one place that is always drawn. */
	readonly childrenIn?: ReadonlyArray<string>;
};

export type ModuleGraphInterfaceNestingPlaces = {
	readonly breaksIn?: Readonly<Record<string, ModuleGraphInterfaceElementPlace>>;
	readonly childrenIn?: ReadonlyArray<ModuleGraphInterfaceElementPlace>;
};

export type ModuleGraphInterfaceArtifact = {
	readonly passId: 'module-graph-interface';
	readonly filename: string;
	readonly moduleId?: string;
	readonly exports: ReadonlyArray<ModuleGraphInterfaceExport>;
	readonly reexports?: ReadonlyArray<ModuleGraphInterfaceReexport>;
	/** Exported names nothing else here lists, such as those of `export { Card }` or `export const Row = Card`. */
	readonly otherExports?: ReadonlyArray<string>;
	readonly linkedComponents?: ReadonlyArray<ModuleGraphInterfaceLinkedComponent>;
	readonly sharedDefinitions?: ReadonlyArray<ModuleGraphInterfaceSharedDefinition>;
	/** This module or one it imports serves async computeds; `held` when a reader pairs one with an input of its key. */
	readonly asyncPlanes?: ModuleAsyncPlanes;
	/** A component of this module renders an `onIdle` record, itself or through a component it renders, rows and arms included. */
	readonly idleRecords?: true;
	/** A component of this module handles a field's `input` or `change`, itself or through a component it renders. */
	readonly editRecords?: true;
	/** A component of this module renders an `overlay` mark, itself or through a component it renders. */
	readonly overlayRecords?: true;
	/** A component of this module has a `@pending`, itself or through a component it renders. */
	readonly pendingArms?: true;
	/** This module places a component that has an @if, @switch or @try, itself or through a component it renders. */
	readonly placedBlocks?: true;
	/** A component of this module renders an `attach` or `onVisible`, itself or through a component it renders, rows and arms included. */
	readonly behaviorRecords?: true;
	/** A component of this module has an `attach` in a `@for` row, itself or through a component it renders. */
	readonly rowBehaviors?: true;
	/** A component of this module has an `attach` or `onVisible` that calls one of its props, itself or through a component it renders. */
	readonly behaviorCallbacks?: true;
	/** A component of this module renders an element with onBeforeUpdate, onAfterUpdate or onBeforeRemove, itself or through a component it renders. */
	readonly updateMoments?: true;
	/** The events that can lose the page and that a handler cancels, or that send a form through the runtime, from inside an `@if`, `@try` or `@for` row of this module or of a component it renders. */
	readonly blockCancels?: ReadonlyArray<string>;
	/** A list of this module draws for its rows a component with a `@for` inside an `@if`, or that renders one with it. */
	readonly closedRowLists?: true;
	/** This module or one it renders hands props to an element that can appear after its component does. */
	readonly lateSpreads?: true;
	/** An element of this module binds a name only its property follows, such as `indeterminate`; a form field's own three do not count. */
	readonly elementProperties?: true;
	/** A component of this module resolves a shared() instance that outlives the page, itself or through a component it renders. */
	readonly liveShared?: true;
	/** A page of this module can hold a shared() definition: of this module, or of one it renders a component of. */
	readonly holdsShared?: true;
	readonly render: {
		readonly version: 1;
		readonly components: ReadonlyArray<{
			readonly componentName: string;
			readonly exportName?: string;
			readonly otherExportNames?: ReadonlyArray<string>;
			readonly rootChunkId: string;
			readonly childChunks: ReadonlyArray<{
				readonly id: string;
				readonly kind: SemanticMarkupChunk['kind'];
				readonly slotCount: number;
				readonly elementCount: ModuleGraphInterfaceElementCount;
			}>;
			readonly inputs: ReadonlyArray<{
				readonly localName: string;
				readonly path: ReadonlyArray<string>;
			}>;
			readonly elementCount: ModuleGraphInterfaceElementCount;
			/** Steps the component's top level takes in its parent's element address; absent reads as 'unknown'. */
			readonly addressSteps?: ModuleGraphInterfaceElementCount;
			// Absent on an interface built before this field existed, which reads as 'unknown'.
			readonly constructReach?: ModuleGraphInterfaceConstructReach;
			/** This component or one it renders holds a form field, or else an `@if` or `@switch`, which a row that draws it keeps while the rest changes. */
			readonly rowHolds?: 'field' | 'branches';
			/** A @try stands at the component's top level, outside every element it renders. */
			readonly rootBoundary?: true;
			readonly projection?: ModuleGraphInterfaceProjection;
			/** The component renders its `{children}` whenever it renders; absent reads as not always. */
			readonly childrenAlwaysRendered?: true;
			readonly nesting?: ModuleGraphInterfaceNesting;
			/** Where the elements of `nesting` are written; an importer is not compiled again when only this changes. */
			readonly nestingPlaces?: ModuleGraphInterfaceNestingPlaces;
			readonly spreadHosts?: ReadonlyArray<ModuleGraphInterfaceSpreadHost>;
			/** Props the component hands to an event as is, in its own markup or through a child it passes them on to. */
			readonly relayedProps?: ReadonlyArray<string>;
			/** Props this component files into a widget callback slot. */
			readonly callbackSlotProps?: ReadonlyArray<string>;
			/** Props this component calls, or hands to one that does, each with the most arguments a call passes. */
			readonly calledProps?: Readonly<Record<string, number>>;
			/** Callback props found by id, by a component that renders itself or one that hands them to it, each with the most arguments a call passes. */
			readonly levelCallbackProps?: Readonly<Record<string, number>>;
			/** Callback props whose absence matters, to a test or to a level's call, in this component or one it hands them to. */
			readonly testedCallbackProps?: ReadonlyArray<string>;
			readonly armMaterial?: ModuleGraphInterfaceArmMaterial;
			/** The paths any code reads of each prop (an empty path reads it whole; a prop not listed is never read); absent when unknown. */
			readonly propReads?: Readonly<Record<string, ReadonlyArray<ReadonlyArray<string>>>>;
			/** A handler this component or one it renders can reject past every @catch of its own, into its parent's. */
			readonly rejectingHandlers?: true;
			/** This component or one it renders has an `onIdle` record. */
			readonly idleRecords?: true;
			/** This component or one it renders handles a field's `input` or `change`. */
			readonly editRecords?: true;
			/** This component or one it renders carries an `overlay` mark. */
			readonly overlayRecords?: true;
			/** The ids it puts on elements a shared() handle names, in its own markup or through a child it places. */
			readonly ownIds?: ReadonlyArray<ModuleGraphInterfaceOwnId>;
			/** The elements a shared() handle names that it puts a made-up id on, whatever its caller hands it. */
			readonly withoutOwnId?: ReadonlyArray<string>;
			/** The elements of a widget around it that it, or a child it places, carries or names by a shared() handle. */
			readonly namesElements?: ReadonlyArray<string>;
			/** The subtree shared() definitions every rendered instance of this component starts anew. */
			readonly startsWidgets?: ReadonlyArray<string>;
			/** This component or one it renders has a `@pending`. */
			readonly pendingArms?: true;
			/** This component or one it renders has a @try that loads something and that no `@pending` of theirs covers. */
			readonly blockingTry?: true;
			/** This component or one it renders has an @if, @switch or @try, or may have one. */
			readonly blocks?: true;
			/** This component or one it renders has an `attach` or `onVisible`. */
			readonly behaviorRecords?: true;
			/** This component or one it renders has an `attach` in a `@for` row. */
			readonly rowBehaviors?: true;
			/** This component or one it renders has an `attach` or `onVisible` that calls one of its props. */
			readonly behaviorCallbacks?: true;
			/** This component or one it renders has an element with onBeforeUpdate, onAfterUpdate or onBeforeRemove. */
			readonly updateMoments?: true;
			/** The events that can lose the page and that a handler of this component or one it renders cancels, or that send a form through the runtime. */
			readonly cancels?: ReadonlyArray<string>;
			/** The events inside an `@if`, `@try` or `@for` row that this component or one it renders hands to a prop; `*` for one named after the prop. */
			readonly blockRelays?: ReadonlyArray<string>;
			/** This component or one it renders puts a key handler it is handed on a text field or a form. */
			readonly takesFieldKeys?: true;
			/** The events of `cancels` that sit inside such a block of this component or one it renders. */
			readonly blockCancels?: ReadonlyArray<string>;
			/** This component or one it renders resolves a shared() instance that outlives the page. */
			readonly liveShared?: true;
			/** This component or one it renders has a `@for`. */
			readonly rows?: true;
			/** This component or one it renders has a `@for` inside an `@if`. */
			readonly closedLists?: true;
			/** This component shows the children it is handed in the rows of a list, or hands them to one that does. */
			readonly childrenInRows?: true;
			/** This component's module, or the module of one it renders, has a shared() definition, or may have one. */
			readonly holdsShared?: true;
			/** This component or one it renders has an async value the page asks its own address for after a save. */
			readonly asksPage?: true;
			/** This component or one it renders resolves a subtree-scoped shared() instance: a widget. */
			readonly widgets?: true;
			/** This component or one it renders writes a shared() instance's first value while it renders. */
			readonly sharedSeeds?: true;
			readonly propCopies?: ReadonlyArray<PropCopy>;
			/** Subtree definitions from a file with no component of their own that this component roots for its file. */
			readonly importerRootedWidgets?: ReadonlyArray<string>;
			readonly seedsFromProps?: ReadonlyArray<ModuleGraphInterfaceSeedFromProp>;
			readonly propSpends?: ReadonlyArray<ModuleGraphInterfacePropSpend>;
			/**
			 * Props this component's event handlers read, directly or through a child
			 * it hands them to; `*` when a handler reads the props object whole. A
			 * module rendering it in the rows of a module constant puts that list on
			 * the graph, so each row's handler reads its own row's value.
			 */
			readonly handlerProps?: ReadonlyArray<string>;
			/**
			 * Props this component's tree re-derives from after resume, served only
			 * while they arrive as a constant. A module forwarding one of its own
			 * props here serves that prop itself. Absent when there are none.
			 */
			readonly derivedProps?: ReadonlyArray<string>;
			/** The paths below each derived prop its derives read, for a prop they do not read whole. */
			readonly derivedPropPaths?: Readonly<
				Record<string, ReadonlyArray<ReadonlyArray<string>>>
			>;
			/** A spread hands on every prop but these where the browser draws it, so a module forwarding one serves it too. */
			readonly derivedRestWithout?: ReadonlyArray<string>;
			/**
			 * Props a keyed repeat in this component's tree iterates and never reads
			 * back: a caller passing one a value that never changes says so, and the
			 * render then serves neither the list record nor the collection.
			 */
			readonly staticRowProps?: ReadonlyArray<string>;
			/**
			 * Present when a keyed repeat sits at this component's top level, so its
			 * rows need the container as their parent.
			 */
			readonly containerRepeat?: true;
			/** Present when the template's top level is not exactly one element: a fragment, text, or an @try with no element around it. */
			readonly rangeRoot?: true;
			/**
			 * Present when this component's tree holds a keyed repeat whose rows fill
			 * expression slots through a render-data reader, so a page placing it
			 * must hand its resumed runtime the render-data surface.
			 */
			readonly rowSlotReader?: true;
			/**
			 * Present when this component's tree holds a keyed repeat whose rows render
			 * a component, so a page placing it must install the component-row mint.
			 */
			readonly rowComponentMint?: true;
			/**
			 * Present when this component's tree holds a keyed repeat whose rows the
			 * template mint builds, so a page placing it must install that mint.
			 */
			readonly rowTemplateMint?: true;
			/** Present when this component's tree holds a keyed repeat inside another repeat's rows. */
			readonly nestedRepeats?: true;
			/** Its tree holds a nested list of component rows inside a row the browser renders whole. */
			readonly nestedPartRows?: true;
			/** Its tree holds a keyed repeat whose rows show a component in an @if or @switch that page state picks. */
			readonly rowArmMint?: true;
			/** Its tree holds a row whose callback may refuse what the component it is handed to has already changed. */
			readonly rowHandedMint?: true;
			/** Present when this component's tree holds a nested repeat whose collection is an expression over the enclosing rows. */
			readonly nestedRowCollection?: true;
			/** Present when this component's tree holds a keyed repeat whose rows flip an @if of their own. */
			readonly rowBranchMint?: true;
			/** Present when this component's tree holds a keyed repeat whose rows write text beside other nodes. */
			readonly rowTextRuns?: true;
			/** Present when this component's tree holds a keyed repeat whose `@empty` arm shows a live value. */
			readonly emptyArmSlots?: true;
			/** Present when this component's tree holds a keyed repeat that text follows. */
			readonly textBesideRows?: true;
			/** Present when this component's tree holds an @if or @switch that more than its props decides. */
			readonly stateBranch?: true;
			/**
			 * Present when this component's tree holds an action compiled as a
			 * closure plan, so a composing page routes plan lookups toward it.
			 */
			readonly closureActions?: true;
			/** One of those actions can send a request, so a page that shows a loaded value looks up none of them. */
			readonly sendingClosureActions?: true;
			/**
			 * Present when this component's tree holds a computed that reads an
			 * element() roster, so a page placing it must install the live-roster
			 * loader before resume.
			 */
			readonly rosterDerivation?: true;
			/**
			 * Present when this component's tree reads or writes a storage() cell, so
			 * a page placing it serves a storage payload and must resume with storage.
			 */
			readonly storageCells?: true;
			/**
			 * What runs in the browser when a composing module changes one of this
			 * component's props or creates an instance of it. Read by the build-time
			 * pack planner only.
			 */
			readonly firstUseReach?: ModuleGraphInterfaceFirstUseReach;
		}>;
	};
};

/**
 * A shared cell this component writes before it renders, taken from one of its
 * own props. `prop` is the prop the seed reads and `statePath` the cell it
 * writes.
 *
 * A module that places this component reads it back to answer a question its own
 * source cannot: the seed is a fact of the component's file, but whether the
 * value the placement passes can reach that seed is decided where the placement
 * is written. Absent when the component seeds nothing from a prop, and absent on
 * an interface built before this field existed.
 */
export type ModuleGraphInterfaceSeedFromProp = {
	readonly prop: string;
	readonly statePath: string;
};

/**
 * A prop this component SPENDS at render rather than only printing, and the
 * innermost operation the spend performs.
 *
 * It exists so a module handing this prop a roster count can judge a spend it
 * cannot see. A count is a placeholder until the page has composed, so
 * arithmetic on it paints a wrong number wherever it is written; the deriving
 * module knows a count is crossing, and only the component's own module knows
 * what happens to the value once it lands.
 *
 * `componentName` and `localName` name where the spend actually happens, which
 * may be a component this one forwards the prop to - in this module or, through
 * that component's own published spends, in a further one. Absent when the
 * component spends no prop, and absent on an interface built before this field
 * existed.
 */
export type ModuleGraphInterfacePropSpend = {
	readonly prop: string;
	readonly componentName: string;
	readonly localName: string;
	readonly operation: string;
	readonly source: string;
};

/**
 * The compiled markup an importing module can rebuild this component from
 * without running it: its own chunks, published only when the component's body
 * is markup and prop reads. A caller that shows the component inside a
 * flippable `@if` arm replaces the arm wholesale from these chunks, the way it
 * already does for a component written in its own file.
 */
export type ModuleGraphInterfaceArmMaterial = {
	readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
};

/**
 * One element of a component's markup that spreads the component's own props.
 * A parent reads this off the child's interface to decide, at build time, which
 * of the function props it passes reach that element: the name lists say what
 * the spread can never carry — what the element already writes itself
 * (`excludeNames`) and what the signature took out of the rest binding
 * (`destructuredNames`).
 */
export type ModuleGraphInterfaceSpreadHost = {
	readonly hostNodeId: string;
	/** The element the spread lands on, lowercase. */
	readonly tagName: string;
	/** The spread is the component's props rest binding; a spread of any other object carries none of a consumer's props. */
	readonly carriesProps?: true;
	readonly excludeNames: ReadonlyArray<string>;
	readonly destructuredNames: ReadonlyArray<string>;
	/** The class the element writes ahead of a spread-carried `class`: its module's style scope. */
	readonly leadingClass?: string;
	/** The element shows a spread-carried `value` in its content: a textarea its text, a select its option. */
	readonly showsValue?: true;
	/** The element stands in a block or a list row on the way, so it can appear long after its component does. */
	readonly late?: true;
};

/**
 * How many ELEMENTS one position renders in DOCUMENT order — a host counts
 * itself plus its whole subtree, so the number is what a preorder element walk
 * (the census) would meet, not a child index. `'unknown'` is the honest answer
 * whenever render time decides the number: a repeat's rows, an async boundary's
 * arm, a dynamic host that may be omitted, a branch whose arms disagree, or a
 * child component whose markup this module never saw.
 */
export type ModuleGraphInterfaceElementCount = number | 'unknown';

/**
 * Which constructs one exported component's whole reachable tree carries -
 * branches (`@if`/`@switch`), repeats (`@for`, and a host whose tag the render
 * may omit), async boundaries (`@try`), or none of them.
 *
 * They are named apart because they resolve apart. A branch's anchors are a
 * pair of comments a client-minted tree can count in its OWN fragment, the way
 * it already counts its elements, so `'branches'` still admits a mint. A
 * repeat's row count and an omittable host's presence are render-time facts, so
 * a client rebuilding a tree around one has no number to place its nodes
 * against. A boundary's settle bookkeeping has no row-relative reading at all,
 * so `'boundaries'` is the worst answer of the four.
 *
 * The answer is TRANSITIVE and computed in the component's own module, where
 * its chunks and the interfaces of the components it imports are both in hand:
 * a child behind an import contributes the same fact off its own interface, so
 * the recursion grounds out one module at a time.
 *
 * `'free'` is a proof, not an absence of evidence: `'unknown'` is the honest
 * answer whenever a chunk or a child's interface was not visible, and an
 * importer that cannot see a component's tree must refuse rather than assume -
 * an unseen chunk could hold a boundary, so `'unknown'` outranks `'branches'`.
 */
export type ModuleAsyncPlanes = {
	readonly async?: true;
	readonly held?: true;
	readonly chain?: true;
	/** A @try holds one without a `@pending`, and waits for it. */
	readonly blocking?: true;
	/** A component hands a sync computed the page does not send to a child that has async values. */
	readonly unsent?: true;
};

export type ModuleGraphInterfaceConstructReach =
	| 'free'
	| 'branches'
	| 'repeats'
	| 'boundaries'
	| 'unknown';

/**
 * Where a component's `{children}` hole sits among the elements around it, in
 * DOCUMENT-order element counts (each host counts its whole subtree), so an
 * importer can say — while compiling, never at render time — how many elements
 * stand beside the children it passes, before and after, in the element that holds them.
 *
 * The counts are of ELEMENTS only: static text and a `{text}` slot render no
 * element, so they do not shift the projected children. Anything whose element count render time decides answers
 * `'unknown'` and absorbs the whole side.
 *
 * `projectionInsideConstruct` says the hole is not in the component's root
 * chunk — it sits in a branch arm, an async arm, a repeat row, a dynamic host's
 * children, or a projection this component forwards to another component. The
 * counts still describe the hole's own chunk, but whether that chunk renders at
 * all is decided elsewhere, so a consumer must not treat them as a fixed
 * position in the served DOM. `projectionChunkId` names that chunk.
 *
 * `parentHostNodeId` is the host element the hole sits directly inside, in this
 * component's OWN id space. An importer prefixes it with the child edge's host
 * prefix to name the same element in page space, which is the only way markup
 * the importer wrote inside `{children}` can say which element it renders into.
 * Absent when the hole is at the chunk root, where the enclosing element is the
 * importer's own.
 */
export type ModuleGraphInterfaceProjection = {
	readonly elementsBeforeProjection: ModuleGraphInterfaceElementCount;
	readonly elementsAfterProjection: ModuleGraphInterfaceElementCount;
	readonly projectionInsideConstruct: boolean;
	readonly projectionChunkId?: string;
	readonly parentHostNodeId?: string;
};

export type SemanticSharedScope = ProtocolSharedScope;

export type SemanticSharedDependency = {
	readonly definitionId: string;
	readonly definitionName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
};

export type SemanticSharedReturnProperty =
	| {
			readonly kind: 'graph';
			readonly name: string;
			readonly source: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			readonly sourceSpan?: SourceSpan;
	  }
	| {
			readonly kind: 'method';
			readonly name: string;
			readonly source: string;
			readonly sourceSpan?: SourceSpan;
			/** Written `async`, so the inlined body is an async function. */
			readonly async?: true;
			/** Where the factory's own functions the source holds a copy of stand. */
			readonly usedSpans?: ReadonlyArray<SourceSpan>;
			/** Names the body reads that nothing in its own file binds, so they are globals wherever the body is copied. */
			readonly globalNames?: ReadonlyArray<string>;
			/** Names the body reads that are declared in the `shared()` factory around it. */
			readonly factoryLocals?: ReadonlyArray<string>;
			/** The method's body as statements and its parameter names, for native builds only (`nativeFacts`). */
			readonly nativeStatements?: ReadonlyArray<SemanticHandlerStatement>;
			readonly parameters?: ReadonlyArray<string>;
	  }
	| {
			// A function-typed placeholder on the returned object: a slot the widget
			// root fills with its own callback prop. It never becomes a graph node,
			// so it has no initial value and never reaches the payload.
			readonly kind: 'callback-slot';
			readonly name: string;
			readonly source: string;
			readonly sourceSpan?: SourceSpan;
	  };

// `checkbox.onChange?.(next)` inside a factory method: the call site that a
// dispatching handler routes to the enclosing widget root's callback prop.
export type SemanticSharedCallbackInvocation = {
	readonly definitionId: string;
	readonly slotName: string;
	// The authored callee text (`checkbox.onChange`), which the inlined method
	// body still spells inside the handler symbol that calls the method.
	readonly calleeSource: string;
	readonly sourceSpan?: SourceSpan;
};

// `checkbox.onChange = onChange` in the widget root: the compile-time routing
// fact that this component's callback prop fills that slot. Comptime only —
// it emits no runtime seed.
export type SemanticSharedCallbackBinding = {
	readonly definitionId: string;
	readonly slotName: string;
	readonly componentName: string;
	readonly propName: string;
	readonly sourceSpan?: SourceSpan;
};

/** One module-scope declaration of the file a shared() factory was written in. */
export type SemanticSharedModuleDeclaration = {
	readonly names: ReadonlyArray<string>;
	/** The declaration as authored, without an `export` keyword. */
	readonly source: string;
	/** Its value can change at run time, so a copy per handler module would not be the one value the file holds. */
	readonly stateful?: true;
};

export type SemanticSharedDefinition = {
	readonly id: string;
	readonly name: string;
	readonly exportedName: string;
	readonly scope?: SemanticSharedScope;
	readonly factorySource: string;
	readonly dependencies?: ReadonlyArray<SemanticSharedDependency>;
	readonly returnProperties?: ReadonlyArray<SemanticSharedReturnProperty>;
	/**
	 * The module scope the factory's expressions were written in, narrowed to
	 * what `factorySource` names. A module that serves a page by copying one of
	 * those expressions rebases these specifiers onto its own path and emits
	 * them beside the copy; without them the copy names nothing.
	 * Specifiers are relative to the defining file, which `id` spells.
	 */
	readonly factoryModuleImports?: ReadonlyArray<SemanticModuleImport>;
	readonly factoryModuleScope?: ReadonlyArray<SemanticSharedModuleDeclaration>;
	/**
	 * The state node an instance IS, when the factory returns exactly one state
	 * object's fields under their own names and nothing else. Only then does the
	 * instance have a value to pass whole, such as `flip(s)`.
	 */
	readonly instanceGraphNodeId?: string;
	/**
	 * A subtree definition adopted from a module none of whose components uses
	 * it: its widget root is in the importing modules, which root it by the same
	 * rule a declaring module would.
	 */
	readonly rootedByImporters?: true;
	readonly sourceSpan?: SourceSpan;
};

export type SemanticSharedInstance = {
	readonly definitionId: string;
	readonly definitionName: string;
	readonly localName: string;
	// The component whose body resolved the definition; subtree scope needs it to
	// decide which composed instances belong to one rendered widget.
	readonly componentName?: string;
	/** The definition whose factory resolved this one. */
	readonly composedBy?: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
};

export type SemanticRowLocalReads = {
	readonly componentName: string;
	readonly name: string;
	readonly reads: ReadonlyArray<SemanticGraphDependency>;
	/** Set when a local in the chain has no definition to follow; the row value is refused. */
	readonly unfollowed?: true;
	/** Declared in a row's own body, so it has no meaning outside that row. */
	readonly inRow?: true;
};

export type SemanticGraphDependency = {
	readonly source: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	/** Text only: the control showing it writes this state from its own handler. */
	readonly writtenByControl?: true;
	/** Read only by an enclosing @if or @switch test, so the arm's value is computed only where it shows. */
	readonly armGuard?: true;
	/** The local name the read starts from and the member names read on it, from the read's syntax. */
	readonly local: SemanticGraphReadLocal;
};

export type SemanticGraphReadLocal = {
	readonly name: string;
	readonly members: ReadonlyArray<string>;
};

export type SemanticHostNode = {
	readonly id: string;
	readonly tagName: string;
	/** An input's type in lower case when it is written and not `text`; `unknown` when only the page knows it. */
	readonly inputType?: string;
	/** An input written `readonly`, so a visitor never types in it. */
	readonly inputReadonly?: true;
	/** Where the element is written; native builds name it in their refusals. */
	readonly sourceSpan?: SourceSpan;
	// Present when the element renders inside an @try/@pending/@catch arm:
	// the boundary owns the element's coordinates (D3 arm-relative records).
	// asyncBoundaryArm is the arm index (0 = @try, 1 = @pending, 2 = @catch).
	readonly asyncBoundaryId?: string;
	readonly asyncBoundaryArm?: number;
};

export type SemanticKeyedRepeat = {
	readonly id: string;
	readonly parentHostNodeId: string;
	// A repeat written inside a child component's `{children}` renders into the
	// element that child wraps the hole in, not into the enclosing element of the
	// markup that wrote it. Set when that retarget happened: the parent host above
	// is the child's, in page space, and these are how many elements the child
	// renders in front of the hole and behind it, and which element the OWNER's own
	// markup encloses the rows in. Where only the render knows a count, the one in
	// front says so and the one behind is left out.
	readonly projectedElementsBefore?: number | 'unknown';
	readonly projectedElementsAfter?: number;
	readonly ownerHostNodeId?: string;
	// Present when the repeat renders inside an @try/@pending/@catch arm: the
	// boundary owns the repeat's async collection read.
	readonly asyncBoundaryId?: string;
	readonly rowHostNodeId?: string;
	readonly itemName: string;
	// A destructured header (`const [key, value]`): each name it binds and its path on the item `itemName` names.
	readonly itemAliases?: ReadonlyArray<{
		readonly name: string;
		readonly path: ReadonlyArray<string>;
	}>;
	// The destructuring as written, which diagnostics show in place of the compiler's item name.
	readonly itemPattern?: string;
	readonly indexName?: string;
	readonly collectionSource: string;
	/** The collection as the author wrote it, when `collectionSource` has the locals of a row or branch replaced by their definitions. */
	readonly writtenCollectionSource?: string;
	readonly collectionGraphNodeId?: string;
	readonly collectionPath: ReadonlyArray<string>;
	/** The collection as a tree (native builds only). */
	readonly collectionExpression?: SemanticExpression;
	/** Where the collection is written, which finds it when no row element does (native builds, and pages with server-only props). */
	readonly collectionSpan?: SourceSpan;
	readonly keySource: string;
	// Empty means the item ITSELF is the key (`key row`), which a list of scalars
	// is; `indexKey` is what says a row has no data identity at all.
	readonly keyPath: ReadonlyArray<string>;
	// A key joined from the item's fields; `keyPath` is then empty and is not the key.
	readonly keyParts?: ProtocolRepeatKeyParts;
	readonly indexKey?: true;
	// A @for inside another @for's row renders once per enclosing row.
	readonly enclosingRepeatId?: string;
	// Set when the collection is a path on the enclosing row item (`group.items`).
	readonly enclosingItemPath?: ReadonlyArray<string>;
	// Set when a row's top level is not exactly one element: the browser tracks each row between row comments.
	readonly rowRange?: true;
	/** The row holds a form field, or else an `@if` or `@switch` below its own ones, itself or in a component. */
	readonly rowHolds?: 'field' | 'branches';
};

// A reactive branch site (@if or @switch) sharing the unified document-order
// comment-anchor allocator with async boundaries.
export type SemanticBranchSite = {
	readonly id: string;
	readonly kind: 'if' | 'switch';
	readonly armCount: number;
	readonly testSource: string;
	// Set when the condition recombined reads the graph cannot name on their own
	// (`!open`, `a === b`, `list.includes(x)`) into one synthetic computed. The
	// site tests THAT node; `testSource` stays the authored text so a diagnostic
	// quotes what the file says rather than a generated name.
	readonly testComputedGraphNodeId?: string;
	/** The graph path `a.b` a bare test written `a?.b`, `a!.b` or `(a as T).b` reads; `testSource` keeps the authored text. */
	readonly testReadPath?: string;
	/** A plain `@if` test as a tree; absent for chains and `@switch`. */
	readonly testExpression?: SemanticExpression;
	/**
	 * A plain `@if` whose test only asks whether one local is null or undefined
	 * (`x === null`, `x != null`, `!x`, `x`): the local, and the arm shown while it holds a value.
	 */
	readonly presenceTest?: { readonly name: string; readonly presentArm: 0 | 1 };
	/**
	 * For an `@else if` chain or a `@switch` (native builds only): one test per arm in arm order, `null` for the `@else` or
	 * `@default` arm. A `@switch` case's test is `discriminant === case`.
	 */
	readonly armTestExpressions?: ReadonlyArray<SemanticExpression | null>;
	// An `@else if` chain or a non-literal-case `@switch` answers its arm index here, evaluated in place of `testSource`.
	readonly armIndexSource?: string;
	/** An `@else if` chain inside another branch's arm: its index has no answer while that arm is off. */
	readonly insideArm?: true;
	// The test reads an enclosing row's item, whose name shadows a graph binding.
	readonly testReadsRowItem?: true;
	// The innermost keyed @for whose row holds the site: each row takes its own arm.
	readonly keyedRepeatId?: string;
	readonly anchorOrder: number;
	// Inside an @try arm: excluded from the page comment-anchor stream; flip
	// wiring (if any) lives in the owning boundary's arm coordinate space.
	readonly asyncBoundaryId?: string;
	// Arm index inside the owning boundary (0 = @try, 1 = @pending, 2 = @catch).
	readonly asyncBoundaryArm?: number;
	readonly armTests?: ReadonlyArray<unknown>;
	// Set when the test reads only props and literals, so each caller's props decide the arm.
	readonly propTest?: SemanticPropTest;
	/** `propTest` for a test that also reads state, each state written as its constant start; Node builds only. */
	readonly startTest?: SemanticPropTest;
	// The component body the condition was authored in. Without it the test text
	// resolves module-wide and a bare instance local matches a same-named local
	// declared in a sibling component (defect 46). Absent outside every component.
	readonly componentName?: string;
	/** Where the `@if` or `@switch` keyword is written. */
	readonly keywordSpan?: SourceSpan;
};

export type SemanticSyncPolicyCondition =
	| {
			readonly type: 'and';
			readonly conditions: ReadonlyArray<SemanticSyncPolicyCondition>;
	  }
	| {
			readonly type: 'or';
			readonly conditions: ReadonlyArray<SemanticSyncPolicyCondition>;
	  }
	| {
			readonly type: 'not';
			readonly condition: SemanticSyncPolicyCondition;
	  }
	| {
			readonly type: 'graph-truthy';
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			/** When present, the read must equal this value rather than be truthy. */
			readonly equals?: string | number | boolean | null;
	  }
	| {
			readonly type: 'constant-truthy';
			readonly value: unknown;
	  }
	| {
			readonly type: 'event-equals';
			readonly field: string;
			readonly value: unknown;
	  }
	| {
			readonly type: 'submits-in-place';
			readonly methods?: ReadonlyArray<'post' | 'get'>;
	  };

export type SemanticSyncPolicyAction = 'preventDefault' | 'stopPropagation';

export type SemanticSyncPolicyBranch = {
	readonly when: SemanticSyncPolicyCondition;
	readonly actions: ReadonlyArray<SemanticSyncPolicyAction>;
};

export type SemanticSyncPolicy =
	| SemanticSyncPolicyBranch
	| {
			readonly branches: ReadonlyArray<SemanticSyncPolicyBranch>;
	  };

/** Another name a handler's source gives a state, or a variable of the handler (`own`), because both have the same one. */
export type HandlerSpelling = {
	readonly name: string;
	readonly spelling: string;
	readonly own?: true;
	/** Where the file has the names that got this spelling. */
	readonly at: ReadonlyArray<number>;
};

export type SemanticEvent = {
	readonly id: string;
	readonly hostNodeId: string;
	readonly eventName: string;
	// The component whose markup wrote the handler, so its names resolve to that component's bindings.
	readonly componentName?: string;
	// One handler per event attribute; absent when the attribute carries no value.
	readonly handlerSource?: string;
	readonly handlerSpan?: SourceSpan;
	// Body-local definitions spliced into `handlerSource`; their reads are the handler's too.
	readonly handlerDefinitionSpans?: ReadonlyArray<SourceSpan>;
	readonly handlerSpellings?: ReadonlyArray<HandlerSpelling>;
	// `@catch (error, reset)` reset names the handler calls, with the boundary each resets.
	readonly handlerCatchResets?: ReadonlyArray<{
		readonly name: string;
		readonly boundaryId: string;
	}>;
	// An async handler's rejection renders in this boundary's `@catch`: the nearest one whose @try arm holds the element.
	readonly handlerCatchBoundaryId?: string;
	/** The handler is an `async` function written here. */
	readonly handlerIsAsync?: true;
	/** The handler can hand back a promise: it is async, or it returns a value that may be one. */
	readonly handlerReturnsPromise?: true;
	/** The handler's result is out of sight here (a received prop, an imported or computed function), so it may reject. */
	readonly handlerMayReject?: true;
	// Such a handler's rejection is caught by the dispatcher and shown in this boundary's `@catch`.
	readonly dispatchCatchBoundaryId?: string;
	/** The handler is the component's own prop of this name, handed to the element as is (`onSubmit={props.onSave}`). */
	readonly relayedPropName?: string;
	readonly handlerParameters: ReadonlyArray<string>;
	/** The element sits in a keyed row of the component that wrote it. */
	readonly inKeyedRow?: true;
	/** The inline handler's body as statements, for hosts that run handlers as data; absent for a named or relayed handler. */
	readonly handlerStatements?: ReadonlyArray<SemanticHandlerStatement>;
	readonly hasSyncPolicyCandidate: boolean;
	readonly syncPolicy?: SemanticSyncPolicy;
	/** A submit event whose form has a submit control with an author-written aria-disabled, which a submitting form then leaves alone. */
	readonly authoredSubmitAriaDisabled?: true;
	/**
	 * No handler: a form that may post, inside a `@try` with a `@catch`, which the runtime sends in place; `keep` when a
	 * field in it is bound. `navigate`: any other form a GET submit may leave, whose GET submits are followed in place.
	 */
	readonly inPlaceSubmit?: 'reset' | 'keep' | 'navigate';
	/** The properties of the event's form field this handler reads or writes. */
	readonly fieldReads?: ReadonlyArray<FieldProperty>;
	/** Whether the handler may run for what a browser put back in a field; absent when the build cannot tell. */
	readonly refill?: boolean;
	/** This handler may write a state that field shows after its own run or only at times, so whose write it paints has to be noted. */
	readonly notesFieldWrites?: true;
	/** This handler writes states its own field shows, though perhaps not as typed: once it has, the field shows them again. */
	readonly fieldFollows?: FieldFollows;
};

/** The property a field shows, and the states behind it that its handler writes. */
export type FieldFollows = {
	readonly property: 'value' | 'checked';
	readonly graphNodeIds: ReadonlyArray<string>;
};

/** A value a component body waits for, with the error to give when the browser needs it. */
export type AwaitedInBody = {
	readonly componentName?: string;
	/** The state that starts from it. */
	readonly stateName?: string;
	readonly diagnostic: SemanticGraphDiagnostic;
};

export type SemanticGraphDiagnostic = CompilerDiagnostic & {
	readonly code:
		| 'MARKLESS_PARSE_ERROR'
		| 'MARKLESS_BLOCK_SIBLING_NODES'
		| 'MARKLESS_UI_IMPORT_SHAPE'
		| 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED'
		| 'MARKLESS_FRAMEWORK_API_ALIAS_UNSUPPORTED'
		| 'MARKLESS_DIRECT_EVAL_UNSUPPORTED'
		| 'MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER'
		| 'MARKLESS_STORAGE_KEY_STATIC'
		| 'MARKLESS_STORAGE_EXTRA_ARGUMENT'
		| 'MARKLESS_STATE_MODULE_SCOPE'
		| 'MARKLESS_STATE_CREATION_SITE_UNSTABLE'
		| 'MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED'
		| 'MARKLESS_STATE_CROSS_MODULE_IMPORT'
		| 'MARKLESS_STATE_NESTED_CREATION'
		| 'MARKLESS_COMPUTED_DEPENDENCY_CYCLE'
		| 'MARKLESS_COMPUTED_READS_RENDER_LOCAL'
		| 'MARKLESS_HANDLER_READS_RENDER_LOCAL'
		| 'MARKLESS_HANDLER_WRITES_RENDER_LOCAL'
		| 'MARKLESS_ASYNC_POST_AWAIT_READ'
		| 'MARKLESS_ASYNC_POST_FORM_LEAVES_PAGE'
		| 'MARKLESS_ASYNC_INPUT_BESIDE_VALUE'
		| 'MARKLESS_ASYNC_ARIA_BUSY_MANAGED'
		| 'MARKLESS_ASYNC_BOUNDARY_REQUIRED'
		| 'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED'
		| 'MARKLESS_PROJECTED_REPEAT_HOLE_REPEATED'
		| 'MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT'
		| 'MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE'
		| 'MARKLESS_STATE_FUNCTION_UNSERIALIZABLE'
		| 'MARKLESS_STATE_INITIAL_ASYNC_VALUE'
		| 'MARKLESS_AWAITED_VALUE_IN_BODY'
		| 'MARKLESS_STATE_CLASS_METHOD_CALL'
		| 'MARKLESS_STATE_CLASS_METHOD_UNBOUND'
		| 'MARKLESS_TYPE_STRIP_PARAMETER_PROPERTY'
		| 'MARKLESS_STATE_WRITE_IN_TEMPLATE'
		| 'MARKLESS_STATE_WRITE_IN_COMPUTED'
		| 'MARKLESS_SHARED_DEFINITION_CYCLE'
		| 'MARKLESS_SHARED_CALL_UNRESOLVED'
		| 'MARKLESS_SHARED_CALL_UNBOUND'
		| 'MARKLESS_SHARED_REFERENCE_SHADOWED'
		| 'MARKLESS_SHARED_NAMESPACE_REFERENCE'
		| 'MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT'
		| 'MARKLESS_SHARED_RETURN_UNNAMED'
		| 'MARKLESS_SHARED_SEED_UNRESOLVED_VALUE'
		| 'MARKLESS_SHARED_SCOPE_INVALID'
		| 'MARKLESS_SHARED_SCOPE_RENAMED'
		| 'MARKLESS_SHARED_STORAGE_SCOPE'
		| 'MARKLESS_SHARED_FAMILY_SCOPE_IMPLICIT'
		| 'MARKLESS_SHARED_SUBTREE_ROOT_MISSING'
		| 'MARKLESS_SHARED_SUBTREE_SPLIT'
		| 'MARKLESS_ELEMENT_HANDLE_REQUIRED'
		| 'MARKLESS_ELEMENT_ONLY_ATTRIBUTE_MISPLACED'
		| 'MARKLESS_ELEMENT_HANDLE_DUPLICATE'
		| 'MARKLESS_ELEMENT_HANDLE_PLURAL_IDREF'
		| 'MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED'
		| 'MARKLESS_ELEMENT_HANDLE_UNBOUND'
		| 'MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED'
		| 'MARKLESS_ELEMENT_HANDLE_MAYBE_ABSENT'
		| 'MARKLESS_ELEMENT_HANDLE_ARRAY_OPTIONAL'
		| 'MARKLESS_ELEMENT_MODULE_SCOPE'
		| 'MARKLESS_DEVICE_WEB_ABSENT'
		| 'MARKLESS_ELEMENT_HANDLE_RENDER_READ'
		| 'MARKLESS_ROSTER_COUNT_NOT_A_NUMBER'
		| 'MARKLESS_ELEMENT_HANDLE_IDREF_UNBOUND'
		| 'MARKLESS_ELEMENT_HANDLE_IDREF_COMPOSITE'
		| 'MARKLESS_ELEMENT_HANDLE_IDREF_ROW_OWNED'
		| 'MARKLESS_ELEMENT_HANDLE_IDREF_WIDGET_ROOT'
		| 'MARKLESS_ELEMENT_HANDLE_IDREF_ID_CONFLICT'
		| 'MARKLESS_ELEMENT_OWN_ID_CHANGES'
		| 'MARKLESS_ELEMENT_OWN_ID_HIDDEN'
		| 'MARKLESS_ELEMENT_OWN_ID_PER_ARM'
		| 'MARKLESS_CSS_ANCHOR_ATTRIBUTE'
		| 'MARKLESS_ATTACH_HOST_ELEMENT_REQUIRED'
		| 'MARKLESS_DETACHED_CONTENT_DYNAMIC'
		| 'MARKLESS_ROW_BEHAVIOR_INPUT_UNSUPPORTED'
		| 'MARKLESS_GLOBAL_EVENT_UNKNOWN'
		| 'MARKLESS_GLOBAL_EVENT_IN_ROW'
		| 'MARKLESS_GLOBAL_EVENT_PASSIVE_PREVENT'
		| 'MARKLESS_OVERLAY_VALUE_UNSUPPORTED'
		| 'MARKLESS_OVERLAY_HOST_ELEMENT_REQUIRED'
		| 'MARKLESS_EVENT_HANDLER_NOT_A_FUNCTION'
		| 'MARKLESS_CALLBACK_PROP_ARITY_UNSUPPORTED'
		| 'MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED'
		| 'MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED'
		| 'MARKLESS_COMPONENT_SPREAD_UNSUPPORTED'
		| 'MARKLESS_CALLBACK_SLOT_SOURCE_UNSUPPORTED'
		| 'MARKLESS_CALLBACK_SLOT_UNBOUND'
		| 'MARKLESS_EVENT_SPREAD_UNSUPPORTED'
		| 'MARKLESS_SPREAD_STATIC_SNAPSHOT'
		| 'MARKLESS_ATTRIBUTE_OBJECT_VALUE'
		| 'MARKLESS_ATTRIBUTE_DUPLICATE'
		| 'MARKLESS_STYLE_OBJECT_UNSUPPORTED'
		| 'MARKLESS_SYNC_POLICY_UNEXTRACTABLE'
		| 'MARKLESS_SYNC_POLICY_SECOND_CANCEL'
		| 'MARKLESS_REPEAT_KEY_REQUIRED'
		| 'MARKLESS_REPEAT_KEY_IS_INDEX'
		| 'MARKLESS_REPEAT_KEY_UNSTABLE'
		| 'MARKLESS_REPEAT_ITEM_PATTERN_UNSUPPORTED'
		| 'MARKLESS_REPEAT_COLLECTION_UNREADABLE'
		| 'MARKLESS_REPEAT_ROWS_FROZEN'
		| 'MARKLESS_REPEAT_ROW_HANDLERS_UNWIRED'
		| 'MARKLESS_BRANCH_ELSE_SPELLING'
		| 'MARKLESS_CONTROL_FLOW_SPELLING'
		| 'MARKLESS_ASYNC_ARM_ORDER'
		| 'MARKLESS_ASYNC_CATCH_WITHOUT_TRY'
		| 'MARKLESS_HTML_COMMENT_SHOWN'
		| 'MARKLESS_CATCH_ERROR_FIELD_LOST'
		| 'MARKLESS_BARE_ARM_INTERPOLATION'
		| 'MARKLESS_TEMPLATE_AS_VALUE'
		| 'MARKLESS_ELEMENTS_OUTSIDE_COMPONENT'
		| 'MARKLESS_SUBMODULE_UNSUPPORTED'
		| 'MARKLESS_COMPONENT_BLOCK_SPELLING'
		| 'MARKLESS_COMPONENT_TAG_UNRESOLVED'
		| 'MARKLESS_COMPONENT_PROP_TAG_UNSUPPORTED'
		| 'MARKLESS_ALLOW_ERROR_UNSUPPRESSIBLE'
		| 'MARKLESS_ALLOW_REASON_REQUIRED'
		| 'MARKLESS_ALLOW_STALE'
		| 'MARKLESS_CALL_WRITES_ASSUMED'
		| 'MARKLESS_ROW_VALUE_LOCAL_UNFOLLOWED'
		| 'MARKLESS_BODY_CHANGE_NOT_REPEATED'
		| 'MARKLESS_TIMER_IN_BODY'
		| 'MARKLESS_PAGE_TITLE_IGNORED'
		| 'MARKLESS_ELEMENT_NESTING_BROKEN'
		| 'MARKLESS_SHARED_SETTER_UNSUPPORTED'
		| 'MARKLESS_SHARED_THIS_UNSUPPORTED'
		| 'MARKLESS_SHARED_IMPORT_UNKNOWN'
		| 'MARKLESS_SHARED_METHOD_IN_MARKUP'
		| 'MARKLESS_SHARED_RETURNS_TWICE';
	// The external TSUI parser fails before the graph pass runs; that diagnostic carries phase 'parse'.
	readonly phase: 'parse' | 'semantic-graph' | 'sync-policy';
	readonly passId: 'tsrx-semantic-graph';
};

/** A member path below an argument that a function writes; `[]` is the whole value. */
export type ParameterWrite = {
	readonly path: ReadonlyArray<string>;
	/** The function hands this value to code the analysis cannot see, so the write is assumed. */
	readonly assumed?: true;
};

/** What a function writes below each value it is passed, by argument position. */
export type FunctionParameterWrites = {
	readonly parameters: ReadonlyArray<ReadonlyArray<ParameterWrite>>;
	/** Every argument from `parameters.length` on, when the last parameter is a rest parameter. */
	readonly rest?: ReadonlyArray<ParameterWrite>;
	/** Set only for a class: the methods that change the instance they are called on. */
	readonly changingMethods?: ReadonlyArray<string>;
};

/** The functions and classes an exported object or list holds, by the name each is read under. */
export type HeldFunctions = { readonly members: ModuleFunctionWrites };

export type ModuleFunctionWrites = {
	readonly [name: string]: FunctionParameterWrites | HeldFunctions;
};

/** An export that stands for one of another module: `name` is `*` for all of it, `path` the members read below it. */
export type PassedOnExport = {
	readonly from: { readonly specifier: string; readonly name: string };
	readonly path?: ReadonlyArray<string>;
};

export type UnlinkedFunctionExport =
	| FunctionParameterWrites
	| PassedOnExport
	| { readonly members: { readonly [name: string]: UnlinkedFunctionExport } };

/** The functions and classes a module exports, as far as its own source tells. */
export type ModuleFunctionExports = {
	readonly writes: ModuleFunctionWrites;
	/** Exports that are, or hold, something another module declares. */
	readonly passedOn: { readonly [name: string]: UnlinkedFunctionExport };
	/** The modules of each `export *`. */
	readonly passedOnWhole: ReadonlyArray<string>;
};

/** State handed to a function call that changes it in place before the call returns. */
export type PassedStateWrite = {
	/** The argument and callee as authored, which the lowering finds the call by. */
	readonly argument: string;
	readonly argumentIndex: number;
	readonly callee: string;
	readonly assumed?: true;
};

/** Where the file has the argument and the callee of a `PassedStateWrite`. */
export type PassedPlace = { readonly argument: number; readonly callee: number };

/** `+=` and the like: an assignment that reads what it replaces. */
export type CompoundAssignmentOperator = Exclude<AssignmentOperator, '='>;

/** The plain value an expression is written as; no `value` for `undefined`. */
export type PlainValue = { readonly value?: string | number | boolean | null };

export type SemanticStateWrite = {
	/** The path written, without the casts, `!` and parentheses the code may put in it. */
	readonly target: string;
	/** The target as the code spells it, where that differs. */
	readonly authoredTarget?: string;
	readonly sharedDefinitionId?: string;
	readonly targetSpan?: SourceSpan;
	readonly writeScope?: 'component' | 'handler' | 'helper' | 'computed' | 'module';
	readonly componentName?: string;
	readonly operation: 'assign' | 'update' | 'call' | 'delete';
	readonly assignmentOperator?: CompoundAssignmentOperator;
	readonly valueSource?: string;
	/** Set when the assigned value is written out as a plain value. */
	readonly plainValue?: PlainValue;
	readonly valueSpan?: SourceSpan;
	readonly optional?: boolean;
	readonly prefix?: boolean;
	readonly updateOperator?: UpdateOperator;
	readonly method?: string;
	readonly argumentSources?: ReadonlyArray<string>;
	/** Set when the target is rooted in the item of an enclosing keyed `@for`; names that repeat. */
	readonly rowRepeatId?: string;
	/** Set when the target reaches that row's item as `list[index]`: the path written below the item. */
	readonly rowItemPath?: ReadonlyArray<string>;
	/** Set when the target is rooted in a local declared inside a nested function. */
	readonly through?: SemanticWriteThrough;
	/** `Object.assign(target, ...sources)`: `target` is the first argument, `argumentSources` the rest. */
	readonly objectAssign?: true;
	/** `target` is the path a function call writes below the state passed to it. */
	readonly passedTo?: PassedStateWrite;
	readonly passedAt?: PassedPlace;
	/** The target is in a browser object such as `document`, and nothing that could show it reads it. */
	readonly unshownBrowserObject?: true;
};

/**
 * What a local declared in a handler, callback or attach body holds when a write
 * goes through it, decided from the binding its name resolves to.
 *
 * - `local`: a value of its own, so the write is plain JavaScript.
 * - `path`: the object at a static state path (`const p = user.profile`); `path`
 *   is the written member path below it.
 * - `element`: one element of a state array (a `for...of` variable, a `find()`
 *   result, an array-callback parameter). `local` names the variable holding the
 *   element; `path` is the member path inside it.
 *   `enclosing` is present when that array lives inside an element of an
 *   enclosing state array (`row.seats` inside `for (const row of rows)`).
 * - `untracked`: state reached in a way no graph path can name.
 */
/** `warns`: builds passed over this shape before it was followed, so where it cannot be written the build only warns. */
export type SemanticWriteThrough = { readonly warns?: true } & (
	| { readonly kind: 'local'; readonly local: string }
	| {
			readonly kind: 'path';
			readonly local: string;
			readonly target: string;
			readonly path: ReadonlyArray<string>;
	  }
	| {
			readonly kind: 'element';
			readonly local: string;
			readonly collection: string;
			readonly path: ReadonlyArray<string>;
			readonly enclosing?: ReadonlyArray<EnclosingWriteElement>;
	  }
	| {
			readonly kind: 'untracked';
			readonly local: string;
			readonly reason:
				| 'conditional'
				| 'copy'
				| 'destructured'
				| 'dynamic-key'
				| 'enclosing-rebound'
				| 'flattened'
				| 'map-entry'
				| 'nested-element'
				| 'nested-unknown'
				| 'object-member'
				| 'reassigned'
				| 'row-item';
			readonly source: string;
			/** `enclosing-rebound`: the enclosing loop name that no longer holds its element at the write. */
			readonly enclosingLocal?: string;
	  }
);

/** A local holding an element of an enclosing array, and the path from it to the next array in, outermost first. */
export type EnclosingWriteElement = {
	readonly local: string;
	readonly path: ReadonlyArray<string>;
};

export type SemanticStateRead = {
	readonly source: string;
	readonly sharedDefinitionId?: string;
	readonly bindingId?: string;
	readonly componentName?: string;
	readonly sourceSpan?: SourceSpan;
	/** A handler in a component that renders itself reads its prop through this computed, which follows the prop. */
	readonly followed?: { readonly followedProp: string; readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
};

export type SemanticTemplateBindingTarget = NonNullable<
	ProtocolViewPayload['domUpdates'][number]['target']
>;

export type SemanticGraphAlias = {
	readonly name: string;
	readonly target: string;
	readonly bindingId?: string;
	readonly componentId?: string;
	readonly componentName?: string;
	readonly propPath?: ReadonlyArray<string>;
	readonly sharedDefinitionId?: string;
	readonly excludedPaths?: ReadonlyArray<ReadonlyArray<string>>;
	readonly defaultSource?: string;
	readonly declarationKind?: SemanticGraphBinding['declarationKind'];
	readonly sourceSpan?: SourceSpan;
};

/**
 * What a function or computed can give, read off its syntax for native builds: the literals a value can be, an object's
 * fields, an array's elements, or a call to a function the build resolves by name. Anything else is unknown.
 */
export type SemanticValueSet =
	| { readonly kind: 'literals'; readonly values: ReadonlyArray<string | number | boolean | null> }
	| { readonly kind: 'object'; readonly fields: Readonly<Record<string, SemanticValueSet>> }
	| { readonly kind: 'array'; readonly elements: SemanticValueSet }
	| { readonly kind: 'call'; readonly callee: string }
	| { readonly kind: 'unknown' };

/** A top-level `function` of a module: what a native build inlines where an expression calls it. */
export type SemanticModuleFunction = {
	readonly name: string;
	/** The names other modules import it by (`export function`, `export { name as alias }`). */
	readonly exportNames: ReadonlyArray<string>;
	readonly native: {
		readonly parameters: ReadonlyArray<string>;
		/** Its body; a defaulted parameter `p = d` starts it as `let p = p ?? d`. */
		readonly statements: ReadonlyArray<SemanticFunctionStatement>;
	};
	/** Its body as handler statements, for a call made for what it does (`focusIntoSurface(...)`) rather than its value. */
	readonly effects?: ReadonlyArray<SemanticHandlerStatement>;
	/** What it can return (an async function: what its promise settles to). */
	readonly returns?: SemanticValueSet;
};

/** A top-level `const` of a module that no statement writes through: what a native build reads where a name reads it. */
export type SemanticModuleConstant = {
	readonly name: string;
	/** The names other modules import it by. */
	readonly exportNames: ReadonlyArray<string>;
	readonly value: SemanticExpression;
	readonly span?: SourceSpan;
};

/** One statement of a module function's body, as a native build evaluates it where the function is called. */
export type SemanticFunctionStatement =
	/** `const name = value` or `let name = value` (`let name;` is `undefined`). */
	| { readonly kind: 'let'; readonly name: string; readonly value: SemanticExpression }
	/** `name = value`, `name += value`, `name++`: a write to a local of the function. */
	| { readonly kind: 'set'; readonly name: string; readonly value: SemanticExpression }
	/** `name.push(value)` on a local array. */
	| { readonly kind: 'push'; readonly name: string; readonly value: SemanticExpression }
	/** `callee(...)` by a bare name, for its effect: `setTimeout(...)`, or a promise executor's `resolve(value)`. */
	| {
			readonly kind: 'call';
			readonly callee: string;
			readonly arguments: ReadonlyArray<SemanticExpression>;
	  }
	| {
			readonly kind: 'if';
			readonly test: SemanticExpression;
			readonly whenTrue: ReadonlyArray<SemanticFunctionStatement>;
			readonly whenFalse: ReadonlyArray<SemanticFunctionStatement>;
	  }
	/** `for (const name of list)`. */
	| {
			readonly kind: 'each';
			readonly name: string;
			readonly list: SemanticExpression;
			readonly body: ReadonlyArray<SemanticFunctionStatement>;
	  }
	/** `for (let name = 0; name < over.length; name++)`: a loop over an array's indices. */
	| {
			readonly kind: 'count';
			readonly name: string;
			readonly over: SemanticExpression;
			readonly body: ReadonlyArray<SemanticFunctionStatement>;
	  }
	/** `return value` (`return;` is `undefined`). */
	| { readonly kind: 'return'; readonly value: SemanticExpression }
	| { readonly kind: 'unsupported'; readonly construct: string };

/** A value as a tree a native host evaluates with JavaScript meaning; names are the component's bindings. */
export type SemanticExpression =
	| { readonly kind: 'read'; readonly name: string }
	| {
			readonly kind: 'literal';
			readonly value: string | number | boolean | null;
			/** Written `undefined`, which a native value spells as null. */
			readonly undefined?: true;
	  }
	| {
			readonly kind: 'unary';
			readonly operator: '!' | '-' | '+' | 'typeof';
			readonly value: SemanticExpression;
	  }
	| {
			readonly kind: 'binary';
			readonly operator:
				| '+'
				| '-'
				| '*'
				| '/'
				| '%'
				| '==='
				| '!=='
				| '<'
				| '<='
				| '>'
				| '>=';
			readonly left: SemanticExpression;
			readonly right: SemanticExpression;
	  }
	| {
			readonly kind: 'logical';
			readonly operator: '&&' | '||' | '??';
			readonly left: SemanticExpression;
			readonly right: SemanticExpression;
	  }
	| {
			readonly kind: 'conditional';
			readonly test: SemanticExpression;
			readonly consequent: SemanticExpression;
			readonly alternate: SemanticExpression;
	  }
	| { readonly kind: 'template'; readonly parts: ReadonlyArray<string | SemanticExpression> }
	/** `optional`: the read is in an optional chain at or after a `?.`, so a nullish object gives undefined. */
	| {
			readonly kind: 'member';
			readonly object: SemanticExpression;
			readonly property: string;
			readonly optional?: true;
	  }
	/** `object[index]` with an index that is not a literal. */
	| {
			readonly kind: 'index';
			readonly object: SemanticExpression;
			readonly index: SemanticExpression;
	  }
	| {
			readonly kind: 'call';
			readonly callee: string;
			readonly arguments: ReadonlyArray<SemanticExpression>;
	  }
	/** A call to a function by its bare name that is not a builtin: a module-level function, this module's or an imported one. */
	| {
			readonly kind: 'apply';
			readonly callee: string;
			readonly arguments: ReadonlyArray<SemanticExpression>;
	  }
	| {
			readonly kind: 'array';
			readonly items: ReadonlyArray<{
				readonly spread: boolean;
				readonly value: SemanticExpression;
			}>;
	  }
	| {
			readonly kind: 'object';
			readonly entries: ReadonlyArray<readonly [string, SemanticExpression]>;
	  }
	/** An object literal with spreads (`{ ...row, name }`): each part's own fields in order, a later key winning. */
	| { readonly kind: 'merge'; readonly parts: ReadonlyArray<SemanticExpression> }
	/** A method called on a value: an array's or string's (with JavaScript's meaning), or an element's, which a native build resolves itself. */
	| {
			readonly kind: 'method';
			readonly method: string;
			readonly object: SemanticExpression;
			readonly arguments: ReadonlyArray<SemanticExpression>;
	  }
	/** An arrow function passed to a method: its parameters read as names inside `body`. */
	| {
			readonly kind: 'lambda';
			readonly parameters: ReadonlyArray<string>;
			readonly body: SemanticExpression;
	  }
	/** `value instanceof HTMLElement` (or `Element`): whether the value is an element. */
	| { readonly kind: 'instanceof'; readonly value: SemanticExpression; readonly type: string }
	/** `new Callee(...)` by a bare name (`new FormData(form)`, `new Promise(...)`, `new Error(message)`). */
	| {
			readonly kind: 'new';
			readonly callee: string;
			readonly arguments: ReadonlyArray<SemanticExpression>;
	  }
	/** `await value`. */
	| { readonly kind: 'await'; readonly value: SemanticExpression }
	/** A function passed to `new` or to a call by bare name, with its statements (an expression body returns it). */
	| {
			readonly kind: 'function';
			readonly parameters: ReadonlyArray<string>;
			readonly body: ReadonlyArray<SemanticFunctionStatement>;
	  }
	/** A computed body's `const name = value`: `name` reads `value` inside `body`. */
	| {
			readonly kind: 'let';
			readonly name: string;
			readonly value: SemanticExpression;
			readonly body: SemanticExpression;
	  }
	/** Outside the tree: names what would need a script engine. */
	| { readonly kind: 'unsupported'; readonly construct: string };

/** One statement of a handler body: an assignment to a name (`x++` and `x += 1` arrive desugared), or what is not one. */
export type SemanticHandlerStatement =
	/** `target = value`, or `target.a.b = value` when `path` is set. */
	| {
			readonly kind: 'assign';
			readonly target: string;
			readonly path?: ReadonlyArray<string>;
			readonly value: SemanticExpression;
	  }
	/**
	 * `name(...)`, or `name.a.b(...)` when `path` is set: calls a function the component received (a callback prop) or a
	 * method of a shared instance. `optional` is `?.(`: an absent function is not called.
	 */
	| {
			readonly kind: 'invoke';
			readonly name: string;
			readonly path?: ReadonlyArray<string>;
			readonly arguments?: ReadonlyArray<SemanticExpression>;
			readonly optional?: true;
	  }
	/** `(a ?? b)?.focus()`: a method called on a value that is not a name or a member path. */
	| {
			readonly kind: 'method-call';
			readonly object: SemanticExpression;
			readonly method: string;
			readonly arguments?: ReadonlyArray<SemanticExpression>;
			readonly optional?: true;
	  }
	| {
			readonly kind: 'if';
			readonly test: SemanticExpression;
			readonly whenTrue: ReadonlyArray<SemanticHandlerStatement>;
			readonly whenFalse: ReadonlyArray<SemanticHandlerStatement>;
	  }
	/** `return` or `return value`: the rest of the body does not run, and a caller that reads the call's value gets `value`. */
	| { readonly kind: 'return'; readonly value?: SemanticExpression }
	/** `const name = value`: the statements after it in its block read `name` as the value it had here. */
	| { readonly kind: 'const'; readonly name: string; readonly value: SemanticExpression }
	/** `await value;` as a statement. */
	| { readonly kind: 'await'; readonly value: SemanticExpression }
	/** `try { body } catch (name) { handler } finally { finalizer }`; `name` is absent for `catch {` or no catch. */
	| {
			readonly kind: 'try';
			readonly body: ReadonlyArray<SemanticHandlerStatement>;
			readonly catchName?: string;
			readonly handler?: ReadonlyArray<SemanticHandlerStatement>;
			readonly finalizer: ReadonlyArray<SemanticHandlerStatement>;
	  }
	| { readonly kind: 'unsupported'; readonly construct: string };

/** The paths any reference reads of one async value (an empty path reads it whole), and whether a `@catch` can show its error. */
export type SemanticServedValueRead = {
	readonly graphNodeId: string;
	readonly componentName?: string;
	readonly paths: ReadonlyArray<ReadonlyArray<string>>;
	readonly errorRead: boolean;
};

export type SemanticTemplateRead = {
	/** The `value` of an input that may show a number, whose text can say the same number in other ways while it is typed. */
	readonly numberField?: true;
	readonly source: string;
	/** The read's value as a tree (for a conditional class, its test). */
	readonly expression?: SemanticExpression;
	readonly sourceSpan?: SourceSpan;
	readonly hostNodeId: string;
	readonly target: SemanticTemplateBindingTarget;
	readonly asyncBoundaryId?: string;
	// The branch site whose arm body holds this read directly, with no host of
	// its own. Such a read drives the arm's range, never the enclosing element.
	readonly armScopeBranchSiteId?: string;
	// The @try whose arm body holds this read with no host of its own; the arm re-renders on refresh.
	readonly armScopeBoundaryId?: string;
	// Text straight inside a part of a @try block: the comment in front of it, on the page only while the block shows that part.
	readonly asyncArmMark?: string;
	// The component edge whose children hold this read directly. It is projected
	// into that child, so this module owns no element for it to write.
	readonly projectedComponentEdgeId?: string;
	// A projected read whose text sits beside an element of the same children: it writes the text node next to that element.
	readonly projectedBeside?: {
		readonly hostNodeId: string;
		readonly target: SemanticTemplateBindingTarget;
	};
	readonly computedGraphNodeId?: string;
	// On a joined text inside a flipped arm: the computed each composite interpolation rebuilds from.
	readonly armHoles?: ReadonlyArray<{
		readonly sourceSpan: SourceSpan;
		readonly computedGraphNodeId: string;
	}>;
	// Names a composite read with no route reads, resolved by scope analysis.
	readonly readNames?: ReadonlyArray<string>;
	// The names in `readNames` no binding in this file declares, such as `String`: never graph state or a prop.
	readonly globalReadNames?: ReadonlyArray<string>;
	// The expression as written, when `source` carries a body function spliced into its call.
	readonly authoredSource?: string;
	// The graph path a plain read names when written through `?.` or `!`: `data.name` for `data?.name`.
	readonly pathSource?: string;
	// The innermost keyed @for whose row holds this read; the row mint decides whether it stays live.
	readonly keyedRepeatId?: string;
	// The async values a row expression reads beside its row item, which its @try waits on.
	readonly asyncGateReads?: ReadonlyArray<{
		readonly source: string;
		readonly graphNodeId: string;
	}>;
	// The component body this read was authored in, for the same reason the branch
	// site carries one: `{w.label}` in two components is two reads of two different
	// instances, and without the component they lower to a single node (defect 46).
	readonly componentName?: string;
};

export type SemanticElementHandleBinding = {
	readonly hostNodeId: string;
	readonly handleName: string;
	/** The handle expression as a tree (`collapsible.triggerEl`), for native builds only (`nativeFacts`). */
	readonly nativeHandle?: SemanticExpression;
	readonly componentName?: string;
	readonly sourceSpan?: SourceSpan;
	readonly keyedRepeatScopeIds: ReadonlyArray<string>;
	readonly rowOwner?: {
		readonly repeatId: string;
		readonly keyPath: ReadonlyArray<string>;
	};
	/** The innermost region that can leave this element off the page while its component is rendered. */
	readonly absentWhen?: ElementHandleAbsence;
};

export type ElementHandleAbsence =
	| { readonly kind: 'if' | 'switch'; readonly branchSiteId?: string }
	| { readonly kind: 'try' | 'pending' | 'catch'; readonly asyncBoundaryId: string }
	| { readonly kind: 'children'; readonly componentEdgeId: string };

/**
 * One authored relationship between an element that carries an IDREF attribute
 * and the element that an element() handle is bound to. markless has no useId:
 * an id has no render lifecycle to hook into, so the author names the
 * relationship and never sees a string.
 *
 * This is deliberately its own family rather than a field on
 * SemanticElementHandleBinding, because the two records answer different
 * questions with different owners. A binding says "this handle locates that
 * host"; an IDREF reference says "this OTHER host points at it through this
 * attribute". Folding them together would make `hostNodeId` mean two things.
 *
 * Like SemanticOverlay it carries no inputs: identity is structural and can
 * never re-run. And like SemanticOverlay it records the relationship only. There
 * is no id string anywhere in this record - spelling the id, and writing it onto
 * `boundHostNodeId`, is the consuming emitter's lowering concern.
 */
export type SemanticElementHandleIdref = {
	// The host element that carries the IDREF attribute, or null when the
	// attribute was written on a component/part tag: no element of THIS markup
	// carries it, the value crosses the component edge and the child writes it.
	// The record still belongs here, because the element that must carry the
	// minted id is the one this component renders.
	readonly hostNodeId: string | null;
	/** The IDREF attribute on that host, e.g. `aria-labelledby`. */
	readonly attributeName: string;
	/** The resolved element() handle binding name. */
	readonly handleName: string;
	/** The graph node the handle declares; what the minted id is derived from. */
	readonly handleGraphNodeId: string;
	/** The authored expression, which differs from handleName through an alias. */
	readonly source: string;
	/** The host element bound with `el={handle}`; the element that needs the id. */
	readonly boundHostNodeId: string;
	readonly componentName?: string;
	readonly sourceSpan?: SourceSpan;
	// Document order of the IDREF references in this file; stable across compiles.
	readonly order: number;
	readonly keyedRepeatScopeIds?: ReadonlyArray<string>;
	readonly asyncBoundaryId?: string;
};

/**
 * The one derive-time handle read the compiler answers instead of refusing: a
 * part asking where it sits in its family's roster.
 *
 * Every other handle read in a `computed()` stays refused, because a handle is a
 * DOM locator and a derive body holds no DOM. This shape is different in kind:
 * the roster and the part's own handle are bound on ONE element of the part
 * (`el={[w.itemEls, mine]}`), so the question is about render order, which the
 * framework knows on both sides — emission order within the widget instance at
 * server render, the roster's live document order after resume. They agree, so
 * one lowered call answers both.
 */
export type SemanticElementRosterPosition = {
	/** The `computed()` whose whole body is the position query. */
	readonly computedGraphNodeId: string;
	readonly computedName: string;
	/** The part that declared both the derive and its own handle. */
	readonly componentName: string;
	/** The plural element() handle the position is measured in. */
	readonly rosterGraphNodeId: string;
	readonly rosterSource: string;
	/** The part's own singular handle, one member of that roster. */
	readonly handleGraphNodeId: string;
	readonly handleName: string;
	/** The host element both handles are bound on; the proof they are the same element. */
	readonly hostNodeId: string;
	/** The authored call this replaces, matched verbatim when lowering. */
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
};

/**
 * The second derive-time handle read the compiler answers: how many parts the
 * family instance has. Same reason as the position — the count is render order,
 * which the framework knows on both sides — and no member handle is needed, so
 * the root or any part may ask.
 */
export type SemanticElementRosterCount = {
	/** The `computed()` whose whole body is the count query. */
	readonly computedGraphNodeId: string;
	readonly computedName: string;
	/** The component that declared the derive. */
	readonly componentName: string;
	/** The plural element() handle being counted. */
	readonly rosterGraphNodeId: string;
	readonly rosterSource: string;
	/** The authored `roster.length` this replaces, matched verbatim when lowering. */
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
	/**
	 * The markup expressions that SPEND this count and are printed by a text or
	 * attribute slot. A render cannot answer them - the count is a placeholder
	 * until the page has composed - so each is emitted as a thunk the resolver
	 * calls once the counts are facts. `source` is the residue text the render
	 * data names the expression by; `thunkSource` is the same expression with
	 * every count read lowered to `marklessCountValue(<name>)`, because the
	 * captured const still holds the placeholder and cannot be rebound.
	 */
	readonly deferred?: ReadonlyArray<{
		readonly source: string;
		readonly thunkSource: string;
		/**
		 * Which component's render prints it, when that is not the one that derived
		 * the count: a bare count handed to a child as a prop carries the
		 * placeholder across the edge, so the child's spend defers under its own
		 * name. Absent means the deriving component, which is the usual case.
		 */
		readonly componentName?: string;
	}>;
};

export type SemanticBehavior = {
	readonly hostNodeId: string;
	/** The component whose markup attaches it: its inputs are names of that component. */
	readonly componentName?: string;
	readonly source: string;
	readonly functionSource: string;
	readonly inputSources: ReadonlyArray<string>;
	/** Inputs whose value is plain data known at build time: literals and unmutated module constants. */
	readonly constantInputs?: ReadonlyArray<{
		readonly inputIndex: number;
		readonly value: unknown;
	}>;
	readonly keyedRepeatScopeIds?: ReadonlyArray<string>;
	/** Inputs that read the innermost enclosing row's item, as the analyzer resolved them: the field path in the item. */
	readonly rowItemInputs?: ReadonlyArray<{
		readonly inputIndex: number;
		readonly path: ReadonlyArray<string>;
	}>;
	/** Inputs written as an expression over graph values (`label ?? ''`), each derived by the computed the analyzer minted for it. */
	readonly derivedInputs?: ReadonlyArray<{
		readonly inputIndex: number;
		readonly graphNodeId: string;
	}>;
	/** Set when the behavior is a function written inline, whose graph reads and writes lower like a handler's. */
	readonly functionSpan?: SourceSpan;
	/** The component-body functions the inline behavior carries; their graph reads and writes are its too. */
	readonly functionDefinitionSpans?: ReadonlyArray<SourceSpan>;
	readonly functionParameters?: ReadonlyArray<string>;
	readonly functionSpellings?: ReadonlyArray<HandlerSpelling>;
	/** The inline function's body as statements, for hosts that run behaviors as data (native builds only). */
	readonly statements?: ReadonlyArray<SemanticHandlerStatement>;
	/** The cleanup function the inline behavior returns last, as statements (native builds only). */
	readonly cleanupStatements?: ReadonlyArray<SemanticHandlerStatement>;
	/** `@catch (error, reset)` reset names the function calls, with the boundary each resets. */
	readonly catchResets?: ReadonlyArray<{ readonly name: string; readonly boundaryId: string }>;
	/** The graph reads the attach expression makes, as their source spellings. */
	readonly readSources?: ReadonlyArray<string>;
	/** Set when `functionSource` carries the component-body functions the behavior calls, so its captures are read there. */
	readonly carriesBodyFunctions?: true;
	/** Set when the author called a factory (`attach={setup()}`), so the module calls it, with no arguments too, to get the behavior. */
	readonly callsFactory?: true;
	/** Set when `functionSource` names a binding the file declares at module scope, which the behavior module carries. */
	readonly moduleScopeFactory?: true;
};

/**
 * An element marked for cross-platform elevation: it renders above the rest of
 * the UI, escaping clipping and stacking ancestors. Elevation only - no
 * dismissal, focus, positioning, ARIA, or animation policy rides on this record.
 *
 * There is deliberately no `inputs` field. No inputs means no dependencies,
 * which means this record can never re-run: elevation is structural, not
 * reactive. Elevation must never be driven by shown-ness. `@if` owns whether the
 * element exists; a reactive `overlay={isOpen}` would re-elevate the host on
 * every toggle. Adaptive elevation is a recorded non-goal for the same reason: a
 * value that varies with nothing declared to depend on is incoherent, and the
 * missing `inputs` field is what makes non-reactivity structural rather than a
 * convention a later pass could quietly break.
 */
export type SemanticOverlay = {
	readonly hostNodeId: string;
	readonly componentName?: string;
	// Document order of the overlay marks in this file; stable across compiles.
	readonly order: number;
	readonly keyedRepeatScopeIds?: ReadonlyArray<string>;
};

export type SemanticLocalBinding = {
	readonly name: string;
	/** The component whose body declares it; absent at module scope. */
	readonly componentName?: string;
	readonly kind: 'function' | 'class-instance' | 'dom-node' | 'non-serializable-constant';
	readonly declarationKind?: SemanticGraphBinding['declarationKind'];
	readonly sourceSpan?: SourceSpan;
	/** The whole `function` declaration: a handler that is this function holds its name without owning it. */
	readonly functionSpan?: SourceSpan;
};

export type SemanticLocalDeclaration = {
	readonly name: string;
	readonly scope: 'module' | 'component' | 'function';
	readonly componentName?: string;
	readonly aliasOf?: string;
	readonly bindingId?: string;
	readonly lexicalScopeId?: string;
	readonly declarationKind?: SemanticGraphBinding['declarationKind'] | 'function';
	readonly declarationSpan?: SourceSpan;
	readonly writeCount?: number;
	readonly initializer?: {
		readonly kind: 'arrow-function' | 'function-expression' | 'function-declaration';
		readonly source: string;
		readonly sourceSpan: SourceSpan;
		readonly bodySpan?: SourceSpan;
		readonly parameters: ReadonlyArray<string>;
	};
};

export type SemanticSyncPolicyConstant = {
	readonly name: string;
	readonly value: unknown;
};

/** The select's value and the option's, each written out or read. */
export type SelectedOptionOperands = readonly [
	select: { readonly literal: string } | SemanticMarkupResidue,
	option: { readonly literal: string } | SemanticMarkupResidue,
];

export type SemanticMarkupSlotCoordinate =
	| { readonly kind: 'child-index'; readonly path: ReadonlyArray<number> }
	| { readonly kind: 'comment-anchor'; readonly path: ReadonlyArray<number> };

/** The id an author gives an element a handle names: written in the markup, or handed in as a prop. */
export type ElementOwnId =
	| { readonly value: string }
	| { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };

export type SemanticMarkupResidue =
	| {
			readonly kind: 'graph-read';
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			/** The children stand in a <title> or <textarea>, where a comment would show. */
			readonly textOnly?: true;
	  }
	| {
			readonly kind: 'repeat-item';
			readonly repeatId: string;
			readonly path: ReadonlyArray<string>;
	  }
	| { readonly kind: 'authored-expression'; readonly source: string }
	// The id minted for one element() handle: written on the element `el=` bound
	// it and on every IDREF position that named it, so both sides spell one
	// string the author never sees.
	| {
			readonly kind: 'element-handle-id';
			readonly handleGraphNodeId: string;
			// Set on the REFERENCING side only. An IDREF names an element some other
			// part renders, so it is the one side that can find nothing to name and
			// must then write no attribute at all; the id-carrying side renders with
			// its own element or not at all.
			readonly idref?: true;
			// The id the author gave the element, on the id-carrying side only.
			readonly ownId?: ElementOwnId;
	  }
	// The space-joined ids of several handles named by one IDREF position that
	// HTML defines as a list. Referencing side only, and each entry is omitted on
	// the same terms the single form is, so a description and an error can be
	// named together without either dangling when its part never rendered.
	| {
			readonly kind: 'element-handle-id-list';
			readonly handleGraphNodeIds: ReadonlyArray<string>;
	  };

type SemanticMarkupLocatedSlot = {
	readonly coordinate: SemanticMarkupSlotCoordinate;
	// Server rendering interleaves the residue after this statics entry.
	readonly staticIndex: number;
};

export type SemanticMarkupSlot = SemanticMarkupLocatedSlot &
	(
		| {
				readonly kind: 'text';
				readonly residue: SemanticMarkupResidue;
				readonly raw?: boolean;
				/** In a `<style>`, whose text a browser reads as written. */
				readonly inStyle?: boolean;
				/** The interpolation as a tree, for native builds only (`nativeFacts`). */
				readonly nativeExpression?: SemanticExpression;
				/** Where the interpolation is written, for native builds only. */
				readonly nativeSpan?: SourceSpan;
		  }
		| {
				readonly kind: 'attribute';
				readonly name: string;
				readonly residue: SemanticMarkupResidue;
				// The name and quotes are already in the statics: this value can
				// never be absent, so the slot renders the value alone.
				readonly alwaysPresent?: true;
				// An option's `selected`, true when its select's value names it: read once as the
				// option is drawn, since a later change writes `select.value` itself.
				readonly selectedOption?: SelectedOptionOperands;
				/** That comparison as a tree, for native builds only (`nativeFacts`). */
				readonly nativeExpression?: SemanticExpression;
				readonly directClassMatch?: {
					readonly stateGraphNodeId: string;
					readonly statePath: ReadonlyArray<string>;
					readonly itemPath: ReadonlyArray<string>;
					readonly trueClass: string;
					readonly falseClass: string;
				};
		  }
		| {
				readonly kind: 'spread-attributes';
				readonly residue: SemanticMarkupResidue;
				readonly excludeNames: ReadonlyArray<string>;
				// The spread is the component's props rest binding, so it carries what a consumer passed.
				readonly carriesProps?: true;
				// Prop names the component signature already took out of the rest
				// binding, so they never reach this spread at all.
				readonly destructuredNames?: ReadonlyArray<string>;
				// The component's hash class, when the element writes it ahead of the
				// spread's `class` in one attribute (which is why `class` is excluded).
				readonly leadingClass?: string;
				// The element shows the spread's `value` in its content, not in an attribute (which is why `value` is excluded).
				readonly showsValue?: true;
		  }
		| {
				readonly kind: 'child-component';
				readonly componentEdgeId: string;
				readonly childComponentName: string;
				readonly childTemplateId: string;
				readonly projectionChunkId?: string;
		  }
		| {
				readonly kind: 'branch';
				readonly branchSiteId: string;
				readonly armTemplateIds: ReadonlyArray<string>;
		  }
		| {
				readonly kind: 'repeat';
				readonly repeatId: string;
				readonly rowTemplateId: string;
				readonly emptyTemplateId?: string;
				/** Text follows the list, alone or with text in front of the list too. */
				readonly textBeside?: 'after' | 'around';
				/** Text stands in front of the list and its `@empty` content. */
				readonly emptyAfterText?: true;
				/** Which of its parent's rows-start comments stands before a list whose rows no count of elements finds. */
				readonly rowStartMark?: number;
		  }
		| {
				readonly kind: 'async';
				readonly boundaryId: string;
				readonly armTemplateIds: Readonly<{
					readonly try: string;
					readonly pending?: string;
					readonly catch?: string;
				}>;
		  }
		| {
				readonly kind: 'dynamic-host';
				readonly hostNodeId: string;
				readonly cardinality: 'zero-or-one';
				readonly nullishTag: 'omit';
				readonly tag: SemanticMarkupResidue;
				/** Native builds only: the tag as a tree a native build folds for each use. */
				readonly nativeTag?: SemanticExpression;
				readonly staticAttributes: Readonly<Record<string, string>>;
				readonly attributeSlots: ReadonlyArray<
					| {
							readonly kind: 'attribute';
							readonly name: string;
							readonly residue: SemanticMarkupResidue;
					  }
					| {
							readonly kind: 'spread';
							readonly residue: SemanticMarkupResidue;
							// What the spread may not write: the element's own attributes, and the names a rest binding was taken from.
							readonly excludeNames?: ReadonlyArray<string>;
					  }
				>;
				readonly childChunkId: string;
		  }
	);

export type SemanticMarkupChunk = {
	readonly id: string;
	readonly kind:
		| 'template'
		| 'branch-arm'
		| 'async-arm'
		| 'repeat-row'
		| 'repeat-empty'
		| 'component-projection'
		| 'dynamic-host-children';
	readonly componentName: string;
	readonly statics: ReadonlyArray<string>;
	readonly hosts: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly tagName: string;
		/** A person can edit its content: it is written `contentEditable`. */
		readonly editable?: true;
		readonly coordinate: { readonly kind: 'child-index'; readonly path: ReadonlyArray<number> };
		/** Where the element is written; collected only for native builds, which name it in build errors. */
		readonly sourceSpan?: SourceSpan;
	}>;
	readonly slots: ReadonlyArray<SemanticMarkupSlot>;
	/** Static text nodes at their child-index positions, for hosts that build views instead of parsing HTML; absent when none. */
	readonly texts?: ReadonlyArray<{
		readonly coordinate: { readonly kind: 'child-index'; readonly path: ReadonlyArray<number> };
		readonly text: string;
	}>;
	/** Attributes whose value is fixed at build time, as written to the element (a scoped class included); absent when none. */
	readonly attributes?: ReadonlyArray<{
		readonly coordinate: { readonly kind: 'child-index'; readonly path: ReadonlyArray<number> };
		readonly name: string;
		readonly value: string;
	}>;
	/** Where each `<noscript>`'s content sits in `statics`, which a served page parses as one text node; absent when none. */
	readonly noscriptContents?: ReadonlyArray<NoscriptContent>;
};

export type NoscriptContent = {
	readonly staticIndex: number;
	readonly start: number;
	readonly end: number;
};

export type SemanticMarkupArtifact = {
	readonly root: { readonly componentName: string; readonly templateId: string } | null;
	readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
	/** By chunk id, the text slots in rows that are all their element holds; beside the chunks, which a build serves as they are. */
	readonly loneTextPaths?: Readonly<Record<string, ReadonlyArray<ReadonlyArray<number>>>>;
	/** Each run of text with a value in it in a row's elements, by row chunk; absent when none. */
	readonly rowTextRuns?: Readonly<Record<string, ReadonlyArray<SemanticTextRun>>>;
	/** What stands at each child index of a row's or an arm's top level, by chunk; absent when it is one node. */
	readonly topLevelNodes?: Readonly<Record<string, ReadonlyArray<SemanticTopLevelNode>>>;
	/** The lists whose element holds more than the list: an element, text or another list; absent when none. */
	readonly listsBesideNodes?: ReadonlyArray<string>;
	/** The elements written with a `tabindex`, by host; absent when none. Kept beside the chunks, which ship to the browser. */
	readonly focusableHosts?: ReadonlyArray<string>;
};

/** Fixed text, text showing a value, an element, or anything else. */
export type SemanticTopLevelNode = { readonly text: string } | 'value' | 'element' | 'other';

/** Text a row element holds between its other children, with at least one value in it. */
export type SemanticTextRun = {
	/** The element holding the text. */
	readonly path: ReadonlyArray<number>;
	/** How many text nodes the author wrote in the run. */
	readonly nodes: number;
	/** One expression for all of the run's text. */
	readonly source: string;
	/** What stands around the run; absent when the element holds only this text. */
	readonly beside?: {
		readonly index: number;
		readonly before: ReadonlyArray<SemanticTextNeighbor>;
		readonly after: ReadonlyArray<SemanticTextNeighbor>;
	};
	/** Where the run sits in the chunk's statics. */
	readonly start: { readonly staticIndex: number; readonly offset: number };
	readonly end: { readonly staticIndex: number; readonly offset: number };
};

/** A child beside a run of text: an element, an @if or @switch, a component, or anything whose nodes are not one element. */
export type SemanticTextNeighbor =
	| 'element'
	| 'branch'
	| 'other'
	| { readonly componentEdgeId: string; readonly childTemplateId: string };

export type SemanticGraphArtifact = {
	readonly passId: 'tsrx-semantic-graph';
	readonly filename: string;
	readonly moduleId: string;
	readonly components: ReadonlyArray<SemanticComponent>;
	/** Props the host declared server-only: not graph state, so writes through them are plain JS. */
	readonly serverOnlyProps?: ReadonlyArray<{
		readonly componentName: string;
		readonly propName: string;
		/** The prop's members the component's code reads, sorted. */
		readonly reads: ReadonlyArray<string>;
		/** The code hands the prop on or reads it where no member can be named, so it may read any member. */
		readonly wholeRead?: true;
		/** The code makes a call the host watches, or one may be made where the code cannot be followed. */
		readonly watchedCall?: true;
	}>;
	/** Body statements that read async values and write a server-only prop: the server runs each once those values settle, before the response starts. */
	readonly responseStatements?: ReadonlyArray<SemanticResponseStatement>;
	/** Where each body constant starts that only names a part of an async value: every read of it goes to the graph, and the body has no such value yet. */
	readonly asyncPartDeclarators?: ReadonlyArray<number>;
	readonly awaitedInBody?: ReadonlyArray<AwaitedInBody>;
	/** Elements in the file's own code, outside every component; reported only where that code has to run. */
	readonly markupOutsideComponents?: ReadonlyArray<SemanticGraphDiagnostic>;
	/** The component-body statements that change a state as they run, by where each starts. */
	readonly bodyStateChanges?: ReadonlyArray<{
		readonly componentName?: string;
		readonly start: number;
		readonly graphNodeIds: ReadonlyArray<string>;
	}>;
	readonly componentPropBindings: ReadonlyArray<SemanticComponentPropDeclaration>;
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly moduleImports: ReadonlyArray<SemanticModuleImport>;
	/** The request of each import declaration but `import type`, side-effect imports (stylesheets) included, in source order. */
	readonly importOrder?: ReadonlyArray<string>;
	/** Web builds only: device calls removed from handler code and target constants written in place, by source span. */
	/** The device objects components make; collected when the build passes `deviceTargetFacts`. */
	readonly deviceObjects?: ReadonlyArray<SemanticDeviceObject>;
	readonly webDeviceEdits?: ReadonlyArray<{
		readonly start: number;
		readonly end: number;
		readonly text: string;
	}>;
	/** Calls whose stored result emitted code reads instead; each reader is also one of `moduleImports`. */
	readonly buildResultCalls?: ReadonlyArray<BuildResultCall>;
	readonly graphBindings: ReadonlyArray<SemanticGraphBinding>;
	readonly sharedDefinitions: ReadonlyArray<SemanticSharedDefinition>;
	readonly sharedInstances: ReadonlyArray<SemanticSharedInstance>;
	/** Instances a shared() factory resolves; only that factory's own expressions read through them. */
	readonly composedSharedInstances?: ReadonlyArray<SemanticSharedInstance>;
	readonly sharedCallbackInvocations: ReadonlyArray<SemanticSharedCallbackInvocation>;
	readonly sharedCallbackBindings: ReadonlyArray<SemanticSharedCallbackBinding>;
	readonly hostNodes: ReadonlyArray<SemanticHostNode>;
	readonly keyedRepeats: ReadonlyArray<SemanticKeyedRepeat>;
	/** A page that reads its query only in computed values and markup: a navigation that changes only the query updates it in place, so its `url` is live in the browser. */
	readonly pageQueryInPlace?: true;
	/**
	 * A `@for` written straight inside a component's tag whose rows this module cannot place, because it was analyzed
	 * without the child's interface. Left out of `keyedRepeats`; a build that places rows itself (native) still reads it.
	 */
	readonly unplacedProjectedRepeats?: ReadonlyArray<SemanticKeyedRepeat>;
	readonly events: ReadonlyArray<SemanticEvent>;
	readonly syncPolicyConstants?: ReadonlyArray<SemanticSyncPolicyConstant>;
	readonly behaviors: ReadonlyArray<SemanticBehavior>;
	readonly overlays: ReadonlyArray<SemanticOverlay>;
	readonly elementHandleBindings: ReadonlyArray<SemanticElementHandleBinding>;
	readonly elementHandleIdrefs: ReadonlyArray<SemanticElementHandleIdref>;
	// Omitted when empty: a module with no roster-position derive carries no key
	// for one, so every artifact that predates this record is byte-unchanged.
	readonly elementRosterPositions?: ReadonlyArray<SemanticElementRosterPosition>;
	// Omitted when empty, for the same byte-equality reason as the positions above.
	readonly elementRosterCounts?: ReadonlyArray<SemanticElementRosterCount>;
	readonly localBindings: ReadonlyArray<SemanticLocalBinding>;
	readonly localDeclarations: ReadonlyArray<SemanticLocalDeclaration>;
	/** The module's top-level functions that are not components, for native builds only (`nativeFacts`). */
	readonly moduleFunctions?: ReadonlyArray<SemanticModuleFunction>;
	/** Top-level `const` values, for native builds only (`nativeFacts`). */
	readonly moduleConstants?: ReadonlyArray<SemanticModuleConstant>;
	readonly aliases: ReadonlyArray<SemanticGraphAlias>;
	readonly stateReads: ReadonlyArray<SemanticStateRead>;
	readonly templateReads: ReadonlyArray<SemanticTemplateRead>;
	/** Graph reads behind each component-body local a @for row value names, followed through helper definitions. */
	readonly rowLocalReads?: ReadonlyArray<SemanticRowLocalReads>;
	readonly stateWrites: ReadonlyArray<SemanticStateWrite>;
	/** Imported modules whose functions and classes this compile was not told about. */
	readonly importedFunctionWriteRequests?: ReadonlyArray<string>;
	readonly asyncBoundaries: ReadonlyArray<{
		readonly id: string;
		readonly anchorOrder: number;
		readonly parentBoundaryId?: string;
		/** Where in the parent it is written, when that is not the @try arm: 1 = @pending, 2 = @catch. */
		readonly parentBoundaryArm?: number;
		readonly componentName?: string;
		/** The name `@catch (name)` binds the rejection to. */
		readonly errorName?: string;
		/** The cell holding the error the shown `@catch` renders, minted when its text joins the error with graph reads. */
		readonly errorGraphNodeId?: string;
		/** The minted sync computed a boundary reading several async values settles on. */
		readonly gateGraphNodeId?: string;
		/** Loads nothing itself, and keeps its `@pending` for a @try without one inside it. */
		readonly waitsForInner?: true;
		/** Where the `@try` keyword is written. */
		readonly keywordSpan?: SourceSpan;
	}>;
	readonly branchSites: ReadonlyArray<SemanticBranchSite>;
	/** Per component, the callback props its tests and computeds read as values: each reads the id its caller handed it. */
	readonly callbackTests?: Readonly<Record<string, ReadonlyArray<string>>>;
	/** What code can read of each async value a component settles; the served payload carries only that. Omitted when the module has none. */
	readonly servedValueReads?: ReadonlyArray<SemanticServedValueRead>;
	readonly markup: SemanticMarkupArtifact;
	/** With `authoredPositions` only. */
	readonly authoredTexts?: import('./authored-positions.ts').AuthoredTexts;
	readonly moduleGraphInterface: ModuleGraphInterfaceArtifact;
	readonly diagnostics: ReadonlyArray<SemanticGraphDiagnostic>;
};

export type RenderDataInitialValue = {
	readonly graphNodeId: string;
	readonly value:
		| { readonly kind: 'constant'; readonly value: unknown }
		| { readonly kind: 'symbol-function'; readonly symbolId: string };
};

export type RenderDataBranch = {
	readonly branchSiteId: string;
	readonly kind: SemanticBranchSite['kind'];
	readonly testSource: string;
	readonly testComputedGraphNodeId?: string;
	readonly armIndexSource?: string;
	readonly testReads: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly armChunkIds: ReadonlyArray<string>;
	readonly anchorOrder: number;
	readonly asyncBoundaryId?: string;
	readonly asyncBoundaryArm?: number;
	readonly armTests?: ReadonlyArray<unknown>;
	readonly declaredEmptyArms?: ReadonlyArray<number>;
	// 'row-arm': inside a keyed row's @try arm, which has no row template, so the row's boundary redraws its arm when the test changes.
	readonly update: 'range' | 'boundary' | 'row-arm';
};

export type RenderDataRepeat = {
	readonly repeatId: string;
	readonly parentHostNodeId: string;
	// See SemanticKeyedRepeat: set only for a repeat projected into a child.
	readonly ownerHostNodeId?: string;
	readonly rowHostNodeId?: string;
	readonly itemName: string;
	readonly collectionGraphNodeId?: string;
	// The authored collection expression, carried only when the collection is
	// not a graph read: the renderer has no graph node to read the rows from.
	readonly collectionSource?: string;
	readonly collectionPath: ReadonlyArray<string>;
	readonly keyPath: ReadonlyArray<string>;
	readonly keyParts?: ProtocolRepeatKeyParts;
	// Set only for `key row`: the empty path means read the item itself, not that
	// the row is unkeyed. A position key stays a semantic-graph fact.
	readonly itemKey?: true;
	readonly rowChunkId: string;
	readonly emptyChunkId?: string;
	readonly rowElementCount: number;
	// Each row renders between a pair of row comments: its top level is not exactly one element.
	readonly rowRange?: true;
	// How many element children of the parent the rows start after. Absent is the
	// ordinary case - the rows start the parent - so it costs nothing to say.
	// 'unknown' means the prefix holds a sibling whose element count is not a
	// compile-time constant, so no offset exists and the repeat is not resumable.
	readonly rowStartOffset?: number | 'unknown';
	// Set only when the start is unknown: how many element children of the parent follow the rows.
	readonly rowEndOffset?: number;
	readonly textBeside?: 'after' | 'around';
	// Set only for a list inside a row with both of those unknown: which of its parent's rows-start comments is its own.
	readonly rowStartMark?: number;
	readonly emptyAfterText?: true;
	readonly parentPath?: ReadonlyArray<number>;
	readonly classWrites?: ReadonlyArray<PublicRenderPlanClassWrite>;
	readonly eventControls?: ReadonlyArray<PublicRenderPlanEventControl>;
	readonly rowElementHandles?: PublicRenderPlanKeyedRepeat['rowElementHandles'];
	readonly rowBehaviors?: PublicRenderPlanKeyedRepeat['rowBehaviors'];
	readonly directSupported: boolean;
};

export type RenderDataBoundary = {
	readonly boundaryId: string;
	readonly anchorOrder: number;
	readonly runnerGraphNodeId: string | null;
	readonly initiallyServedArm: PayloadAsyncBoundary['initiallyServedArm'];
	readonly reads: ReadonlyArray<{
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly unresolvedSources: ReadonlyArray<string>;
	readonly armChunkIds: Readonly<{
		readonly try: string;
		readonly pending?: string;
		readonly catch?: string;
	}>;
	/** The cell the shown `@catch` arm writes its error to. */
	readonly errorGraphNodeId?: string;
};

export type RenderDataInteraction = {
	readonly eventId: string;
	readonly hostNodeId: string;
	readonly eventName: string;
	readonly symbolIds: ReadonlyArray<string>;
};

export type RenderDataArtifact = {
	readonly passId: 'render-data';
	readonly filename: string;
	readonly root: SemanticMarkupArtifact['root'];
	readonly chunks: SemanticMarkupArtifact['chunks'];
	readonly hosts: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly tagName: string;
		readonly asyncBoundaryId?: string;
		readonly asyncBoundaryArm?: number;
	}>;
	readonly initialValues: ReadonlyArray<RenderDataInitialValue>;
	readonly branches: ReadonlyArray<RenderDataBranch>;
	readonly repeats: ReadonlyArray<RenderDataRepeat>;
	readonly boundaries: ReadonlyArray<RenderDataBoundary>;
	readonly interactions: ReadonlyArray<RenderDataInteraction>;
};

export type StateLoweringInput = {
	readonly semanticGraph: SemanticGraphArtifact;
};

export type StateLoweringDiagnostic = CompilerDiagnostic & {
	readonly code:
		| 'MARKLESS_STATE_UNRESOLVED_WRITE'
		| 'MARKLESS_UPDATE_MOMENT_WRITES_STATE'
		| 'MARKLESS_STATE_LOCAL_WRITE_UNTRACKED'
		| 'MARKLESS_STATE_DYNAMIC_PATH_READ'
		| 'MARKLESS_STATE_DYNAMIC_PATH_WRITE'
		| 'MARKLESS_STATE_OPTIONAL_CHAIN_WRITE'
		| 'MARKLESS_STATE_REST_ALIAS_EXCLUDED_PATH'
		| 'MARKLESS_STATE_READ_ONLY_WRITE'
		| 'MARKLESS_COMPUTED_ROW_WRITE'
		| 'MARKLESS_STATE_CONST_REASSIGNMENT'
		| 'MARKLESS_STATE_STALE_LOCAL_WRITE'
		| 'MARKLESS_STATE_MODULE_ESCAPE'
		| 'MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE'
		| 'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED'
		| 'MARKLESS_SHARED_SEED_UNSUPPORTED'
		| 'MARKLESS_SHARED_STORAGE_SEED'
		| 'MARKLESS_SHARED_SEED_UNKNOWN_FIELD'
		| 'MARKLESS_SHARED_MEMBER_UNKNOWN'
		| 'MARKLESS_TEMPLATE_EXPRESSION_STATIC';
	readonly phase: 'state-lowering';
	readonly passId: 'state-lowering';
	readonly source: string;
};

export type LoweredStateRead = {
	/** The prop `path` starts at in a computed that follows it (`SemanticStateRead.followed`). */
	readonly followedProp?: string;
	/** The name this read has in the symbol, when another inlined body already used its own. */
	readonly inlinedName?: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
	readonly bindingId?: string;
	readonly componentName?: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
};

/**
 * One place a handler reads an `element()` handle as a VALUE.
 *
 * State lowering resolves `panel` and `tabs.panelEl` to the element binding's
 * graph node, which is not a graph value: reading it through `graph.read`
 * answers `undefined`. This record says the read is a handle, so the emitter can
 * lower it to `context.getElementHandle(...)`, which the resume registry answers
 * with the live DOM node. `handleId` is the registry's precise key; `handleName`
 * is the authored name it also accepts.
 */
export type LoweredElementHandleRead = {
	readonly source: string;
	readonly handleId: string;
	readonly handleName: string;
	/**
	 * The DOM property tail read off the handle, when the source reads one:
	 * `box.tagName.length` records `["tagName", "length"]`. Absent when the read
	 * is of the handle itself. Without it the record said only "this text is a
	 * handle" and the emitter replaced the whole chain with the handle, so
	 * `measure(box.tagName.length)` shipped as `measure(<the element>)`.
	 */
	readonly path?: ReadonlyArray<string>;
	/** Declared without `| undefined`: a read that finds nothing warns in development. */
	readonly required?: true;
};

export type LoweredStateWrite = {
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	readonly operation: SemanticStateWrite['operation'];
	readonly assignmentOperator?: CompoundAssignmentOperator;
	readonly valueSource?: string;
	readonly plainValue?: PlainValue;
	readonly prefix?: boolean;
	readonly updateOperator?: SemanticStateWrite['updateOperator'];
	readonly method?: string;
	readonly argumentSources?: ReadonlyArray<string>;
	/**
	 * A write through a keyed `@for` row item. `graphNodeId`/`path` name the
	 * collection; the element is located at dispatch from `context.locals`, and
	 * `itemPath` is the path inside that element.
	 */
	readonly row?: LoweredRowItem;
	/**
	 * A write through a handler local that holds state. `graphNodeId`/`path` name
	 * where the local's value lives (`basePath`) followed by the written member
	 * path; for an `element` local `path` stops at the collection and the element
	 * is found at dispatch by identity.
	 */
	readonly through?: LoweredWriteThrough;
	/** `Object.assign(target, ...sources)`: each member the sources carry is written. */
	readonly objectAssign?: true;
	/** A function call changed this path in place; it is marked changed once the call returns. */
	readonly passedTo?: PassedStateWrite;
	readonly passedAt?: PassedPlace;
};

export type LoweredWriteThrough = {
	readonly local: string;
	readonly element: boolean;
	readonly basePath: ReadonlyArray<string>;
	readonly path: ReadonlyArray<string>;
	readonly enclosing?: ReadonlyArray<EnclosingWriteElement>;
};

/** A nested row's `enclosing` finds the collection inside the enclosing row's item. */
export type LoweredRowItem = {
	readonly itemName: string;
	readonly keyPath: ReadonlyArray<string> | null;
	readonly keyParts?: ProtocolRepeatKeyParts;
	readonly itemPath: ReadonlyArray<string>;
	readonly enclosing?: LoweredRowItem;
};

export type StateLoweringArtifact = {
	readonly passId: 'state-lowering';
	readonly reads: ReadonlyArray<LoweredStateRead>;
	readonly writes: ReadonlyArray<LoweredStateWrite>;
	readonly diagnostics: ReadonlyArray<StateLoweringDiagnostic>;
};

export type PayloadArenaInput = {
	readonly semanticGraph: SemanticGraphArtifact;
	readonly stateLowering: StateLoweringArtifact;
	readonly renderData?: RenderDataArtifact;
};

export type PayloadArenaDiagnostic = StateLoweringDiagnostic;

// One record set per boundary arm (index 0 = @try, 1 = @pending, 2 = @catch).
// Locator indexes are ARM-RELATIVE: 0 names the first element after the
// boundary's start anchor in that arm's rendered content. Resume adds the
// start anchor's live element-walk offset at materialization time (D3).
export type PayloadArmRecordSet = {
	readonly locators: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly index: number;
		readonly tagName: string;
	}>;
	readonly events: SemanticGraphArtifact['events'];
	readonly behaviors: ReadonlyArray<PayloadBehavior>;
	readonly elementHandles: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly handleId: string;
		readonly name: string;
		readonly plural?: boolean;
	}>;
};

export type PayloadAsyncBoundary = {
	readonly id: string;
	readonly kind: 'async-boundary';
	readonly anchorOrder: number;
	readonly runnerGraphNodeId: ProtocolViewPayload['asyncBoundaries'][number]['runnerGraphNodeId'];
	readonly initiallyServedArm: ProtocolViewPayload['asyncBoundaries'][number]['initiallyServedArm'];
	readonly startAnchor: {
		readonly strategy: 'dom-order-comment';
		readonly index: number;
	};
	readonly endAnchor: {
		readonly strategy: 'dom-order-comment';
		readonly index: number;
	};
	readonly asyncReads: ReadonlyArray<{
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly armRecords: ReadonlyArray<PayloadArmRecordSet>;
};

export type PayloadBehavior = Omit<
	SemanticBehavior,
	| 'constantInputs'
	| 'functionSpan'
	| 'functionDefinitionSpans'
	| 'functionParameters'
	| 'functionSpellings'
	| 'statements'
	| 'cleanupStatements'
> & {
	readonly inputValues?: ReadonlyArray<unknown>;
	readonly inputGraphReads?: ReadonlyArray<{
		readonly inputIndex: number;
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

export type PayloadKeyedRepeat = {
	readonly id: string;
	readonly parentHostNodeId: string;
	// See SemanticKeyedRepeat: set only for a repeat projected into a child.
	readonly ownerHostNodeId?: string;
	readonly rowHostNodeId?: string;
	readonly collectionGraphNodeId: string;
	readonly collectionPath: ReadonlyArray<string>;
	readonly keyPath: ReadonlyArray<string>;
	readonly keyParts?: ProtocolRepeatKeyParts;
	// See SemanticKeyedRepeat: set only for a repeat inside another repeat's row.
	readonly enclosingRepeatId?: string;
	readonly enclosingItemPath?: ReadonlyArray<string>;
	// A collection written as an expression over the enclosing rows; the collection fields then name the enclosing item.
	readonly enclosingRowCollection?: {
		readonly source: string;
		readonly componentName: string;
		readonly reads: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
	};
	readonly rowElementHandles?: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly handleId: string;
		readonly name: string;
		readonly plural?: boolean;
	}>;
	readonly rowBehaviors?: ReadonlyArray<PayloadRowBehavior>;
};

/** A behavior on an element in this repeat's rows (not a nested repeat's): `inputPaths[i]` is argument i's path in the row item, null for a constant or a graph read. */
export type PayloadRowBehavior = PayloadBehavior & {
	readonly inputPaths: ReadonlyArray<ReadonlyArray<string> | null>;
};

export type PayloadArenaArtifact = {
	readonly passId: 'payload-arena';
	readonly state: {
		readonly cells: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly name: string;
			readonly valueKind: SemanticGraphBinding['valueKind'];
		}>;
		readonly storage: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly key: string;
		}>;
		readonly computed: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly name: string;
			readonly async: boolean;
			readonly functionSource?: string;
			readonly dependencies?: ReadonlyArray<SemanticGraphDependency>;
		}>;
		readonly sharedDefinitions: ReadonlyArray<{
			readonly id: string;
			readonly name: string;
			readonly exportedName: string;
			readonly scope?: SemanticSharedScope;
			readonly dependencies?: ReadonlyArray<SemanticSharedDependency>;
			readonly returnProperties?: ReadonlyArray<SemanticSharedReturnProperty>;
			readonly graphNodeIds: ReadonlyArray<string>;
		}>;
	};
	readonly view: {
		readonly locators: ReadonlyArray<{
			readonly hostNodeId: string;
			readonly strategy: 'dom-order';
			readonly index: number;
			readonly tagName: string;
		}>;
		readonly keyedRepeats: ReadonlyArray<PayloadKeyedRepeat>;
		readonly events: SemanticGraphArtifact['events'];
		readonly domUpdates: ReadonlyArray<{
			readonly hostNodeId: string;
			readonly source: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			readonly target: SemanticTemplateBindingTarget;
		}>;
		readonly behaviors: ReadonlyArray<PayloadBehavior>;
		readonly elementHandles: ReadonlyArray<{
			readonly hostNodeId: string;
			readonly handleId: string;
			readonly name: string;
			readonly plural?: boolean;
		}>;
		readonly asyncBoundaries: ReadonlyArray<PayloadAsyncBoundary>;
		// Reads authored directly in a branch arm, with no host of their own.
		// They refresh the arm's own range instead of the enclosing element.
		readonly branchContentReads?: ReadonlyArray<{
			readonly branchSiteId: string;
			readonly source: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
		readonly branchSites: ReadonlyArray<{ readonly id: string; readonly anchorOrder: number }>;
	};
	readonly diagnostics: ReadonlyArray<PayloadArenaDiagnostic>;
};

export type SymbolResolverInput = {
	readonly semanticGraph: SemanticGraphArtifact;
	readonly payloadArena: PayloadArenaArtifact;
	readonly stateLowering?: StateLoweringArtifact;
	// The imported interfaces name the spread hosts a consumer's props land on.
	readonly source?: Pick<CompileTsrxModuleInput, 'importedModuleInterfaces'>;
};

/**
 * A shared() method body this symbol adopted from a file other than the one
 * being compiled.
 *
 * The splice copies authored text, not scope: the definition module's own
 * imports never travel with it, and this module's imports are matched against
 * the copied text by name alone. Both halves are recorded here because both are
 * silent otherwise — the first ships a free name that throws on the first
 * dispatch, the second binds the foreign body's name to the consumer's value.
 */
/** A `shared()` callback call whose inlined body took another name for the store's own state. */
export type RespelledCallback = {
	readonly definitionId: string;
	readonly calleeSource: string;
	/** The callee as the symbol's source spells it. */
	readonly spelled: string;
};

export type PlannedSymbolCrossModuleInline = {
	/** The files the adopted bodies were authored in. */
	readonly definitionFilenames: ReadonlyArray<string>;
	/** Each definition whose methods were adopted, with the names those bodies read freely (absent when unreadable). */
	readonly adopted: ReadonlyArray<{
		readonly definitionId: string;
		readonly freeNames?: ReadonlyArray<string>;
		/** The subset of those names the definition's own file binds nowhere: globals there, and globals in the copy. */
		readonly globalNames?: ReadonlyArray<string>;
	}>;
	/** The `instance.method` calls whose bodies were adopted. */
	readonly methods: ReadonlyArray<string>;
	/** This module's import locals whose names occur in the adopted text. */
	readonly capturedImportNames: ReadonlyArray<string>;
};

export type ReadAfterWriteDerive = {
	readonly graphNodeId: string;
	readonly deriveSymbolId: string;
	readonly dependencies: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

export type PlannedSymbol =
	| {
			readonly id: string;
			readonly kind: 'event-handler';
			readonly hostNodeId: string;
			readonly eventName: string;
			readonly source: string;
			readonly sourceSpan?: SourceSpan;
			readonly parameters: ReadonlyArray<string>;
			readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
			readonly crossModuleInline?: PlannedSymbolCrossModuleInline;
			readonly respelledCallbacks?: ReadonlyArray<RespelledCallback>;
			readonly inlinedFactoryLocals?: ReadonlyArray<string>;
			readonly order: number;
			readonly reads?: ReadonlyArray<LoweredStateRead>;
			readonly writes?: ReadonlyArray<LoweredStateWrite>;
			// Method calls on element() handles inside the handler, with their
			// offset into the handler source for statement-order emission.
			readonly elementHandleCalls?: ReadonlyArray<{
				readonly handleName: string;
				readonly method: string;
				readonly source: string;
				readonly argumentSources: ReadonlyArray<string>;
				readonly offset: number;
				readonly endOffset: number;
				readonly required?: true;
			}>;
			readonly elementHandleReads?: ReadonlyArray<LoweredElementHandleRead>;
			// Reads that answer as the screen shows them while an async value they pair with refreshes.
			readonly shownReads?: ReadonlyArray<{
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			}>;
			// Async values whose key reads a symbol this handler writes, marked busy from its entry.
			readonly entryMarks?: ReadonlyArray<string>;
			// Sync computeds something may read after a write this symbol makes, each derived again at that read.
			readonly readsAfterWrite?: ReadonlyArray<ReadAfterWriteDerive>;
			// `@catch (error, reset)` handler calls, each with the async values its block reads, upstream first.
			readonly catchResets?: ReadonlyArray<{
				readonly name: string;
				readonly resets: ReadonlyArray<ReadonlyArray<string>>;
			}>;
			// A rejection from this handler publishes the runner of its nearest `@catch` boundary as failed.
			readonly catchRunnerGraphNodeId?: string;
			/** The handler sees its event's form field as it was at the event. */
			readonly seesFieldAtEvent?: true;
			/** And notes its event on the states it writes. */
			readonly notesFieldWrites?: true;
			/** Its field shows a number in a list row, whose value the row's own code writes: the field itself then leaves out what it already says. */
			readonly rowNumberField?: true;
			/** Its field shows the states it writes again once it has run. */
			readonly fieldFollows?: FieldFollows;
			/** An async submit handler: a repeat of a submission it still runs is dropped. */
			readonly submitsOnce?: true;
			/** Its list (`onClick={[a, b]}`), when one of the handlers before the last can fail after it returned. */
			readonly inList?: string;
	  }
	| {
			readonly id: string;
			readonly kind: 'callback-prop';
			readonly componentEdgeId: string;
			readonly propName: string;
			/** Planned for a prop's `handlerValue`, not a function the author passed. */
			readonly answersValue?: true;
			readonly source: string;
			readonly sourceSpan?: SourceSpan;
			readonly parameters?: ReadonlyArray<string>;
			readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
			readonly crossModuleInline?: PlannedSymbolCrossModuleInline;
			readonly respelledCallbacks?: ReadonlyArray<RespelledCallback>;
			readonly inlinedFactoryLocals?: ReadonlyArray<string>;
			readonly reads?: ReadonlyArray<LoweredStateRead>;
			readonly writes?: ReadonlyArray<LoweredStateWrite>;
			readonly elementHandleReads?: ReadonlyArray<LoweredElementHandleRead>;
			// Async values whose key reads a symbol this callback writes, marked busy from its entry.
			readonly entryMarks?: ReadonlyArray<string>;
			// Sync computeds something may read after a write this symbol makes, each derived again at that read.
			readonly readsAfterWrite?: ReadonlyArray<ReadAfterWriteDerive>;
			// This callback prop's `@catch (error, reset)` source calls, each with the async values its block reads, upstream first.
			readonly catchResets?: ReadonlyArray<{
				readonly name: string;
				readonly resets: ReadonlyArray<ReadonlyArray<string>>;
			}>;
			readonly catchRunnerGraphNodeId?: string;
			/** The handler sees its event's form field as it was at the event. */
			readonly seesFieldAtEvent?: true;
			/** And notes its event on the states it writes. */
			readonly notesFieldWrites?: true;
			/** A write to one of these states counts as a change to what its component was handed, even one that leaves it as it was. */
			readonly handsBack?: HandsBack;
			/** `ExtractedCaptureSymbol.levelRows`. */
			readonly levelRows?: LevelRows;
	  }
	| {
			readonly id: string;
			readonly kind: 'dom-update';
			readonly hostNodeId: string;
			readonly source: string;
			readonly graphNodeId: string;
			readonly target: PayloadArenaArtifact['view']['domUpdates'][number]['target'];
			/** The edge whose content holds this text: the child's element shows it, and the record says which one. */
			readonly contentOfEdgeId?: string;
			/** The text stands straight inside a part of a @try block, behind this comment while that part shows. */
			readonly asyncArmMark?: string;
			/** Writes the `value` of an input that may show a number. */
			readonly numberField?: true;
	  }
	| {
			readonly id: string;
			readonly kind: 'behavior';
			readonly hostNodeId: string;
			readonly source: string;
			readonly functionSource: string;
			readonly inputSources: ReadonlyArray<string>;
			readonly moduleImport?: SemanticModuleImport;
			readonly order: number;
			readonly carriesBodyFunctions?: true;
			readonly callsFactory?: true;
			readonly moduleScopeFactory?: true;
			// Present for an inline function that reads or writes its component's graph.
			readonly graphAccess?: {
				readonly sourceSpan: SourceSpan;
				readonly parameters: ReadonlyArray<string>;
				/** The function with the shared() method calls it makes replaced by their bodies, when it makes any. */
				readonly source?: string;
				readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
				readonly crossModuleInline?: PlannedSymbolCrossModuleInline;
				readonly respelledCallbacks?: ReadonlyArray<RespelledCallback>;
				readonly inlinedFactoryLocals?: ReadonlyArray<string>;
				readonly reads: ReadonlyArray<LoweredStateRead>;
				readonly writes: ReadonlyArray<LoweredStateWrite>;
				readonly elementHandleReads?: ReadonlyArray<LoweredElementHandleRead>;
				readonly catchResets?: ReadonlyArray<{
					readonly name: string;
					readonly resets: ReadonlyArray<ReadonlyArray<string>>;
				}>;
			};
	  }
	| {
			readonly id: string;
			readonly kind: 'state-initializer';
			readonly graphNodeId: string;
			readonly name: string;
			readonly source: string;
			readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
	  }
	| {
			// A component body assigning into its shared instance
			// (`s.disabled = props.disabled`). The function returns the whole node
			// value with the assigned property merged in, so it can replace the
			// factory initial for that component's instance alone.
			readonly id: string;
			readonly kind: 'shared-seed';
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			readonly componentName: string;
			readonly name: string;
			readonly source: string;
			readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
			// A callback-slot seed reads no authored expression: its value is the id
			// of the symbol this component's own callback prop was compiled into,
			// which the composing edge already hands the root among its props.
			readonly callbackSlotPropName?: string;
	  }
	| {
			readonly id: string;
			readonly kind: 'async-computed-runner';
			readonly graphNodeId: string;
			readonly name: string;
			readonly source: string;
			readonly dependencies?: ReadonlyArray<SemanticGraphDependency>;
			readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
	  }
	| {
			readonly id: string;
			readonly kind: 'sync-computed-derive';
			readonly graphNodeId: string;
			readonly name: string;
			readonly source: string;
			readonly dependencies?: ReadonlyArray<SemanticGraphDependency>;
			readonly moduleImports?: ReadonlyArray<SemanticModuleImport>;
			// Present when the whole body is a roster position query, which lowers to
			// one call instead of to graph reads of two DOM locators.
			readonly rosterPosition?: SemanticElementRosterPosition;
			// Present when the whole body is a roster count query.
			readonly rosterCount?: SemanticElementRosterCount;
	  }
	| {
			readonly id: string;
			readonly kind: 'async-boundary-update';
			readonly boundaryId: string;
			readonly graphNodeId: string;
	  }
	| {
			readonly id: string;
			readonly kind: 'branch-update';
			readonly branchSiteId: string;
			readonly testSource: string;
			readonly testReads: ReadonlyArray<{
				readonly source: string;
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			}>;
	  };

export type SymbolResolverPlan = {
	readonly passId: 'symbol-resolver';
	readonly dynamicImportOwner: 'generated-symbol-resolver';
	readonly symbols: ReadonlyArray<PlannedSymbol>;
	readonly syncPolicies: ReadonlyArray<{
		readonly eventId: string;
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly syncPolicy?: SemanticSyncPolicy;
	}>;
	readonly diagnostics: ReadonlyArray<PayloadArenaDiagnostic>;
};

/** One keyed row on the way to a row item: its collection, read off the graph or off the enclosing row's item, and the key path its rows are named by. */
export type RowLocalStep = {
	readonly rowIndex: number;
	readonly keyPath: ReadonlyArray<string>;
	readonly keyParts?: ProtocolRepeatKeyParts;
	readonly indexKey?: true;
	readonly graphNodeId?: string;
	readonly collectionPath?: ReadonlyArray<string>;
	readonly itemPath?: ReadonlyArray<string>;
};

export type LevelRows = ReadonlyArray<{ readonly name: string; readonly rows: ReadonlyArray<RowLocalStep> }>;

export type BoundSymbolCaptureRoute = Exclude<
	CaptureSlotRoute,
	{ readonly kind: 'unsupported-opaque' }
>;

// A bound row is data only. Its opaque ID addresses one rendered component-edge
// path; the generated resolver turns the row into an adapter at load time.
export type BoundSymbolResolverRow = {
	readonly id: string;
	readonly baseSymbolId: string;
	// Imported symbols keep their child-local base ID for view composition, while
	// the parent resolver loads the edge-scoped symbol route registered by the bundler.
	readonly loaderSymbolId?: string;
	// The rendered instance the base symbol's own graph nodes were composed
	// under: one segment per imported component edge in the ancestry.
	readonly instancePath?: string;
	// The host-id path of that instance, for a component that binds an element() handle: its handles are filed under host ids, which number edges per parent, not per module.
	readonly hostPath?: string;
	// Per ancestry edge when one sits in a keyed repeat: the host-id segment, the instance segment, and how many row segments precede it.
	readonly rowPieces?: ReadonlyArray<
		readonly [hostSegment: string, instanceSegment: string, rows: number]
	>;
	// The base symbol reads or writes a page-space node (`shared:`, `storage:`), which no instance path qualifies.
	readonly touchesPageSpaceGraph?: true;
	// The base symbol reads element() handles: its component's own, or only those of a widget.
	readonly readsElementHandle?: 'own' | 'shared';
	// An attach behavior: its result is its cleanup, so nothing waits for the callbacks it runs.
	readonly behavior?: true;
	readonly componentEdgePath: ReadonlyArray<string>;
	readonly ancestry: ReadonlyArray<{
		readonly componentEdgeId: string;
		readonly branchScopeIds: ReadonlyArray<string>;
		readonly keyedRepeatScopeIds: ReadonlyArray<string>;
	}>;
	readonly captureSlots: ReadonlyArray<{
		readonly slotId: string;
		readonly path: ReadonlyArray<string>;
		readonly route: BoundSymbolCaptureRoute;
		readonly legacyGraphRead?: {
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		};
	}>;
};

export type BoundSymbolResolverArtifact = {
	readonly passId: 'bound-symbol-resolver';
	readonly rows: ReadonlyArray<BoundSymbolResolverRow>;
	// The instance path this module's render emission spells for each of its
	// composed component edges. The bundler registers one symbol route per entry
	// instead of restating the instance grammar.
	readonly componentEdgeInstancePaths?: ReadonlyArray<{
		readonly componentEdgeId: string;
		readonly instancePath: string;
	}>;
};

export type BoundSymbolResolverInput = {
	readonly semanticGraph: SemanticGraphArtifact;
	readonly captureAnalysis: CaptureAnalysisArtifact;
};

export type CaptureAnalysisInput = {
	/** The module's own source, so a refusal can name the line a handler would throw on. */
	readonly moduleSource?: string;
	readonly semanticGraph: SemanticGraphArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly symbols?: SymbolResolverModuleInput['symbols'];
	/** The flips a caller's changing prop runs, which read props by their branch record's routes. */
	readonly callerOpened?: ReadonlySet<string>;
	/** While one symbol's props are routed: see ExtractedCaptureSymbol. */
	readonly inOwnRow?: true;
};

export type CaptureAnalysisDiagnostic = CompilerDiagnostic & {
	readonly code:
		| 'MARKLESS_ASYNC_BOUNDARY_REQUIRED'
		| 'MARKLESS_CAPTURE_UNSUPPORTED_VALUE'
		| 'MARKLESS_AWAITED_VALUE_IN_BODY'
		| 'MARKLESS_CAPTURE_OPAQUE_PROP'
		| 'MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED'
		| 'MARKLESS_EVENT_HANDLER_EMIT_UNSUPPORTED'
		| 'MARKLESS_SHARED_FACTORY_CLASS_INSTANCE'
		| 'MARKLESS_STATE_PROPERTY_CLASS_INSTANCE'
		| 'MARKLESS_STATE_CLASS_INSTANCE';
	readonly phase: 'capture-analysis';
	readonly passId: 'capture-analysis';
	readonly symbolId?: string;
	readonly componentEdgeId?: string;
	readonly componentName?: string;
	readonly propName?: string;
	readonly source: string;
};

export type CaptureSlotRoute =
	| {
			readonly kind: 'graph-reference';
			readonly componentEdgeId?: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			/** Edges of `componentEdgePath` above the component that owns `graphNodeId`, when a prop forwarded it from further up. */
			readonly ownerEdgeCount?: number;
			/** `graphNodeId` is an async computed: the browser graph holds its snapshot, and the prop is its settled value. */
			readonly asyncValue?: true;
	  }
	| {
			readonly kind: 'compiler-known-constant';
			readonly componentEdgeId: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly value: unknown;
	  }
	| {
			readonly kind: 'callback-route';
			readonly componentEdgeId: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly callbackSymbolId: string;
			/** The callback answers a value the caller's row works out, not a call: this is the path read off what it returns. */
			readonly value?: ReadonlyArray<string>;
			/** The instance path of the component whose callback this is, when it is not the module root. */
			readonly composerPath?: string;
			// The callback names its own keyed bound row, which places itself by this many of the dispatching row's pieces.
			readonly callbackRowPieces?: number;
			// The callback was written in a keyed row and reads its component's own props or state: how many of the bound row's pieces lead to that component.
			readonly writerPieces?: number;
			// The callback reads its component's own props and is called from a row further down: how many edges lie between the two.
			readonly callerEdges?: number;
			// The row items the callback reads, when it is called from a row of the child's own, whose event brings only that row's.
			readonly rowItems?: ReadonlyArray<{ readonly name: string; readonly rows: ReadonlyArray<RowLocalStep> }>;
			// As a row-local route's: the edge whose rows those are, then its place on the bound row's path.
			readonly rowEdgeId?: string;
			readonly rowPiece?: number;
	  }
	| {
			// A widget part invokes a callback slot on its shared instance. The family
			// module cannot name the consumer's handler, so a composing module resolves
			// this against the enclosing widget root's edge and replaces it with the
			// ordinary callback route that edge proves.
			readonly kind: 'widget-callback-route';
			readonly componentEdgeId?: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly sharedDefinitionId: string;
			readonly slotName: string;
			// The widget root's own prop name, which need not match the slot name.
			readonly rootPropName: string;
			readonly rootComponentName: string;
	  }
	| {
			// The resolved widget-callback escape: the answering symbol id is a graph
			// node of the widget's own definition, so the part's dispatch reaches it
			// through the same instance-qualified graph its other reads resolve by.
			readonly kind: 'callback-slot-route';
			readonly componentEdgeId?: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly graphNodeId: string;
			// Which of this module's own callback props answers the slot, so the
			// emitted symbol for it binds the dispatched arguments rather than the event.
			readonly rootPropName: string;
			readonly rootComponentName: string;
	  }
	| {
			// An imported descendant reads a prop owned by this forwarding component.
			// A consuming module replaces this compiler-only route when it composes the
			// forwarding component through a concrete instance edge.
			readonly kind: 'passthrough-route';
			readonly componentEdgeId: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly bindingId: string;
			readonly propName: string;
			readonly path: ReadonlyArray<string>;
	  }
	| {
			// The keyed row's item the edge passed (`item`, `item.cell`), read at dispatch from the row it fired in.
			readonly kind: 'row-local';
			readonly componentEdgeId: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly itemName: string;
			readonly path: ReadonlyArray<string>;
			// An edge in nested rows finds the item by the keys its dispatching record's path spells, outermost row first.
			readonly rows?: ReadonlyArray<RowLocalStep>;
			// The edge whose rows those are; a bound row replaces it with that edge's place on its path.
			readonly rowEdgeId?: string;
			readonly rowPiece?: number;
	  }
	| {
			readonly kind: 'unsupported-opaque';
			readonly componentEdgeId: string;
			readonly componentEdgePath?: ReadonlyArray<string>;
			readonly expression: string;
			readonly sourceSpan?: SourceSpan;
			// The consumer passed no such prop, so the diagnostic names the missing
			// prop instead of an authored runtime expression.
			readonly absentProp?: true;
			// The call or member read of the absent prop, as written, that would throw.
			readonly absentUse?: {
				readonly kind: 'call' | 'member' | 'use';
				readonly source: string;
				readonly at?: SourcePosition;
			};
			// The expression reads only the keyed row's item or index: rendered with the row, never live.
			readonly rowValue?: true;
			// The expression reads the keyed row, maybe with page state: the row keeps it current in the props of the component it is handed to.
			readonly heldByRow?: true;
			/** The `@for` whose row the expression reads together with state. */
			readonly rowStateRepeatId?: string;
			/** How a handler gets this value instead. */
			readonly handlerRoute?: Extract<CaptureSlotRoute, { readonly kind: 'callback-route' }>;
			// The expression reads nothing the browser can change: the child's own props hold the value it rendered with.
			readonly fixedValue?: true;
			readonly unroutableHandler?: { readonly why: string; readonly rewrite: string };
	  };

// A slot belongs to one authored binding in one component and may have one
// route per incoming component edge. Repeated child instances therefore share
// base symbol code without sharing instance values.
export type CaptureSlot = {
	readonly id: string;
	readonly bindingId: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
	readonly owner: {
		readonly componentId?: string;
		readonly componentName?: string;
		readonly declarationSpan?: SourceSpan;
	};
	readonly propName?: string;
	/** An attach behavior calls this prop, or passes it to a call that may. */
	readonly mayCall?: true;
	/** A computed finds a callback here by its id, and reads the prop itself for a plain value alone. */
	readonly toldById?: true;
	/** A callback prop of a component that renders itself: each level finds the one it was given in its own props. */
	readonly levelCallback?: true;
	/** The slot's component is exported: its uses in this file are not all of them, and another module's passes its own value. */
	readonly exportedOwner?: true;
	readonly path: ReadonlyArray<string>;
	/** The slot belongs to this sync computed's derive, which the symbol runs after its writes. */
	readonly deriveSymbolId?: string;
	// Every field path of the prop this symbol reaches; a constant route keeps only these.
	readonly fieldPaths?: ReadonlyArray<ReadonlyArray<string>>;
	readonly routes: ReadonlyArray<CaptureSlotRoute>;
};

/** A file, line and column (both from 1), for naming code another module's compile cannot see. */
export type SourcePosition = {
	readonly filename: string;
	readonly line: number;
	readonly column: number;
};

export type ExtractedCaptureSymbol = {
	readonly symbolId: string;
	readonly loaderSymbolId?: string;
	readonly kind: PlannedSymbol['kind'];
	readonly source: string;
	/** Where a handler's source starts in its own file, so a composing module can name a line in it. */
	readonly sourceStart?: SourcePosition;
	readonly graphWrites?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly owner?: {
		readonly componentId?: string;
		readonly componentName?: string;
	};
	// This symbol reads or writes a page-space graph id (a shared() graph, a
	// storage slot). A composing module that instance-scopes it must ask the
	// runtime which space an id belongs to instead of prefixing the path.
	readonly touchesPageSpaceGraph?: true;
	/** Whose element() handles the symbol reads. For its component's own, a composer has to say which instance it runs in; a widget's are named by the widget. */
	readonly readsElementHandle?: 'own' | 'shared';
	/** A handler or callback in a keyed row of its own component, or a callback its component's child calls from such a row: its event brings that row's item, and no item of a row around the component. */
	readonly inOwnRow?: true;
	/** The row items a callback given to a component that renders itself reads, each with the way to find it by key. */
	readonly levelRows?: LevelRows;
	/** Where the symbol's component sits below the edge that binds it, for a claim a child republished from its own child. */
	readonly innerInstancePath?: string;
	/** The same place as a bound row's pieces, for a composer whose edge sits in a keyed repeat. */
	readonly innerRowPieces?: BoundSymbolResolverRow['rowPieces'];
	/** A claim the child passed on from one of its own children: its id is that grandchild's, not one the child declared. */
	readonly forwarded?: true;
	readonly captureSlots: ReadonlyArray<CaptureSlot>;
};

export type CaptureAnalysisArtifact = {
	readonly passId: 'capture-analysis';
	readonly boundResolverRows?: ReadonlyArray<BoundSymbolResolverRow>;
	readonly componentEdgeInstancePaths?: BoundSymbolResolverArtifact['componentEdgeInstancePaths'];
	// The components this module declares, and which of them each of its component edges sits in.
	readonly componentComposition?: {
		readonly components: ReadonlyArray<string>;
		readonly edgeParents: Readonly<Record<string, string>>;
	};
	readonly extractedSymbols: ReadonlyArray<ExtractedCaptureSymbol>;
	readonly diagnostics: ReadonlyArray<CaptureAnalysisDiagnostic>;
};

export type SymbolModulesInput = {
	readonly source?: SemanticGraphInput;
	readonly semanticGraph?: SemanticGraphArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly captureAnalysis: CaptureAnalysisArtifact;
	readonly renderData?: RenderDataArtifact;
	readonly publicRenderPlan?: PublicRenderPlanArtifact;
	// A re-render of the page answers an arm only when the module emitted render data.
	readonly publicRenderModule?: Pick<PublicRenderModuleArtifact, 'renderDataModuleSource'>;
	// Boundary update modules return the planned records of the arm they render.
	readonly protocolView?: ProtocolViewPayloadWithArmRecords;
	// Consumer builds drop the authored-source strings: nothing reads them at
	// runtime, and every symbol chunk pays for them at load.
	readonly omitAuthoredSource?: boolean;
};

export type GeneratedSymbolModule = {
	readonly symbolId: string;
	readonly kind: PlannedSymbol['kind'];
	readonly exportName: string;
	readonly source: string;
	/** Where `source` was written; with `authoredPositions` only. */
	readonly written?: import('./authored-positions.ts').PrintedPositions;
	/** Exports of this module's other symbols the source names; the bundler imports each under `localName`. */
	readonly symbolImports?: ReadonlyArray<{
		readonly symbolId: string;
		readonly localName: string;
	}>;
};

// A branch flip whose module this pass refuses to emit, rather than let the payload name it.
export type SymbolModulesDiagnostic = CompilerDiagnostic & {
	readonly code:
		| 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER'
		| 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED'
		| 'MARKLESS_BODY_VALUE_WRITES_STATE'
		| 'MARKLESS_ELEMENT_UNADDRESSABLE'
		| 'MARKLESS_MODULE_INSTANCE_DIVERGENT_HANDLERS'
		| 'MARKLESS_SHARED_METHOD_CROSS_MODULE'
		| 'MARKLESS_SHARED_INSTANCE_EXPORTED_FUNCTION'
		| 'MARKLESS_SHARED_COMPUTED_CROSS_MODULE'
		| 'MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE'
		| 'MARKLESS_PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT';
	readonly phase: 'public-render';
	readonly passId: 'symbol-modules';
};

/**
 * A branch this pass could build no arm parts for, whose every refusal was a
 * same-module component that has to run. Rebuilding the markup here is
 * impossible, but re-rendering the page through the prerender evaluator does
 * run the component. This pass accepts the candidate, and drops the refusal
 * beside it, when the module has render data and every component it renders
 * is linked; the link pass then emits the escalation symbol on the same facts.
 */
export type ArmEscalationCandidate = {
	readonly branchSiteId: string;
	readonly symbolId: string;
	/** An arm content can render a widget in, which the flip files before its records register. */
	readonly rootsWidgets?: true;
	/** With `rootsWidgets`: the component whose template holds the block. */
	readonly componentName?: string;
	/** An arm renders a component that seeds a shared() instance, so what it renders with it reads that seed. */
	readonly seedsShared?: true;
	/** An arm shows an async value that outlives it, which a save made while the arm is closed leaves to ask again when it opens. */
	readonly showsKeptAsync?: true;
	/** An arm draws `@for` rows, which the flip notes the state of until they are wired. */
	readonly drawsRows?: true;
	/** The arms with no content, which the flip shows without rendering the page. */
	readonly emptyArms?: ReadonlyArray<number>;
	/** The test reads only props, so the flip runs for whichever instance's caller changed one, in a keyed row included. */
	readonly decidedByProps?: true;
	/** An arm of a component that takes props holds a block that flips by a render of its own, which reads those props where this flip does. */
	readonly holdsFlips?: true;
};

/**
 * A branch whose arms cannot be rebuilt but whose test reads only the owning
 * component's props. It ships correctly only while no caller passes those props
 * a value that changes, which the build checks across every caller.
 */
export type PropDecidedBranch = {
	readonly componentName: string;
	readonly props: ReadonlyArray<string>;
	readonly symbolId: string;
	readonly diagnostic: SymbolModulesDiagnostic;
	/**
	 * What the flip cannot rebuild, the browser can render instead: `available` once the build names a prop some
	 * caller changes in `changingProps`, `linked` when this compile was given one.
	 */
	readonly browserRender?: 'available' | 'linked';
	/** What the browser would render can root a widget, as on an escalation candidate. */
	readonly rootsWidgets?: true;
	/** What the browser would render seeds a shared() instance, as on an escalation candidate. */
	readonly seedsShared?: true;
};

export type SymbolModulesArtifact = {
	readonly passId: 'symbol-modules';
	readonly modules: ReadonlyArray<GeneratedSymbolModule>;
	readonly diagnostics: ReadonlyArray<CaptureAnalysisDiagnostic | SymbolModulesDiagnostic | SemanticGraphDiagnostic>;
	readonly armEscalationCandidates?: ReadonlyArray<ArmEscalationCandidate>;
	readonly propDecidedBranches?: ReadonlyArray<PropDecidedBranch>;
};

export type RuntimeDemandMapRecordKind =
	| ProtocolEventActionKind
	| 'async-boundary'
	| 'behavior'
	| 'branch'
	| 'dom-update'
	| 'element-handle'
	| 'keyed-repeat'
	| 'overlay';

export type RuntimeDemandMapRecord = {
	readonly recordId: string;
	readonly kind: RuntimeDemandMapRecordKind;
	readonly hostNodeId?: string;
	readonly eventName?: string;
	readonly symbolIds?: ReadonlyArray<string>;
	readonly runtimeModuleIds: ReadonlyArray<string>;
};

export type RuntimeDemandMapAction = {
	readonly hostNodeId: string;
	readonly eventName: string;
	readonly recordKind: ProtocolEventActionKind | 'keyed-repeat-row';
	readonly recordKinds: ReadonlyArray<RuntimeDemandMapRecordKind>;
	readonly payloadRecordIds: ReadonlyArray<string>;
	readonly runtimeModuleIds: ReadonlyArray<string>;
	readonly plan?: RuntimeDemandMapActionPlan | RuntimeDemandMapClosurePlan;
	/**
	 * Every symbol and runtime module this action's first use can load: its handlers,
	 * the computeds, updates, arms, rows and async settles its writes reach, the
	 * handlers those arms and rows wire, and the same in every child module its
	 * writes re-render. Complete once joined with every page module's `firstUsePage`
	 * for its page-space writes and calls. `'unknown'` when any consequence could
	 * not be classified.
	 */
	readonly firstUse?: RuntimeDemandMapFirstUseReach;
};

export type RuntimeDemandMapFirstUse = {
	readonly symbolIds: ReadonlyArray<string>;
	readonly runtimeModuleIds: ReadonlyArray<string>;
	// Symbols of other modules, by the compiled file that owns them.
	readonly foreign?: ReadonlyArray<{
		readonly file: string;
		readonly symbolIds: ReadonlyArray<string>;
	}>;
	// Page-space cells (`shared:`, `storage:`) this use changes; readers may live in any page module.
	readonly pageSpaceWrites?: ReadonlyArray<string>;
	// Values this use may call that a composing module supplies.
	readonly calls?: ReadonlyArray<RuntimeDemandMapFirstUseCall>;
};

export type RuntimeDemandMapFirstUseReach = RuntimeDemandMapFirstUse | 'unknown';

export type RuntimeDemandMapFirstUseCall =
	// A prop of a component compiled in `file`, or in the module that owns the use when absent.
	| { readonly file?: string; readonly prop: string }
	// A widget callback slot node, answered by the root prop a page module binds into it.
	| { readonly slot: string };

/**
 * What one module contributes to the first use of every action on a page it is
 * part of. Read by the build-time pack planner only.
 */
export type RuntimeDemandMapFirstUsePage = {
	// What resume start runs in this module and its composed children, whichever action wakes the page.
	readonly resume: RuntimeDemandMapFirstUseReach;
	// What runs here when a runtime that is already live adopts the arms the server streams.
	readonly streamedSettle?: RuntimeDemandMapFirstUseReach;
	// What re-runs here when another module changes a page-space cell this module reads.
	readonly pageSpaceReaders: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly reach: RuntimeDemandMapFirstUseReach;
	}>;
	// Props this module passes that a child may call. A passed prop missing here holds no code.
	readonly passedProps: ReadonlyArray<RuntimeDemandMapPassedProp>;
	// The root prop each widget callback slot this module binds is answered by.
	readonly callbackSlots: ReadonlyArray<{ readonly slot: string; readonly prop: string }>;
};

export type RuntimeDemandMapPassedProp = {
	// The receiving component's compiled file: this module when absent, any file when `null`.
	readonly file?: string | null;
	// Absent for a spread, which passes every name but `excludeNames`.
	readonly prop?: string;
	readonly excludeNames?: ReadonlyArray<string>;
	// What calling the value runs; `'same-prop'` when it is this module's own prop of the same name.
	readonly reach: RuntimeDemandMapFirstUseReach | 'same-prop';
};

export type RuntimeDemandMapActionPlan = {
	readonly version: 1;
	readonly kind: 'scalar' | 'row';
	readonly symbolId: string;
	readonly cell: string;
	readonly write: {
		readonly kind: 'assign' | 'update';
		readonly value?: unknown;
		readonly valueKind?: 'undefined';
		readonly localPath?: ReadonlyArray<string>;
		readonly updateOperator?: UpdateOperator;
	};
	readonly textUpdates: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly graphNodeId: string;
		readonly symbolId: string;
		readonly prefix?: string;
		readonly suffix?: string;
	}>;
	readonly repeatId?: string;
	readonly fullDecodeCells?: ReadonlyArray<string>;
};

/**
 * An action whose whole write closure is synchronous and page-local: its real
 * handler runs against a store holding only `cells`, the `computed` it reaches
 * re-derive in the listed (dependency-first) order, and `updates` are the text
 * and attribute updates reading anything the handler may change. Ids are the
 * module's own; a composed instance qualifies them with its instance path.
 */
export type RuntimeDemandMapClosurePlan = {
	readonly version: 1;
	readonly kind: 'closure';
	readonly symbolId: string;
	/** The handler can send a request, so a page that shows a loaded value runs it from full resume instead. */
	readonly sends?: true;
	readonly cells: ReadonlyArray<string>;
	readonly computed: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly deriveSymbolId: string;
	}>;
	readonly updates: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
		readonly symbolId: string;
	}>;
};

export type RuntimeDemandClass = 'plain-ssr' | 'prerender';

export type RuntimeDemandMapArtifact = {
	readonly passId: 'runtime-demand-map';
	readonly version: 1;
	/** Some handler here may send a request, after which every async value on the page loads again. */
	readonly sendsRequests?: true;
	readonly recordKinds: ReadonlyArray<{
		readonly kind: RuntimeDemandMapRecordKind;
		readonly replaced: boolean;
	}>;
	readonly symbols: ReadonlyArray<{
		readonly symbolId: string;
		readonly kind: PlannedSymbol['kind'];
		readonly runtimeModuleIds: ReadonlyArray<string>;
	}>;
	readonly payloadRecords: ReadonlyArray<RuntimeDemandMapRecord>;
	readonly actions: ReadonlyArray<RuntimeDemandMapAction>;
	/**
	 * Events written inside async-boundary and branch arms, which ride outside the flat event stream.
	 * Each names its outermost arm record as its own record. Only the build-time pack planner reads them.
	 */
	readonly armActions?: ReadonlyArray<RuntimeDemandMapAction>;
	/** Capability runtime modules some record of this module can demand, arms and rows included; complete for `RUNTIME_CAPABILITY_MODULE_IDS`. */
	readonly capabilityModuleIds?: ReadonlyArray<string>;
	/** Runtime modules the records inside this module's arms and rows demand; absent when some arm's records are not enumerable. */
	readonly nestedRecordModuleIds?: ReadonlyArray<string>;
	readonly unknownRecordModuleIds: ReadonlyArray<string>;
	readonly firstUsePage?: RuntimeDemandMapFirstUsePage;
	/** A `@for` of this module is keyed by `keyParts`, so the app's browser runtime must join keys; absent otherwise. */
	readonly joinedRepeatKeys?: true;
	/** A nested `@for` of this module reads its list from an expression over its enclosing rows, so the app's browser runtime must work such lists out; absent otherwise. */
	readonly nestedRowCollections?: true;
	/** A component in a `@for` row of this module is handed a value that also reads page state, so the app's browser runtime must compare such values; absent otherwise. */
	readonly rowPropValues?: true;
	/** A component of this module hands on a callback it may not have received to one that tells the difference; absent otherwise. */
	readonly relayedCallbacks?: true;
	/** An element in a `@for` row of this module has `el`, so the app's browser runtime must also find the rows of a list an arm shows; absent otherwise. */
	readonly rowHandles?: true;
	/** An element in a `@for` row of this module has `attach`, so the app's browser runtime must run row behaviors; absent otherwise. */
	readonly rowBehaviors?: true;
	/** A list row's callback may refuse what the component it is handed to has already changed. */
	readonly rowHands?: true;
	/** An `@if`, `@switch` or `@try` arm of this module that the browser renders holds a component that seeds a `shared()` instance, so the parts rendered with it must read that seed; absent otherwise. */
	readonly freshSharedSeeds?: true;
	/** A `@for` of this module can change but ships no way to build a new row, so the app's browser runtime must skip such rows and still place the rest; absent otherwise. */
	readonly unbuiltRows?: true;
	/** The components of this module with an `@if` arm that the browser renders and that can root a component with `shared()` state: where a caller hands one a value it follows, the flip must still reach the page's graph; absent otherwise. */
	readonly armWidgets?: ReadonlyArray<string>;
	/** An `@if`, a `@try` or a row of this module, or of one it renders, holds a handler that cancels an event which can lose the page, so a page the browser draws must be found from its root at the press; absent otherwise. */
	readonly blockCancels?: true;
	/** A list of this module draws for its rows a component with a `@for` inside an `@if`, or that renders one with it, so a new row must leave such a list to its `@if`; absent otherwise. */
	readonly closedRowLists?: true;
	/** A component of this module starts a widget, so what the app's browser runtime draws by itself must ask which one it stands in; absent otherwise. */
	readonly widgets?: true;
	/** A component of this module hands `{...rest}` on into a block or a list row, so the app's browser runtime must keep what its callers stated for the element there; absent otherwise. */
	readonly lateSpreads?: true;
	/** An element of this module binds a name only its property follows, such as `indeterminate`, so the app's browser runtime must set it in list rows too; absent otherwise. */
	readonly elementProperties?: true;
	/** Component rows whose list only props decide: `map` holds in place of this one while no caller changes the props `owners` name, which the build checks across every caller. Only the build-time pack planner reads it; absent otherwise. */
	readonly propDecidedRows?: {
		readonly owners: ReadonlyArray<{ readonly componentName: string; readonly props: ReadonlyArray<string> }>;
		readonly map: RuntimeDemandMapArtifact;
	};
	/** Row code this module's start code has every list on the page load in place of `replaces`. Only the build-time pack planner reads it; absent otherwise. */
	readonly rowStandIns?: ReadonlyArray<{ readonly replaces: string; readonly loads: string }>;
};

export type RuntimeDemandMapsArtifact = Record<RuntimeDemandClass, RuntimeDemandMapArtifact>;

export type TriggerGroupArtifact = {
	readonly passId: 'trigger-groups';
	readonly groups: ReadonlyArray<{
		readonly id: string;
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly graphNodeIds: ReadonlyArray<string>;
		readonly payloadRecordIds: ReadonlyArray<string>;
		readonly symbolIds: ReadonlyArray<string>;
	}>;
};

export type SymbolResolverModuleInput = {
	readonly literalImports?: boolean;
	// Imports the bound-row helpers from this module (see emitSymbolResolverHelpersModule) instead of inlining them.
	readonly helpersModuleId?: string;
	// Some bound rows belong to an imported child whose symbols still read their legacy prop cell.
	readonly importedCaptureRows?: boolean;
	// Small resolvers too: trigger-group resolvers set it so a packed build reaches every symbol it loads.
	readonly bundlerVisibleImports?: boolean;
	readonly buildId?: string;
	readonly resolverId?: string;
	readonly symbols: ReadonlyArray<{
		readonly id: string;
		readonly chunk: string;
		readonly exportName: string;
		readonly componentEdgeId?: string;
		// The component that declares this claim in the child module. A module
		// publishes one claim manifest for every component it exports, so an edge
		// is offered its siblings' claims too; the owner is what tells them apart.
		readonly ownerComponentName?: string;
		// Every component the child module declares: an edge placing one other than the owner reaches the owner's claim only as a republished row.
		readonly moduleComponentNames?: ReadonlyArray<string>;
		// Why the parent has to bind this row; a widget-callback claim binds the
		// callback slot alone and leaves the child's own captures to the child.
		readonly claimKind?: 'prop-bound' | 'widget-callback';
		readonly captureSymbol?: ExtractedCaptureSymbol;
	}>;
	readonly boundSymbols?: ReadonlyArray<BoundSymbolResolverRow>;
};

export type SymbolResolverModuleManifest = readonly [
	protocolVersion: number,
	buildId: string | null,
	resolverId: string | null,
	moduleUrls: ReadonlyArray<string>,
	exportNames: ReadonlyArray<string>,
	symbols: Readonly<Record<string, readonly [moduleIndex: number, exportIndex: number]>>,
];

export type ProtocolStatePayloadInput = {
	readonly semanticGraph: SemanticGraphArtifact;
	readonly payloadArena: PayloadArenaArtifact;
	readonly symbolResolver?: SymbolResolverPlan;
};

export type ProtocolViewPayloadInput = {
	readonly payloadArena: PayloadArenaArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly renderData?: RenderDataArtifact;
	readonly captureAnalysis?: CaptureAnalysisArtifact;
	readonly semanticGraph?: SemanticGraphArtifact;
	readonly source?: Pick<CompileTsrxModuleInput, 'importedModuleInterfaces' | 'routeRoot' | 'changingProps'>;
};

// Wire shape of a boundary arm record set: the payload arena plan with lazy
// symbol IDs attached. The serializer protocol type gains this field when the
// streaming work (T107) reopens the protocol contract; until then the view
// payload stays structurally assignable to ProtocolViewPayload.
// An arm-scoped @if/@switch record nested under its boundary (D1 tier 3 in
// arms). Flip-capable sites carry a lazy flip symbol plus an anchor pair in
// the arm's OWN arm-branch comment census (the page census never counts
// these). Escalated sites (content needs component execution) omit them: the
// runtime routes their test reads through the boundary's arm re-render.
export type ProtocolViewArmBranchRecord = {
	readonly id: string;
	readonly testReads: ReadonlyArray<{
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly symbolId?: string;
	readonly armTests?: ReadonlyArray<unknown>;
	readonly contentReads?: NonNullable<
		NonNullable<ProtocolViewPayload['branches']>[number]['contentReads']
	>;
	readonly declaredEmptyArms?: ReadonlyArray<number>;
	readonly armComponents?: ReadonlyArray<ReadonlyArray<string>>;
	readonly startAnchor?: { readonly strategy: 'arm-branch-comment'; readonly index: number };
	readonly endAnchor?: { readonly strategy: 'arm-branch-comment'; readonly index: number };
	readonly armRecords?: NonNullable<ProtocolViewPayload['branches']>[number]['armRecords'];
};

export type ProtocolViewArmRecordSet = {
	readonly locators: PayloadArmRecordSet['locators'];
	readonly events: ProtocolViewPayload['events'];
	readonly behaviors: ProtocolViewPayload['behaviors'];
	readonly elementHandles: ProtocolViewPayload['elementHandles'];
	readonly branches?: ReadonlyArray<ProtocolViewArmBranchRecord>;
};

export type ProtocolViewPayloadWithArmRecords = Omit<ProtocolViewPayload, 'asyncBoundaries'> & {
	readonly asyncBoundaries: ReadonlyArray<
		ProtocolViewPayload['asyncBoundaries'][number] & {
			readonly armRecords?: ReadonlyArray<ProtocolViewArmRecordSet>;
		}
	>;
};

export type PayloadScriptsInput = {
	readonly protocolState: ProtocolStatePayload;
	readonly protocolView: ProtocolViewPayload;
};

export type PayloadScriptsArtifact = {
	readonly payloadScripts: RenderedPayloadScripts;
};

export type PublicRenderPlanInput = {
	readonly source: SemanticGraphInput;
	readonly semanticGraph: SemanticGraphArtifact;
	readonly payloadArena: PayloadArenaArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly protocolView?: ProtocolViewPayload;
};

export type PublicRenderPlanTextWrite = {
	readonly source: string;
	readonly itemPath: ReadonlyArray<string>;
	readonly nodePath: ReadonlyArray<number>;
};

export type PublicRenderPlanStaticTextWrite = {
	readonly source: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	readonly nodePath: ReadonlyArray<number>;
	readonly prefix?: string;
	readonly suffix?: string;
};

export type PublicRenderPlanStaticEventControl = {
	readonly eventName: string;
	readonly hostNodeId: string;
	readonly hostPath: ReadonlyArray<number>;
	readonly symbolIds: ReadonlyArray<string>;
};

export type PublicRenderPlanStaticHostLocator = {
	readonly hostNodeId: string;
	readonly tagName: string;
	readonly hostPath: ReadonlyArray<number>;
};

export type PublicRenderPlanClassWrite = {
	readonly source: string;
	readonly hostPath: ReadonlyArray<number>;
	readonly stateGraphNodeId: string;
	readonly statePath: ReadonlyArray<string>;
	readonly itemPath: ReadonlyArray<string>;
	readonly trueClass: string;
	readonly falseClass: string;
};

export type PublicRenderPlanKeyedItemContext = {
	readonly kind: 'keyed-repeat-item';
	readonly repeatId: string;
	readonly itemName: string;
	readonly keyPath: ReadonlyArray<string>;
};

export type PublicRenderPlanEventControl = {
	readonly eventName: string;
	readonly hostPath: ReadonlyArray<number>;
	readonly handlerSource: string;
	readonly symbolId: string;
	readonly itemContext: PublicRenderPlanKeyedItemContext;
};

export type PublicRenderPlanUnsupportedReason =
	| 'single-row-root-required'
	| 'repeat-parent-must-contain-only-repeat'
	| 'nested-repeat-unsupported'
	| 'unsupported-row-binding'
	| 'row-component-content-unsupported'
	| 'repeat-parent-locator-missing';

export type PublicRenderPlanRepeatGate =
	| {
			readonly repeatId: string;
			readonly supported: true;
			// Rows read the @for index clause: SSR emission renders them, but the
			// direct-DOM runtime stays off because it cannot rewrite index text on
			// reorder yet.
			readonly ssrOnly?: true;
			// The repeat renders inside an async boundary arm: SSR/CSR map it in
			// scope, so no top-level planned record exists (or is needed).
			readonly armScoped?: true;
			// Rows invoke components (markup-only, item-scope props): the SSR/CSR
			// row mappers execute the component per row; the direct-DOM row
			// template path stays off (a static template cannot hold child output).
			readonly componentRows?: true;
	  }
	| {
			readonly repeatId: string;
			readonly supported: false;
			readonly reason: PublicRenderPlanUnsupportedReason;
	  };

export type PublicRenderPlanKeyedRepeat = {
	readonly repeatId: string;
	readonly parentHostNodeId: string;
	readonly rowElementCount?: number;
	readonly parentLocator: PayloadArenaArtifact['view']['locators'][number];
	readonly parentPath: ReadonlyArray<number>;
	readonly rowHostNodeId?: string;
	readonly itemName: string;
	readonly collectionGraphNodeId: string;
	readonly collectionPath: ReadonlyArray<string>;
	readonly keyPath: ReadonlyArray<string>;
	readonly rowTemplateHtml: string;
	// Rendered when the collection is empty; null when no supported @empty block.
	readonly emptyTemplateHtml: string | null;
	readonly textWrites: ReadonlyArray<PublicRenderPlanTextWrite>;
	readonly classWrites: ReadonlyArray<PublicRenderPlanClassWrite>;
	readonly eventControls: ReadonlyArray<PublicRenderPlanEventControl>;
	readonly rowElementHandles?: ReadonlyArray<{
		readonly hostPath: ReadonlyArray<number>;
		readonly handleId: string;
		readonly name: string;
		readonly plural?: boolean;
	}>;
	readonly rowBehaviors?: ReadonlyArray<{
		readonly hostPath: ReadonlyArray<number>;
		readonly symbolId: string;
		readonly inputPaths: ReadonlyArray<ReadonlyArray<string> | null>;
		readonly inputValues?: ReadonlyArray<unknown>;
		readonly inputGraphReads?: PayloadBehavior['inputGraphReads'];
	}>;
};

/** What an arm's option compares to know whether it is the chosen one. */
export type SelectedOptionPart =
	| { readonly literal: string }
	| { readonly itemPath: ReadonlyArray<string> }
	| { readonly read: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> } };

export type PublicRenderPlanBranchArmPart =
	| { readonly text: string }
	| { readonly selected: ReadonlyArray<SelectedOptionPart> }
	| {
			readonly read: {
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			};
			// `{children}`: where the instance's own props cell holds it. A value equal to
			// that served markup is written as HTML; anything else, such as text routed
			// from the caller, stays escaped.
			readonly raw?: ReadonlyArray<string>;
	  }
	// A keyed @for inside an arm-scoped branch arm: rows rebuild from a live
	// graph read of the collection at flip time (no keyed diffing — the flip
	// replaces the whole branch range anyway).
	| {
			readonly repeat: {
				readonly read: {
					readonly graphNodeId: string;
					readonly path: ReadonlyArray<string>;
				};
				readonly rowParts: ReadonlyArray<
					| { readonly text: string }
					| {
							readonly read: {
								readonly graphNodeId: string;
								readonly path: ReadonlyArray<string>;
							};
					  }
					| { readonly itemPath: ReadonlyArray<string> }
					| { readonly selected: ReadonlyArray<SelectedOptionPart> }
					| {
							readonly attribute: {
								readonly name: string;
								readonly itemPath?: ReadonlyArray<string>;
								readonly read?: {
									readonly graphNodeId: string;
									readonly path: ReadonlyArray<string>;
								};
								readonly alwaysPresent?: true;
							};
					  }
				>;
				// The `@empty` block's markup, shown when the collection is empty.
				readonly empty?: string;
			};
	  }
	// An attribute whose value reads the graph at flip time; `alwaysPresent`
	// means the name and quotes are already in the neighbouring text parts.
	| {
			readonly attribute: {
				readonly name: string;
				readonly read: {
					readonly graphNodeId: string;
					readonly path: ReadonlyArray<string>;
				};
				readonly alwaysPresent?: true;
			};
	  };

export type PublicRenderPlanBranchArms = {
	readonly branchSiteId: string;
	readonly testRead: {
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	} | null;
	readonly arms: ReadonlyArray<ReadonlyArray<PublicRenderPlanBranchArmPart>>;
	// Switch sites: literal case-test values per arm, null for @default.
	// Absent for if-sites (truthiness selects arm 0/1).
	readonly armTests?: ReadonlyArray<unknown>;
	readonly declaredEmptyArms?: ReadonlyArray<number>;
	// Per arm: hosts addressed by arm-relative raw childNodes paths, so the
	// runtime can rewire their records after a flip.
	readonly armHosts?: ReadonlyArray<
		ReadonlyArray<{
			readonly hostPath: ReadonlyArray<number>;
			readonly hostNodeId: string;
		}>
	>;
	// Arm-scoped sites only (D1 tier 3 inside arms): the owning boundary, the
	// boundary arm the site renders in, and the site's pair rank in that arm's
	// own arm-branch comment census (page census never sees these anchors).
	readonly asyncBoundaryId?: string;
	readonly asyncBoundaryArm?: number;
	readonly armAnchorRank?: number;
	// Every host inside the flip range (including repeat rows armHosts cannot
	// claim): the boundary's own record sets must not register any of them.
	readonly ownedHostIds?: ReadonlyArray<string>;
};

export type PublicRenderPlanAsyncBoundaryArms = {
	readonly boundaryId: string;
	// arms[0] = fulfilled (@try), arms[1] = rejected (@catch).
	readonly arms: ReadonlyArray<ReadonlyArray<PublicRenderPlanBranchArmPart>>;
};

export type PublicRenderPlanBranchGate =
	| {
			readonly branchSiteId: string;
			readonly supported: true;
			// In an async arm: renders as a re-evaluated ternary on arm settle;
			// no flip wiring or anchors (need 8).
			readonly armScoped?: true;
			// Arm-scoped site with a real flip plan (D1 tier 3 inside arms):
			// html wraps it in arm-branch anchors and a flip module rebuilds
			// only the branch's own range.
			readonly armFlip?: true;
	  }
	| {
			readonly branchSiteId: string;
			readonly supported: false;
			readonly reason:
				| 'nested-branch-unsupported'
				| 'conditional-branch-unsupported'
				| 'arm-content-unsupported';
	  };

export type PublicRenderPlanAsyncBoundaryGate =
	| {
			readonly boundaryId: string;
			readonly supported: true;
	  }
	| {
			readonly boundaryId: string;
			readonly supported: false;
			readonly reason:
				| 'nested-boundary-unsupported'
				| 'conditional-boundary-unsupported'
				| 'pending-branch-unsupported';
	  };

export type PublicRenderPlanArtifact = {
	readonly passId: 'public-render-plan';
	readonly styleScopes: ReadonlyArray<{ readonly scopeId: string; readonly cssText: string }>;
	/** Stylesheets the module imports for their effect (`import './site.css'`), in source order. */
	readonly stylesheetImports: ReadonlyArray<string>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

export type PublicRenderModuleInput = {
	readonly source: SemanticGraphInput;
	readonly semanticGraph: SemanticGraphArtifact;
	readonly renderData: RenderDataArtifact;
	readonly publicRenderPlan: PublicRenderPlanArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly captureAnalysis: CaptureAnalysisArtifact;
	readonly protocolState: ProtocolStatePayload;
	readonly protocolView: ProtocolViewPayload;
};

/** Code of the module reads the component as a value under this name: one it exports, or one it keeps to itself. */
export type SsrComponentValue = 'exported' | 'private';

export type PublicRenderModuleArtifact = {
	readonly passId: 'public-render-module';
	readonly renderDataModuleSource: string;
	/** The browser's copy, present only where a `<noscript>` must reach the browser as text. */
	readonly browserRenderDataModuleSource?: string;
	readonly moduleSource: string;
	readonly rootExportName: string | null;
	readonly ssrModuleSource: string;
	readonly ssrExportName: string | null;
	/** SSR entry per exported component, for a module that serves more than one. */
	readonly ssrComponentExports?: ReadonlyArray<{
		readonly exportName: string;
		readonly ssrFunctionName: string;
		readonly asValue?: SsrComponentValue;
	}>;
	readonly componentDefinitions: ReadonlyArray<Readonly<Record<string, unknown>>>;
	/** The render data a server-rendered page's browser loads; absent where there is no client render data. */
	readonly servedRenderData?: ServedRenderDataArtifact;
	/** The file's exported functions, constants and classes; absent when it exports none. */
	readonly plainExports?: PlainExportsArtifact;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

/** A `.tsui` file's plain exports: what other code imports from it besides its components. */
export type PlainExportsArtifact = {
	readonly names: ReadonlyArray<{ readonly exportName: string; readonly localName: string }>;
	/** Value imports the exported declarations reach, for a module that does not carry the SSR body. */
	readonly imports: ReadonlyArray<string>;
	/** Each imported module specifier the exports reach, with the exports that reach it. */
	readonly importSources: ReadonlyArray<{
		readonly source: string;
		readonly exportNames: ReadonlyArray<string>;
	}>;
	/** The module-scope declarations they reach, types stripped, in source order. */
	readonly declarations: ReadonlyArray<string>;
};

/**
 * What a server-rendered page's browser needs of this module's render data. It
 * renders markup only where the graph can change it (`browser-rendered.ts`), so
 * the readers keep only the expressions written there, and every other chunk
 * keeps its slots but not its markup.
 */
export type ServedRenderDataArtifact = {
	readonly renderDataModuleSource: string;
	/** Residue reader source per component; a component with nothing to read has none. */
	readonly readers: Readonly<Record<string, string>>;
	readonly imports: ReadonlyArray<{ readonly source: string; readonly line: string }>;
	readonly declarations: ReadonlyArray<string>;
	/** Components the browser may render whole, so their initial values ship. */
	readonly browserRenderedComponents: ReadonlyArray<string>;
	/** Component edges inside browser-rendered chunks: their children ship their full render data. */
	readonly browserRenderedEdgeIds: ReadonlyArray<string>;
	/** Components with any part the browser renders; the others are only walked through, never evaluated. */
	readonly evaluatedComponents: ReadonlyArray<string>;
};

export type CompileTsrxModuleInput = SemanticGraphInput &
	SymbolResolverModuleInput & {
		readonly omitAuthoredSource?: boolean;
	};

export type CompilerPassDefinition = {
	readonly passId: string;
	readonly description: string;
	readonly consumes: ReadonlyArray<string>;
	readonly produces: ReadonlyArray<string>;
};

export type CompilerArtifactMap = Readonly<Record<string, unknown>>;

export type CompilerPassRunContext = {
	readonly passId: string;
	readonly inputs: CompilerArtifactMap;
};

export type RunnableCompilerPassDefinition = CompilerPassDefinition & {
	readonly run: (
		context: CompilerPassRunContext,
	) => CompilerArtifactMap | Promise<CompilerArtifactMap>;
};

export type CompilerArtifactDump = {
	readonly passId: string;
	readonly artifactKey: string;
	readonly dump: string;
};

export type CompilerArtifactDumper = (input: {
	readonly passId: string;
	readonly artifactKey: string;
	readonly value: unknown;
}) => string;

export type RunCompilerPassPipelineInput = {
	readonly passes: ReadonlyArray<RunnableCompilerPassDefinition>;
	readonly initialArtifacts: CompilerArtifactMap;
	readonly dumpArtifact?: CompilerArtifactDumper;
};

export type RunCompilerPassPipelineResult = {
	readonly passGraph: CompilerPassGraph;
	readonly artifacts: CompilerArtifactMap;
	readonly artifactDumps: ReadonlyArray<CompilerArtifactDump>;
};

export type CompilerPassGraph = {
	readonly orderedPassIds: ReadonlyArray<string>;
	readonly artifacts: ReadonlyArray<string>;
};

export type CompileTsrxModuleResult = {
	readonly passGraph: CompilerPassGraph;
	/** The authored source, read once more for `markless-allow` comments that name any pass's warning. */
	readonly allowScan?: { readonly filename: string; readonly source: string };
	readonly semanticGraph: SemanticGraphArtifact;
	readonly moduleGraphInterface: ModuleGraphInterfaceArtifact;
	readonly stateLowering: StateLoweringArtifact;
	readonly payloadArena: PayloadArenaArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly renderData: RenderDataArtifact;
	readonly boundSymbolResolver: BoundSymbolResolverArtifact;
	readonly captureAnalysis: CaptureAnalysisArtifact;
	readonly protocolState: ProtocolStatePayload;
	readonly protocolView: ProtocolViewPayload;
	readonly payloadScripts: RenderedPayloadScripts;
	readonly publicRenderPlan: PublicRenderPlanArtifact;
	readonly publicRenderModule: PublicRenderModuleArtifact;
	readonly serverOnlyProps: ServerOnlyPropsArtifact;
	readonly serverModuleReach: ServerModuleReachArtifact;
	readonly projectionArms?: ProjectionArmsArtifact;
	readonly symbolModules: SymbolModulesArtifact;
	readonly runtimeDemandMap: RuntimeDemandMapArtifact;
	readonly runtimeDemandMaps: RuntimeDemandMapsArtifact;
	readonly triggerGroups: TriggerGroupArtifact;
	readonly symbolResolverModule: string;
	readonly symbolResolverModuleManifest: SymbolResolverModuleManifest;
};

// Execution attribution (`execution-attribution` link pass): route key -> scope
// prefix -> encoded module source. Build output, never serialized into a
// published package.
export type ExecutionAttributionTables = Readonly<Record<string, Readonly<Record<string, string>>>>;

export type ExecutionAttributionModuleManifest = {
	readonly source: string;
	readonly symbolRoutes?: ReadonlyArray<{
		readonly prefix: string;
		readonly importSource: string;
	}>;
};

export type ExecutionAttributionChild = {
	readonly parent: string;
	readonly specifier: string;
	readonly source: string;
};

export type ExecutionAttributionInput = {
	readonly moduleManifests: Iterable<ExecutionAttributionModuleManifest>;
	readonly childTable: Iterable<ExecutionAttributionChild>;
	readonly root?: string;
	// The linker owns specifier resolution and source encoding; the pass reads
	// them as inputs so it never needs a bundler resolve/load context.
	readonly resolveSpecifier: (parent: string, specifier: string) => string;
	readonly encodeSource: (source: string) => string;
};

export type ExecutionAttributionArtifact = {
	readonly passId: 'execution-attribution';
	readonly tables: ExecutionAttributionTables;
	readonly roots: ReadonlyArray<string>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

// Linked interfaces (`interface-link` link pass). Serializable: the signature
// is the invalidation key a published package carries so a consumer can tell a
// stale dependency artifact from a current one.
export type ModuleLinkArtifact = {
	readonly moduleGraphInterface: ModuleGraphInterfaceArtifact;
	readonly interfaceHash: string;
	readonly moduleImports: SemanticGraphArtifact['moduleImports'];
};

export type LinkedInterfaceImport = {
	readonly specifier: string;
	readonly source: string;
	readonly interfaceHash?: string;
	readonly moduleInterface?: ModuleGraphInterfaceArtifact;
};

export type LinkedInterfaceClaim = {
	readonly source: string;
	readonly symbols: ReadonlyArray<unknown>;
};

export type LinkedInterfacesInput = {
	readonly imports: ReadonlyArray<LinkedInterfaceImport>;
	readonly claims: ReadonlyArray<LinkedInterfaceClaim>;
};

export type LinkedInterfacesArtifact = {
	readonly passId: 'interface-link';
	readonly interfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly signature: string;
	readonly claimSignature: string;
};

export type LinkedInterfaceCompleteness = Pick<
	SemanticGraphInput,
	'artifactChildMaterializations' | 'importedModuleInterfaces'
>;

export type LinkedBoundarySymbolsInput = {
	readonly compiled: Pick<
		CompileTsrxModuleResult,
		| 'boundSymbolResolver'
		| 'moduleGraphInterface'
		| 'protocolView'
		| 'publicRenderModule'
		| 'renderData'
		| 'semanticGraph'
		| 'symbolModules'
		| 'symbolResolver'
	>;
	readonly link: LinkedInterfaceCompleteness;
	// The linker owns the client-environment gate and virtual module naming, so
	// both arrive as inputs rather than being derived here.
	readonly clientLink: boolean;
	readonly renderDataId: string;
	/** The served render data a component-row build already evaluates; a boundary update reads it first. */
	readonly servedRenderDataId?: string;
	readonly resolverId: string;
	readonly symbolModuleId: (symbolId: string) => string;
	readonly boundaryExportName: (index: number) => string;
	/**
	 * Names the export for a branch whose arms hold a component that has to run.
	 * A linker that supplies no name fulfills no escalation candidate, so the
	 * refusal the symbol-modules pass recorded beside it stands.
	 */
	readonly branchExportName?: (index: number) => string;
};

export type LinkedBoundarySymbol = {
	readonly row: { readonly id: string; readonly chunk: string; readonly exportName: string };
	// The branch site this symbol fulfilled, for the linker's candidate gate.
	readonly branchSiteId?: string;
	/** The page path alone cannot place the symbol's component in its file, so the file's loader tells the symbol where it stands there. */
	readonly takesOwnerFilePath?: true;
	readonly manifest: {
		readonly symbolId: string;
		readonly kind: 'async-boundary-update' | 'branch-update';
		readonly exportName: string;
		readonly virtualModuleId: string;
	};
	readonly module: {
		readonly id: string;
		readonly type: 'symbol';
		readonly symbolId: string;
		readonly exportName: string;
		readonly source: string;
	};
};

export type LinkedArtifactChild = {
	readonly edgeId: string;
	readonly componentName: string;
	readonly importSource: string;
	readonly importKind: NonNullable<SemanticComponentEdge['importKind']>;
	readonly importedName?: string;
	readonly hasChildren: boolean;
	readonly props: ReadonlyArray<{
		readonly name: string;
		readonly kind: string;
		readonly value?: unknown;
		readonly source?: string;
	}>;
	readonly projection?: {
		readonly kind: 'static-markup';
		readonly markup: string;
		readonly elementCount: number;
	};
};

// Linked module graph (`module-link` link pass): the imported-child table a
// linker holds once every specifier has been resolved. A child's kind is a
// typed field decided from its resolution and its compiled artifact, so a
// filename can never stand in for a fact about a module, and an externalized
// dependency can never be mistaken for something the linker may load.
// `children`/`diagnostics` are per-build; `interfaces` is serializable.
export type LinkedModuleChildKind =
	| 'compiled-tsrx'
	| 'external-delegate'
	| 'plain-ts'
	| 'unresolved';

// Filled by the caller that owns `resolve`: `id` is the resolved module id with
// its query stripped, `external` is the resolver's own verdict, and `kind`
// records whether the id came from the resolver or from the caller's fallback.
export type ModuleLinkResolution = {
	readonly id: string;
	readonly external: boolean;
	readonly kind: 'resolved' | 'fallback';
};

export type ModuleLinkResolutionTable = Readonly<Record<string, ModuleLinkResolution>>;

export type ModuleLinkRequest = {
	readonly parent: string;
	readonly specifier: string;
	readonly componentEdgeId?: string;
};

export type LinkedModuleChildResolution = {
	readonly parent: string;
	readonly specifier: string;
	readonly source: string;
	readonly componentEdgeId?: string;
	readonly externalized: boolean;
};

export type LinkedModuleChild = LinkedModuleChildResolution & {
	readonly kind: LinkedModuleChildKind;
};

// The claim manifest half the linker publishes per source. Only the symbol rows
// matter here; naming the virtual module they live in stays with the caller.
export type LinkedSymbolClaimManifest = {
	readonly symbols: ReadonlyArray<{
		readonly symbolId: string;
		readonly exportName: string;
		readonly kind: string;
		readonly virtualModuleId: string;
	}>;
};

export type LinkedModuleGraphInput = {
	readonly children: ReadonlyArray<LinkedModuleChildResolution>;
	readonly moduleArtifacts: ReadonlyMap<string, ModuleLinkArtifact>;
	readonly captureMetadataForSource: (source: string) => CaptureAnalysisArtifact | undefined;
	// A parent mid-transform is not in the registry yet, so the caller decides
	// which capture metadata answers for it.
	readonly parentCaptureMetadataForSource: (
		parent: string,
	) => CaptureAnalysisArtifact | undefined;
	// Virtual module naming is the caller's: the pass asks for the symbol-route
	// module of a source rather than spelling the query itself.
	readonly symbolRouteSource: (source: string) => string;
	// Set only while linking render data that a materialized route root reached:
	// the root every child's render data below is reached from. Absent means the
	// question was never asked, and the pass records no reach at all.
	readonly renderDataReachRoot?: string;
	// Naming stays the caller's here too: the pass asks for the module source a
	// parent imports to reach a child's render data from one route root, and the
	// `?markless-render-data` / `markless-reached-from` id that carries it across
	// the bundler boundary is the caller's transport.
	readonly reachedRenderDataSource?: (source: string, root: string) => string;
};

// One `(root, source)` reach: a child's render data qualified by the route root
// it was reached from, plus the module source a parent imports for it. The pair
// is the linked fact; the id string that transports it is not.
export type RenderDataReachRecord = {
	readonly root: string;
	readonly source: string;
	readonly specifiers: ReadonlyArray<string>;
	readonly moduleSource: string;
};

export type LinkedModuleGraphArtifact = {
	readonly passId: 'module-link';
	readonly children: ReadonlyArray<LinkedModuleChild>;
	readonly interfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly routeArtifacts: Readonly<Record<string, string>>;
	// Keyed by `(root, source)`; empty unless the caller asked for a reach root.
	readonly reachedRenderData: Readonly<Record<string, RenderDataReachRecord>>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

// Delegate children (`delegate-children` link pass): the artifact-child edges a
// module composes, each one classified by what the linker resolved it to rather
// than by where the file sits on disk. `external-delegate` is the only kind a
// linker may load and render at build time; `compiled-tsrx` is this build's own
// work and is never a delegate. The rendering itself is an input, because a
// compiler pass never imports user code.
export type LinkedDelegateChild = {
	readonly componentTarget?: ModuleGraphInterfaceLinkedComponent;
	readonly edgeId: string;
	readonly componentName: string;
	readonly specifier: string;
	readonly source?: string;
	readonly kind: LinkedModuleChildKind;
	// Whether the linker should load this source and ask it to render.
	readonly loadable: boolean;
};

// One delegate's build-time rendering, keyed by edge id. Produced by the caller
// that owns `import()`; the pass only ever reads it.
export type DelegateRenderings = Readonly<Record<string, ArtifactChildMaterialization>>;

// A delegate whose compiled JavaScript the linker could not import, named by
// the edges it left unrendered so the pass can report the real cause.
export type DelegateImportFailure = {
	readonly source: string;
	readonly edgeIds: ReadonlyArray<string>;
	readonly message: string;
};

export type DelegateChildrenInput = {
	readonly children: ReadonlyArray<LinkedDelegateChild>;
	readonly renderings: DelegateRenderings;
	readonly importFailures?: ReadonlyArray<DelegateImportFailure>;
};

export type LinkedDelegateChildrenArtifact = {
	readonly passId: 'delegate-children';
	readonly children: ReadonlyArray<LinkedDelegateChild>;
	readonly materializations: Readonly<Record<string, ArtifactChildMaterialization>>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

// Either the build-known props a delegate may be rendered with, or the
// diagnostic that says why it may not be. The caller decides whether a
// diagnostic is fatal; the pass never throws.
export type DelegateChildRenderPlan =
	| { readonly ok: true; readonly props: Readonly<Record<string, unknown>> }
	| { readonly ok: false; readonly diagnostic: CompilerDiagnostic };

export type DelegateChildRenderingResult =
	| { readonly ok: true; readonly rendering: ArtifactChildMaterialization }
	| { readonly ok: false; readonly diagnostic: CompilerDiagnostic };

// The compiled outputs a link-stage cache key compares. Structural on purpose:
// the caller's richer transform result flows through unchanged, and the pass
// only ever reads these fields.
export type LinkedCompiledOutputs = {
	readonly interfaceHash: string;
	readonly code: string;
	readonly moduleImports: unknown;
	readonly manifest: unknown;
	readonly virtualModules: ReadonlyArray<{ readonly type: string }>;
};

// The `renderDataModule` artifact (`render-data-module` pass): what one emitted
// render-data module carries as a linkable unit. `contentHash` and
// `styleModules` are serializable on purpose — they are what a published
// component must ship so a consuming app can link its CSS and tell a stale
// render-data module from a fresh one. `claimManifest` always carries an empty
// `symbols`: a data-only facade owns no symbol claims.
export type RenderDataModuleArtifact<Manifest extends LinkedClaimManifest = LinkedClaimManifest> = {
	readonly passId: 'render-data-module';
	readonly source: string;
	readonly emittedModule: string;
	readonly contentHash: string;
	readonly styleModules: ReadonlyArray<string>;
	readonly claimManifest: Manifest;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

// What a linker must publish and wait for before a child's claims can be read.
// The pass decides the plan; performing it is the caller's I/O. The load source
// is decided separately because the caller must load the child before its
// capture metadata exists to plan against.
export type LinkedModuleClaimPlan = {
	readonly claimSources: ReadonlyArray<string>;
	readonly expectClaims: boolean;
	readonly seal: boolean;
};

// Linked claims (`claim-manifest` link pass): who owns a source's emitted
// symbol claims, and the merged manifest a consumer of that source reads. The
// manifest shape is structural on purpose — the caller's richer transform
// manifest flows through unchanged, and the pass only ever rewrites `source`,
// `symbols` and `resolver`.
export type LinkedClaimManifest = LinkedSymbolClaimManifest & {
	readonly source: string;
	readonly resolver: { readonly virtualModuleId: string };
};

// Per-build, never serialized: `bySource` is the merged manifest each source
// answers with, `byEmittedModule` the exact owners it was merged from.
export type LinkedClaimsArtifact<Manifest extends LinkedClaimManifest = LinkedClaimManifest> = {
	readonly passId: 'claim-manifest';
	readonly bySource: Readonly<Record<string, Manifest>>;
	readonly byEmittedModule: Readonly<Record<string, Manifest>>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

export type LinkedClaimsInput<Manifest extends LinkedClaimManifest = LinkedClaimManifest> = {
	readonly source: string;
	// Virtual module naming is the caller's, so the resolver a source's siblings
	// must share arrives as an id rather than being spelled here.
	readonly resolverId: string;
	readonly claims: ReadonlyArray<Manifest>;
};

export type LinkedSourceClaimMerge<Manifest extends LinkedClaimManifest = LinkedClaimManifest> = {
	readonly manifest: Manifest | undefined;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

// Emitted-id vocabulary the claim rules need. The pass asks these questions
// rather than parsing ids, because how a variant is spelled is the bundler's.
export type LinkedClaimIdNaming = {
	readonly sourcePathOf: (id: string) => string;
	readonly isResumeRequest: (id: string) => boolean;
	readonly isWakeRequest: (id: string) => boolean;
};

export type EmittedClaimOwnershipInput<Manifest extends LinkedClaimManifest = LinkedClaimManifest> =
	{
		readonly source: string;
		readonly emittedModule: string;
		readonly manifest: Manifest;
		// The generated resolver among the modules this transform emitted, when it
		// emitted one.
		readonly resolverModuleId: string | undefined;
		// Whether the resolver this manifest names already holds claims, which is how
		// an ordinary sibling knows a wake variant took its routes.
		readonly wakeOwnsRoutes: boolean;
		// Every emitted module currently holding claims, for displacement.
		readonly claimOwners: ReadonlyArray<string>;
		readonly naming: LinkedClaimIdNaming;
	};

export type EmittedClaimOwnership<Manifest extends LinkedClaimManifest = LinkedClaimManifest> = {
	readonly owner: string;
	readonly manifest: Manifest;
	readonly displacedOwners: ReadonlyArray<string>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

export type LinkedResolverClaimVerdict =
	| { readonly action: 'keep-current' | 'replace' }
	| { readonly action: 'diverged'; readonly diagnostic: CompilerDiagnostic };

export type LinkedRouteArtifactRegistration = {
	readonly action: 'already-registered' | 'register' | 'reinvalidate' | 'late';
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
};

// What one transform request is asking the compiler for. `route-artifact` is a
// client request for the build-time rendering of a route rather than for a
// module a browser loads, which is why it is a kind of its own.
export type TransformRequestKind =
	| 'source'
	| 'resume'
	| 'prerender-wake'
	| 'render-data'
	| 'route-artifact';

// Every field is a plain value the caller already holds. Ids are parsed by the
// caller and arrive here as answered questions, because how a variant is
// spelled in a module id is the bundler's vocabulary, not the compiler's.
export type TransformPlanInput = {
	// Undefined where the host has not resolved an environment for this request;
	// it is neither client nor server, and every client-only decision is off.
	readonly environment: string | undefined;
	// The file this request is about, and the exact id it was requested as.
	readonly source: string;
	readonly requestId: string;
	readonly request: {
		readonly resume: boolean;
		readonly prerenderWake: boolean;
		readonly renderData: boolean;
		readonly routeArtifact: boolean;
		// Whether this id is the source's own primary request rather than one of
		// its query-addressed siblings.
		readonly clientPrimary: boolean;
	};
	readonly options: {
		readonly dev: boolean;
		readonly prerender: boolean;
		readonly prerenderWakeChannel: boolean;
	};
	// Whether this build has already seen a wake-variant entry request.
	readonly hasWakeSources: boolean;
	// Whether a materialized route root reaches this request's render data.
	readonly renderDataReached: boolean;
	// Whether this source is itself a registered client route artifact.
	readonly routeArtifactSource: boolean;
	readonly clientOutput: 'symbols-only' | undefined;
	// Whether the caller can read module-graph facts at all; without them the
	// wake aggregate cannot know which sibling modules exist.
	readonly getModuleInfoAvailable: boolean;
};

export type TransformPlanArtifact = {
	readonly passId: 'transform-plan';
	readonly requestKind: TransformRequestKind;
	// The module identity the claims and artifacts of this request are filed
	// under: a query facade speaks for itself, a primary request for its file.
	readonly manifestSource: string;
	readonly publishesClientClaims: boolean;
	readonly ssrPrerenderArtifacts: boolean;
	readonly prerenderRecords: boolean;
	readonly dev: boolean;
	readonly devResumeReexport: boolean;
	// Opaque: one source requested four different ways compiles four different
	// module shapes, so each shape caches under its own key.
	readonly cacheKey: string;
	// Whether this request must recompile an aggregate variant to own the wake
	// channel's symbol routes.
	readonly aggregateEligible: boolean;
	readonly wakeCapability: (
		manifestHasBrowserTriggers: boolean,
		childHasBrowserTriggers: boolean,
	) => boolean;
};
