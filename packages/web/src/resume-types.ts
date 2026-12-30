import type { ProtocolStatePayload, ProtocolViewPayload } from '@markless/serializer';
import type { DomJournalResult, RuntimeGraph, RuntimeGraphSharedPatch } from '@markless/runtime';

export type ResumeDomNode = ChildNode;
/** Content on the page whose records are still registering: `settled` answers whether they all did; `holds` says whether a node is that content. */
export type ResumeArmRegistration = {
	readonly settled: Promise<boolean>;
	readonly holds: (node: unknown) => boolean;
};
// Arms and rows whose content shows before their records do.
export type ArmRegisteringRoot = { readonly __marklessArmRegistering?: ReadonlySet<ResumeArmRegistration> };
// `element<T[]>()` answers every live element it is bound to, in document
// order; every other handle answers the one element or undefined.
export type ResumeElementHandleValue =
	| ResumeDomElement
	| ReadonlyArray<ResumeDomElement>
	| undefined;

type ResumeDomListener = (event: ResumeDomEvent) => void | Promise<void>;
export type ResumeDomElement = Element & {
	readonly nodeType: 1;
	readonly parentElement: ResumeDomElement | null;
	addEventListener(type: string, listener: ResumeDomListener, options?: AddEventListenerOptions): void;
	removeEventListener(type: string, listener: ResumeDomListener, options?: EventListenerOptions): void;
	// The build-complete bootstrap owns DOM capture for the container lifetime.
	// Full and staged runtimes register records only; they never add a second
	// listener authority while this marker is present. A string names the
	// deferred trigger (idle, visible) that is starting the container.
	__marklessDelegatedDispatch?: boolean | string;
	// Set by the startup script: adds its own capture listener for an event type first registered after serve.
	__marklessListen?: (eventType: string) => void;
	__marklessDispatch?: (input: {
		readonly root: ResumeDomElement;
		readonly event: ResumeDomEvent;
		readonly element?: ResumeDomElement | null;
		readonly eventRecord?: ResumeEventRecord | null;
		readonly syncPolicyAlreadyApplied?: boolean;
		readonly propagationStopped?: boolean;
	}) => Promise<void>;
	// Set by the dispatch queue for the dispatch it is running: lets the next one start once this one's handler is running.
	__marklessReleaseDispatch?: () => void;
	__marklessEventOnlyGraph?: Map<string, unknown>;
	// Container-scoped element census in DOM order, shared by every wake.
	__marklessCensus?: ResumeDomElement[];
	__marklessComments?: ResumeDomComment[];
	// The arm each flipping branch shows, for rows written straight into an arm.
	__marklessBranchArms?: Map<string, ResumeBranchArmEntry>;
	__marklessShownAsyncArm?: (boundaryId: string) => ShownAsyncArm | undefined;
	/** Set in debug builds: whether a @try has settled once. */
	__marklessDebugSettledContent?: (boundaryId: string) => boolean;
	// Set on a keyed row's root when its repeat wires the row: the items that row names, read at dispatch.
	__marklessRowLocals?: () => Record<string, unknown>;
	__marklessRepeatRows?: Map<string, () => ReadonlyArray<ResumeRowRoot>>;
};
export type ResumeDomComment = Comment & {
	readonly nodeType: 8;
	readonly parentElement: ResumeDomElement | null;
	// The start of the range after a boundary's kept content, on the boundary's end comment.
	__marklessAfter?: ResumeDomComment;
	__marklessRowLocals?: () => Record<string, unknown>;
};
export type ResumeBranchArmEntry = {
	arm?: number;
	start?: ResumeDomComment;
	end?: ResumeDomComment;
	readonly listeners: Set<() => void>;
	/** Keeps the items an arm being prepared was drawn from; the returned call hands them to the rows it is about to show. */
	hold?: (arm: number | undefined) => () => void;
};
// A browser event, or one the runtime makes itself, which has a type, a target and little else. Absent `bubbles` means bubbling.
export type ResumeDomEvent = Partial<
	Omit<Event, 'type' | 'target' | 'composedPath'> &
		Pick<KeyboardEvent, 'key'> &
		Pick<SubmitEvent, 'submitter'>
> & {
	readonly type: string;
	readonly target: ResumeDomElement | null;
	readonly composedPath?: () => ReadonlyArray<ResumeDomElement>;
	// The press-time path for a dispatch that runs after the browser's: the nearest host with a record, or the whole path when none was found.
	__marklessPressPath?: ReadonlyArray<ResumeDomElement>;
};
export type ResumeSharedPatchEvent = CustomEvent<RuntimeGraphSharedPatch> & {
	readonly type: 'async:shared-patch';
	readonly bubbles: true;
	readonly cancelable: false;
	readonly composed: true;
};
export type ResumeVisibilityEntry = {
	readonly target: ResumeDomElement;
	readonly isIntersecting?: boolean;
	readonly intersectionRatio?: number;
};
export type ResumeVisibilityObserver = {
	readonly observe: (element: ResumeDomElement) => void;
	readonly unobserve?: (element: ResumeDomElement) => void;
	readonly disconnect?: () => void;
};
export type ResumeVisibilityObserverFactory = (
	callback: (entries: ReadonlyArray<ResumeVisibilityEntry>) => void,
) => ResumeVisibilityObserver;
export type ResumeRemovalRecord = { readonly removedNodes: Iterable<ResumeDomNode> };
export type ResumeRemovalObserver = {
	readonly observe: (
		element: ResumeDomElement,
		options?: { readonly childList?: boolean; readonly subtree?: boolean },
	) => void;
	readonly disconnect?: () => void;
};
export type ResumeRemovalObserverFactory = (
	callback: (records: ReadonlyArray<ResumeRemovalRecord>) => void,
) => ResumeRemovalObserver;
export type ResumeEventRecord = ProtocolViewPayload['events'][number];
export type ResumeAsyncBoundaryRead =
	ProtocolViewPayload['asyncBoundaries'][number]['asyncReads'][number];
export type ResumeAsyncBoundaryRecord = {
	readonly id: string;
	readonly runnerGraphNodeId: ProtocolViewPayload['asyncBoundaries'][number]['runnerGraphNodeId'];
	readonly initiallyServedArm: ProtocolViewPayload['asyncBoundaries'][number]['initiallyServedArm'];
	readonly updateSymbolId?: string;
	readonly rerendersOnRefresh?: true;
	readonly rerenderReads?: ProtocolViewPayload['asyncBoundaries'][number]['rerenderReads'];
	readonly catchesHandlers?: true;
	readonly startAnchor: ResumeDomComment;
	readonly endAnchor: ResumeDomComment;
	readonly asyncReads: ProtocolViewPayload['asyncBoundaries'][number]['asyncReads'];
	readonly asyncSources?: ProtocolViewPayload['asyncBoundaries'][number]['asyncSources'];
	readonly showsChain?: true;
	readonly armRecords?: ResumeArmRecordSet | ReadonlyArray<unknown>;
	readonly composedInstancePath?: string;
	readonly composedGraphProps?: ProtocolViewPayload['asyncBoundaries'][number]['composedGraphProps'];
	// Set when the symbol prefix differs from the host prefix in the id.
	readonly composedSymbolPrefix?: string;
};
// The range an arm commit addresses: boundaries and escalating branches alike.
export type ResumeArmRange = Pick<ResumeAsyncBoundaryRecord, 'id' | 'startAnchor' | 'endAnchor'>;
// A keyed row: its one element, or the start comment of a row that renders between row comments.
export type ResumeRowRoot = ResumeDomElement | ResumeDomComment;
export type ResumeBehaviorRecord = ProtocolViewPayload['behaviors'][number];
export type ResumeKeyedRepeatRecord = NonNullable<ProtocolViewPayload['keyedRepeats']>[number] & {
	/** The state an arm's render drew this list and those in its rows from; answers once (fns/drawn-rows.ts). */
	readonly drawn?: (
		graph: Pick<RuntimeGraph, 'read'>,
		records: ReadonlyArray<ResumeKeyedRepeatRecord>,
	) => PaintSnapshot | undefined;
};
/** A row's element, or what a ranged row holds between its comments. */
export type ResumeRowContent = Pick<ResumeDomElement, 'nodeType'> & {
	readonly childNodes: ArrayLike<ResumeDomNode>;
};

/** Wires the nested repeats inside one row a keyed repeat registered. */
export type ResumeRepeatRowHook = (
	repeat: ResumeKeyedRepeatRecord,
	rowRoot: ResumeRowContent,
	rowKey: unknown,
	/** The element an arm-relative address names while the row shows that arm. */
	armHost?: (at: ResumeKeyedRepeatRecord['rowEvents'][number]) => ResumeDomElement | undefined,
	/** Only the row's arms changed: rewire what sits in them. */
	armsOnly?: true,
	/** This runtime just built the row: the lists in it have no rows on the page yet. */
	built?: true,
) => void;
/** The app's own module installs this only when a repeat nests inside another's rows. */
/** Installed by the app's own module only on a page whose analysis found attach in a `@for` row. */
export type RowBehaviorsLoader = {
	readonly __marklessRowBehaviors?: () => Promise<typeof import('./fns/row-behaviors.ts')>;
};

/** A state read of a row's slot. */
export type SlotRead = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> };
/** The state a list's rows were painted from. */
export type PaintSnapshot = {
	readonly moved: ((read: SlotRead) => boolean) & {
		/** What the values rows hand their components read, as the rows were painted. */
		values?: ReadonlyArray<readonly [SlotRead, unknown]>;
	};
	readonly collections?: Map<string, ReadonlyArray<unknown>>;
};
export type ResumeNestedRepeatsHost = {
	readonly __marklessNestedRepeats?: (
		...input: Parameters<typeof import('./fns/nested-repeats.ts').wireNestedRepeats>
	) => Promise<void>;
};
export type ResumeKeyedRepeatRowEvent = ResumeKeyedRepeatRecord['rowEvents'][number];
export type ResumeBranchArmRecordSet = NonNullable<
	NonNullable<ProtocolViewPayload['branches']>[number]['armRecords']
>[number];
export type ResumeBranchRecord = {
	readonly id: string;
	readonly sourceId?: string;
	// The arm the render PAINTED, when composition decided the branch outright.
	readonly takenArm?: number;
	readonly startAnchor: ResumeDomComment;
	readonly endAnchor: ResumeDomComment;
	readonly symbolId: string;
	readonly testReads: NonNullable<
		NonNullable<ProtocolViewPayload['branches']>[number]['testReads']
	>;
	// Reads the arm renders with no element of its own; they refresh its range.
	readonly contentReads?: ResumeBranchRecord['testReads'];
	readonly armTests?: ReadonlyArray<unknown>;
	// State cells an arm declares: written back to `value` each time that arm opens.
	readonly armSeeds?: ReadonlyArray<{
		readonly arm: number;
		readonly graphNodeId: string;
		readonly value: unknown;
	}>;
	readonly armComponents?: ReadonlyArray<ReadonlyArray<string>>;
	readonly declaredEmptyArms?: ReadonlyArray<number>;
	readonly armRecords?: ReadonlyArray<ResumeBranchArmRecordSet>;
	// A branch whose arm holds a component that has to run: flips commit a range.
	readonly escalates?: true;
	readonly servedArmRecords?: ResumeArmRecordSet;
	// Which instance this branch's update symbol runs as, and where the props it
	// reads now live. Present only on a branch that travelled through composition.
	readonly composedInstancePath?: string;
	readonly composedGraphProps?: NonNullable<
		NonNullable<ProtocolViewPayload['branches']>[number]['composedGraphProps']
	>;
	readonly elementHandleIds?: NonNullable<
		NonNullable<ProtocolViewPayload['branches']>[number]['elementHandleIds']
	>;
	readonly idrefSites?: NonNullable<
		NonNullable<ProtocolViewPayload['branches']>[number]['idrefSites']
	>;
};
export type ResumeBranchHtml = string | ReadonlyArray<string | { readonly text: string }>;
export type ResumeBranchUpdate = {
	readonly arm: number;
	readonly html: ResumeBranchHtml;
	readonly resolved?: boolean;
	// Present only from an escalation symbol: the re-rendered arm's own records.
	readonly armRecords?: ResumeArmRecordSet;
	readonly computed?: ProtocolStatePayload['computed'];
	// What makes a widget of those components follow the props that seeded it.
	readonly sharedSeeds?: ProtocolStatePayload['sharedSeeds'];
	// State cells of components the escalated render created.
	readonly cells?: ReadonlyArray<{ readonly graphNodeId: string; readonly value: unknown; readonly derived?: true }>;
	/** The items each list was drawn from, by its page id. */
	readonly drawn?: ReadonlyMap<string, ReadonlyArray<unknown>>;
};
// Async-arm records use indexes relative to the boundary's start anchor.
export type ResumeArmLocator = {
	readonly hostNodeId: string;
	readonly index: number;
	readonly tagName: string;
};
// An @if/@switch inside a boundary arm (D1 tier 3 in arms). Flip-capable
// records carry a flip symbol plus an anchor pair indexed in the boundary's
// OWN arm-branch comment census; escalated records (content needs component
// execution) omit them and route their test reads through the boundary's arm
// re-render. Materialization resolves the payload indexes to live comments.
export type ResumeArmBranchRecord = {
	readonly id: string;
	readonly sourceId?: string;
	readonly testReads: NonNullable<
		NonNullable<ProtocolViewPayload['branches']>[number]['testReads']
	>;
	readonly contentReads?: NonNullable<ProtocolViewPayload['branches']>[number]['contentReads'];
	// The arm the render PAINTED. A branch composition decided - a constant or an
	// absent prop for a test - has no flip to wire and nothing else names its arm.
	readonly takenArm?: number;
	readonly symbolId?: string;
	readonly armTests?: ReadonlyArray<unknown>;
	readonly armSeeds?: ResumeBranchRecord['armSeeds'];
	readonly armComponents?: ReadonlyArray<ReadonlyArray<string>>;
	readonly declaredEmptyArms?: ReadonlyArray<number>;
	readonly escalates?: ResumeBranchRecord['escalates'];
	// A composed child's branch keeps the `dom-order-comment` anchors its own
	// module counted; they resolve by anchor text inside the arm, not by index.
	readonly startAnchor?:
		| { readonly strategy: 'arm-branch-comment' | 'dom-order-comment'; readonly index: number }
		| ResumeDomComment;
	readonly endAnchor?:
		| { readonly strategy: 'arm-branch-comment' | 'dom-order-comment'; readonly index: number }
		| ResumeDomComment;
	readonly armRecords?: ReadonlyArray<ResumeBranchArmRecordSet>;
	// An escalated branch's painted arm, as a record set of its own.
	readonly servedArmRecords?: ResumeArmRecordSet;
	// Present once the record is bound to its live boundary at registration.
	readonly armBoundaryId?: string;
	readonly composedInstancePath?: ResumeBranchRecord['composedInstancePath'];
	readonly composedGraphProps?: ResumeBranchRecord['composedGraphProps'];
};
export type ElementHandleQualifier = (
	handleId: string,
	ownerRecordId: string,
	graph?: unknown,
) => string;

type ComposedBoundary = Pick<
	ResumeAsyncBoundaryRecord,
	'id' | 'composedInstancePath' | 'composedGraphProps' | 'composedSymbolPrefix' | 'updateSymbolId'
> &
	Partial<Pick<ResumeAsyncBoundaryRecord, 'startAnchor'>>;
export type ComposedArmRecordQualifier = ((
	boundary: ComposedBoundary,
	set: ResumeArmRecordSet,
	graph?: RuntimeGraph,
	symbolPrefix?: string,
	/** Set for a render rooted at its owner: bound ids stay spelled from the module root. */
	moduleRootPath?: string,
) => ResumeArmRecordSet) & {
	/** The graph a composed part's settle symbol reads, its routed props answered from the caller's nodes. */
	readonly graph?: (graph: RuntimeGraph, boundary: ComposedBoundary) => RuntimeGraph;
	/** An escalated @if render of a composed child, re-spelled in page space. */
	readonly branchUpdate?: <U extends { readonly armRecords: ResumeArmRecordSet }>(
		branch: ComposedBoundary & { readonly symbolId?: string },
		update: U,
		graph: RuntimeGraph | undefined,
	) => U;
	/** A composed part's settled arm, its records, cells and computeds re-spelled in page space. */
	readonly boundaryUpdate?: <U extends { readonly armRecords: ResumeArmRecordSet }>(
		boundary: ComposedBoundary,
		update: U,
		graph: RuntimeGraph | undefined,
	) => U;
};

export type ResumeArmRecordSet = {
	readonly lateSpreads?: ProtocolViewPayload['lateSpreads'];
	readonly locators: ReadonlyArray<ResumeArmLocator>;
	readonly events: ProtocolViewPayload['events'];
	readonly domUpdates?: ProtocolViewPayload['domUpdates'];
	readonly behaviors: ProtocolViewPayload['behaviors'];
	readonly elementHandles: ProtocolViewPayload['elementHandles'];
	readonly keyedRepeats?: NonNullable<ProtocolViewPayload['keyedRepeats']>;
	readonly branches?: ReadonlyArray<ResumeArmBranchRecord>;
	/** @try blocks the arm renders inside itself, anchor indexes counted from the arm start. */
	readonly asyncBoundaries?: ReadonlyArray<
		Omit<ResumeAsyncBoundaryPayload, 'armRecords'> & { readonly armRecords?: ResumeArmRecordSet }
	>;
};
export type ResumeAsyncBoundaryPayload = ProtocolViewPayload['asyncBoundaries'][number] & {
	// A single armized set (SSR and CSR compose both armize live arms); a
	// compile-time per-arm array is a stale payload and is never registrable.
	readonly armRecords?: ResumeArmRecordSet | ReadonlyArray<unknown>;
};
export type ResumeViewRecord = Pick<
	ProtocolViewPayload,
	| 'locators'
	| 'events'
	| 'domUpdates'
	| 'behaviors'
	| 'elementHandles'
	| 'branches'
	| 'keyedRepeats'
	| 'asyncRunners'
	| 'lateSpreads'
> & {
	readonly asyncBoundaries: ReadonlyArray<ResumeAsyncBoundaryPayload>;
};
export type ResumeSymbolContext = {
	// A CSR container activates authored behaviors BEFORE it demand-loads the
	// runtime graph, so an activation-seam context genuinely carries none.
	// Dispatch paths narrow this back to a required graph locally.
	readonly graph?: RuntimeGraph;
	readonly read?: RuntimeGraph['read'];
	readonly key?: unknown;
	readonly signal?: AbortSignal;
	readonly event?: ResumeDomEvent;
	readonly element: ResumeDomElement;
	readonly getElementHandle: (handleIdOrName: string, ownScope?: string) => ResumeElementHandleValue;
	/** Where the part this symbol derives for stands in its family's roster. */
	readonly rosterPosition?: (rosterGraphNodeId: string, handleGraphNodeId: string) => number;
	/** How many parts this symbol's family instance has in that roster. */
	readonly rosterCount?: (rosterGraphNodeId: string) => number;
	readonly locals?: Readonly<Record<string, unknown>>;
	readonly arm?: number;
	// Asks an async-boundary update symbol for its arms' records alone.
	readonly armRecordsOnly?: true;
	readonly branchId?: string;
	readonly composedBranchId?: string;
	/** Where the component whose @if or @try this symbol renders stands in its own file. */
	readonly ownerFilePath?: string;
	readonly behaviorInputs?: ReadonlyArray<unknown>;
	readonly domUpdate?: ProtocolViewPayload['domUpdates'][number];
	readonly value?: unknown;
	readonly asyncBoundary?: ResumeAsyncBoundaryRecord;
	/** The page's @try blocks and the page graph, so a handler's rejection finds the nearest @catch around its element. */
	readonly catchScope?: {
		readonly graph: Pick<RuntimeGraph, 'read'>;
		readonly boundaries: () => Iterable<ResumeAsyncBoundaryRecord>;
	};
	readonly asyncRead?: ResumeAsyncBoundaryRead;
	readonly status?: 'fulfilled' | 'rejected';
	readonly args?: ReadonlyArray<unknown>;
	readonly invokeCallback?: (symbolId: string, args: ReadonlyArray<unknown>) => Promise<unknown>;
	readonly invokeSymbol?: (symbolId: string, context: ResumeSymbolContext) => unknown;
	readonly loadSymbol?: (symbolId: string) => ResumeSymbol | Promise<ResumeSymbol>;
	/** Runs a loaded symbol where it is called and answers what it returned. */
	readonly callSymbol?: (symbol: ResumeSymbol, symbolId: string, context: ResumeSymbolContext) => unknown;
	/** The callbacks this run may call, loaded before it starts. */
	readonly readyCallbacks?: Map<string, ResumeSymbol | undefined>;
	/** Asks a symbol to load what it may call, without running it. */
	readonly preparing?: true;
	// Called at an authored `await` in a handler: the page's next event may start.
	readonly releaseQueue?: () => void;
	// Open while this call runs inside a real DOM event's dispatch.
	readonly userActionToken?: { readonly open: boolean };
	// Called from a repeating timer's turn: its writes refresh quietly.
	readonly quietTurn?: true;
};
export type ResumeBehaviorCleanup = () => void;
export type ResumeSymbol = {
	/** It calls callbacks: answers the context to run it with, once their code has loaded. */
	readonly marklessCalls?: (
		symbol: ResumeSymbol,
		symbolId: string,
		context: ResumeSymbolContext,
	) => Promise<ResumeSymbolContext>;
} & ((
	context: ResumeSymbolContext,
) =>
	| void
	| DomJournalResult
	| ResumeBehaviorCleanup
	| ResumeBranchUpdate
	| Promise<void | DomJournalResult | ResumeBehaviorCleanup | ResumeBranchUpdate>);
export type ResumeRuntimeErrorContext =
	| {
			readonly phase: 'event';
			readonly hostNodeId: string;
			readonly eventName: string;
			readonly symbolId?: string;
			readonly event: ResumeDomEvent;
			readonly element: ResumeDomElement;
	  }
	| {
			readonly phase: 'runtime';
			readonly graphNodeId?: string;
			readonly branchId?: string;
			readonly symbolId?: string;
	  };
export type ResumeRuntimeErrorHook = (
	error: unknown,
	context: ResumeRuntimeErrorContext,
) => void | Promise<void>;
export type ResumeSharedPatchDispatcher = (patch: RuntimeGraphSharedPatch) => void | Promise<void>;
/**
 * This page's render-data surface, which a component row is rendered from.
 *
 * Per CONTAINER, never a global: a global holds one page, and the second page
 * module a client-routed document evaluated took the slot from the first. Lazy
 * so a page that never mints never fetches the render-data chunk.
 */
export type ResumeRenderDataThunk = () =>
	| import('./prerender/evaluator.ts').PrerenderDataSurface
	| Promise<import('./prerender/evaluator.ts').PrerenderDataSurface>;
export type ResumeRuntimeInput = {
	readonly root: ResumeDomElement;
	readonly graph: RuntimeGraph;
	readonly state?: ProtocolStatePayload;
	readonly view: ResumeViewRecord;
	readonly liveHostNodes?: ReadonlyMap<string, ResumeDomElement>;
	readonly loadSymbol: (symbolId: string) => ResumeSymbol | Promise<ResumeSymbol>;
	readonly renderBranchHtml?: (
		html: string,
		parent?: ParentNode | null,
	) => ReadonlyArray<ResumeDomNode>;
	readonly renderAsyncBoundary?: (
		boundaryId: string,
		status: 'fulfilled' | 'rejected',
		graph: RuntimeGraph,
	) => Promise<{
		readonly html?: string;
		readonly nodes?: ReadonlyArray<ResumeDomNode>;
		readonly armRecords: ResumeArmRecordSet;
		readonly elementsByHostId?: ReadonlyMap<string, ResumeDomElement>;
		readonly eventElementsByHostId?: ReadonlyMap<string, ReadonlyArray<ResumeDomElement>>;
		readonly computed?: ProtocolStatePayload['computed'];
	}>;
	readonly createVisibilityObserver?: ResumeVisibilityObserverFactory;
	readonly createRemovalObserver?: ResumeRemovalObserverFactory;
	readonly applyDomJournal?: (
		entries: ReadonlyArray<import('@markless/runtime').DomJournalEntry>,
	) => void | Promise<void>;
	readonly dispatchSharedPatch?: ResumeSharedPatchDispatcher;
	// The container's one capture listener; rows registered after mount, e.g. in a settled @try arm, name events it may not hear yet.
	readonly delegatedTriggers?: {
		readonly registerEventRecord: (
			element: ResumeDomElement,
			record: ProtocolViewPayload['events'][number],
		) => void;
		readonly registerRowEventName: (eventName: string) => void;
	};
	readonly onError?: ResumeRuntimeErrorHook;
	readonly demandAsyncBoundaries?: boolean;
	readonly renderData?: ResumeRenderDataThunk;
	/** Loads the modules these repeats were compiled in, on a page that loads each part's module on demand (an MDX page's islands); those modules name the row code. */
	readonly loadRepeatModules?: (
		repeats: ReadonlyArray<ResumeKeyedRepeatRecord>,
	) => Promise<unknown> | undefined;
};
export type ResumeDispatchOptions = {
	readonly syncPolicyAlreadyApplied?: boolean;
	readonly propagationStopped?: boolean;
	readonly ignoreUnmatched?: boolean;
	readonly releaseQueue?: () => void;
};
// whenAsyncBoundariesSettled/holdPendingSettleCommits: D8 navigation
// transitions — a route swap holds the outgoing page until the destination's
// boundaries settle (or the deadline passes; pending then stays a minimum
// duration). Optional: event-only containers never carry async boundaries.
export type ResumeRuntime = {
	readonly start: () => Promise<void>;
	readonly dispatch: (event: ResumeDomEvent, options?: ResumeDispatchOptions) => Promise<void>;
	/** `again: false` leaves a host alone whose behaviors an event already started. */
	readonly activateBehaviors: (hostNodeId: string, options?: { readonly again?: boolean }) => Promise<void>;
	readonly getElement: (hostNodeId: string) => ResumeDomElement | undefined;
	readonly getAsyncBoundary: (boundaryId: string) => ResumeAsyncBoundaryRecord | undefined;
	readonly getBranch: (branchId: string) => ResumeBranchRecord | undefined;
	readonly disposeHost: (hostNodeId: string) => void;
	/** What a staged sibling runtime releases when its commit removes them. */
	readonly hostElements?: ReadonlyMap<string, ResumeDomElement>;
	readonly armBranches?: () =>
		| {
				readonly branchesById: ReadonlyMap<string, ResumeBranchRecord>;
				readonly armFlipReleasesByBoundary: Map<string, Array<() => void>>;
		  }
		| undefined;
	readonly dispose: () => void;
	readonly whenAsyncBoundariesSettled?: () => Promise<void>;
	readonly holdPendingSettleCommits?: (minVisibleMs: number) => Promise<void> | void;
};
export type ElementHandleRegistry = {
	/** `ownScope` is the reader's host scope: it settles a name more than one component filed. */
	readonly get: (handleIdOrName: string, ownScope?: string) => ResumeElementHandleValue;
	readonly register: (
		hostNodeId: string,
		handle: { readonly handleId: string; readonly name: string; readonly plural?: boolean },
		element: ResumeDomElement,
		ownerRecordId?: string,
		graph?: unknown,
	) => void;
	readonly deleteHost: (hostNodeId: string) => void;
	/** Takes the row handles of the lists an arm shows; absent from an app that binds none in a row. */
	readonly registerRows?: (repeats: ReadonlyArray<ResumeKeyedRepeatRecord>) => void;
};
export type ResumePreparedCore = {
	readonly elementsByHostId: Map<string, ResumeDomElement>;
	readonly elementHandles: ElementHandleRegistry;
	readonly asyncBoundariesById: Map<string, ResumeAsyncBoundaryRecord>;
};

/** The arm a @try's range shows on the live page; a shown @catch carries the error it drew. */
export type ShownAsyncArm = number | { readonly arm: number; readonly error: unknown };
