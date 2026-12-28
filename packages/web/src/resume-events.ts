import type { InteractionInput } from './debug-channel.ts';
import type { RuntimeGraph } from '@markless/runtime';
import {
	PROTOCOL_IDLE_EVENT_NAME,
	PROTOCOL_VISIBLE_EVENT_NAME,
	protocolEventDispatchesMarkless,
} from '@markless/serializer/protocol';
import {
	marklessInstancePath,
	marklessRecordRowScope,
	marklessRowScopedGraph,
	type MarklessRowScope,
	type MarklessScopedGraph,
} from './fns/instance-scope.ts';
import { marklessCodedError } from './coded-error.ts';
import type { MarklessIdleHost } from './fns/idle-trigger.ts';
import {
	marklessControlEditsRead,
	marklessEditableControl,
	marklessNoteArrivingControlEdits,
	marklessNoteControlEdits,
} from './control-edit-hold.ts';
import {
	CONTAINER_HANDLING_PROPERTY,
	dispatchSpans,
	type DispatchSpan,
	type HandlingRoot,
	keptSubmission,
	marklessEventHandled,
	marklessRunAtCurrentTarget,
	runAsDispatchOwn,
	submitRecord,
} from './event-current-target.ts';
import type { OverlayFocusOriginHost } from './overlay-handoff.ts';
import type {
	ArmRegisteringRoot,
	ResumeArmRegistration,
	ElementHandleRegistry,
	ResumeAsyncBoundaryRecord,
	ResumeDispatchOptions,
	ResumeDomElement,
	ResumeDomEvent,
	ResumeElementHandleValue,
	ResumeEventRecord,
	ResumeKeyedRepeatRecord,
	ResumeKeyedRepeatRowEvent,
	ResumeRowRoot,
	ResumeRuntimeErrorContext,
	ResumeRuntimeInput,
	ResumeSymbolContext,
} from './resume-types.ts';

// Only the CSR activation seam is graph-less, and it never reaches dispatch:
// every context built here carries `input.graph`. Dispatch declares that shape
// for itself rather than re-checking a graph it is holding.
declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
type RowBehaviorsStart = {
	readonly __marklessStartRowBehaviorsAround?: (element: ResumeDomElement) => Promise<unknown> | undefined;
};
type DispatchSymbolContext = Omit<ResumeSymbolContext, 'graph'> & {
	readonly graph: RuntimeGraph;
};

// Asked for once a submission is still running and never awaited on the way to a handler; a page whose forms need it preloads it.
let submitHold: Promise<typeof import('./submit-hold.ts') | undefined> | undefined;
// A build keeps the modules it has loaded; on a dev server a repeat import() costs a task, and a drag's data is gone by the next one.
let devRepeats: typeof import('./resume-keyed-repeats-lazy.ts') | undefined;
let devRowLocals: typeof import('./fns/row-locals.ts') | undefined;
const loadDevRowModules = async () => {
	devRepeats ??= await import('./resume-keyed-repeats-lazy.ts');
	devRowLocals ??= await import('./fns/row-locals.ts');
};
const loadSubmitHold = () => (submitHold ??= import('./submit-hold.ts').catch(() => (submitHold = undefined)));
// What a form sent in place carried when the runtime heard its press; a handler's form is read when the handler runs.
const pressRecords = new WeakMap<object, string>();
const submittedForm = (event: ResumeDomEvent) =>
	event.type === 'submit' && event.target?.tagName === 'FORM' ? (event.target as Element as HTMLFormElement) : undefined;

export type ResumeRowEventMatch = {
	readonly repeat: ResumeKeyedRepeatRecord;
	readonly parent: ResumeDomElement;
	readonly rowRoot: ResumeRowRoot;
	readonly rowKey: unknown;
	readonly rowEvent: ResumeKeyedRepeatRowEvent;
};
export type ResumeRowEventRecords = WeakMap<ResumeDomElement, Map<string, ResumeRowEventMatch>>;
/** A row a keyed repeat took out, carrying the parent it hung from. */
export type DisposedRepeatRow = ResumeDomElement & {
	__marklessRowParent?: ResumeDomElement;
};
export type ResumeEventWiring = ReturnType<typeof createEventWiring>;
type ExecutionLogGlobal = typeof globalThis & {
	__mxLog?: Set<string>;
	__mxLoadLog?: () => Promise<{ readonly logMarklessInteraction?: (input: unknown) => void }>;
	__mxLogInteraction?: (input: {
		readonly eventName: string;
		readonly eventRecord?: ResumeEventRecord | ResumeKeyedRepeatRowEvent | null;
		readonly before?: ReadonlySet<string>;
		readonly after?: ReadonlySet<string>;
		readonly view: ResumeRuntimeInput['view'];
		readonly selector?: string;
		readonly dispatchModuleId?: string;
		readonly noMatch?: boolean;
		readonly element?: ResumeDomElement;
		readonly threw?: boolean;
	}) => void | Promise<void>;
};

/**
 * Focus asked for inside a handler lands after that handler's writes reach the
 * DOM.
 *
 * A handler writes `open = true` and focuses the surface on the next line, but
 * the surface is still `hidden` there: the commit is a microtask behind, because
 * a binding's DOM-update symbol is demand-loaded (`resume-runtime.ts`) and the
 * graph flush that awaits it is scheduled, not inline. Native `focus()` on a
 * hidden or inert target is a silent no-op, so a call the target REFUSED is
 * remembered and replayed once the commit the same dispatch performs has landed.
 *
 * A call the target TOOK is held too, because a commit can undo it: a keyed
 * repeat re-inserts the rows it keeps, and moving or removing the focused node
 * resets the page to `<body>`. Such a hold lands only if the document fell back
 * to its body - focus that some other element claimed is left alone.
 *
 * A field, though, is not focused while the dispatch still has writes waiting
 * on its commit: the call is made once that commit lands, so the value and
 * caret the field is focused with are the ones the handler wrote.
 *
 * Only elements a handler reached through the runtime get this.
 *
 * Reaching through the runtime has two spellings, because an overlay's closing
 * handler has no handle for where focus was. It reads the element the overlay
 * behaviour captured at enlist off the surface, and that surface IS a handle
 * read - so handing out a surface hands out its captured origin too, or the one
 * focus that most needs holding is the one nothing is watching.
 *
 * It lives in the dispatch module rather than beside the handle helpers because
 * progressive execution lets a plain click execute the dispatch core path and
 * nothing else; a module of its own would load on every press that reads no
 * handle at all.
 */
type FocusOptions = { readonly preventScroll?: boolean };
type FocusCall = (options?: FocusOptions) => void;
type HandleElement = {
	focus?: FocusCall;
	readonly isConnected?: boolean;
	readonly ownerDocument?: {
		readonly activeElement?: unknown;
		readonly body?: unknown;
	} | null;
	__marklessNativeFocus?: FocusCall;
};

const NATIVE_FOCUS = '__marklessNativeFocus';

// The dispatches still running and whether each has writes to commit. A record is
// held under the dispatch that made it and is landed only by that same dispatch:
// a focus refused inside an abandoned or superseded dispatch must never be
// replayed onto a page some later gesture has moved on, and dispatches overlap -
// a handler that dispatches a synthetic event opens a second window inside the
// first - so one ending must not take the other's hold with it.
const openFocusDispatches = new Map<number, (() => boolean) | undefined>();
let nextFocusDispatch = 0;
const pendingFocus = new Map<
	number,
	{
		readonly target: HandleElement;
		readonly options?: FocusOptions;
		readonly took: boolean;
	}
>();
// The element a handler last focused and when, so a key that waited behind that handler can go where it put focus.
let lastHandlerFocus: [HandleElement, number] | undefined;

function installFocusShim(target: HandleElement | undefined): void {
	if (!target || typeof target.focus !== 'function' || target[NATIVE_FOCUS]) return;
	const native = target.focus.bind(target) as FocusCall;
	try {
		Object.defineProperty(target, NATIVE_FOCUS, { value: native, configurable: true });
		Object.defineProperty(target, 'focus', {
			configurable: true,
			writable: true,
			value(options?: FocusOptions) {
				// The newest dispatch still running: one that ended while this handler awaited leaves its hold alone.
				const [dispatch, commitPending] = [...openFocusDispatches].at(-1) ?? [];
				// Uncommitted writes land first, so focus never arrives on text about to change.
				const held = commitPending?.() && marklessEditableControl(target);
				if (!held) {
					native(options);
					lastHandlerFocus = [target, performance.now()];
				}
				// A call outside a dispatch has no commit to wait for. Inside one, the
				// last call is the one the handler meant, whether the target refused it
				// or took it: the commit can undo either.
				if (dispatch)
					pendingFocus.set(dispatch, {
						target,
						options,
						took: target.ownerDocument?.activeElement === target,
					});
			},
		});
	} catch {
		// An element that refuses the shim keeps native focus; the family's own
		// landing is what it was before.
	}
}

function reachThroughRuntime(target: HandleElement | undefined): void {
	installFocusShim(target);
	// An enlisted surface carries the focus the page had when it enlisted, and
	// that reading is a raw node the behaviour stored, not a handle. It is done on
	// every read, not once with the shim, because the capture happens at enlist
	// and the surface's handle is usually read long before that.
	const captured = (target as OverlayFocusOriginHost | undefined)?.__marklessOverlayFocusOrigin;
	if (captured) installFocusShim(captured as HandleElement);
}

/** Wraps a dispatch's handle reader so every element it hands out focuses through the runtime. */
export function marklessHandleFocusReader(
	read: (handleIdOrName: string, ownScope?: string) => ResumeElementHandleValue,
): (handleIdOrName: string, ownScope?: string) => ResumeElementHandleValue {
	return (handleIdOrName, ownScope) => {
		const value = read(handleIdOrName, ownScope);
		if (Array.isArray(value))
			for (const item of value) reachThroughRuntime(item as HandleElement);
		else reachThroughRuntime(value as HandleElement | undefined);
		return value;
	};
}

/** Opens the window in which this dispatch's `focus()` is held for its commit; `commitPending` says writes still await it. */
export function marklessBeginFocusCommit(commitPending?: () => boolean): number {
	openFocusDispatches.set(++nextFocusDispatch, commitPending);
	return nextFocusDispatch;
}

/**
 * Closes it, landing what this dispatch asked for. Called only once the
 * dispatch's flush has resolved, so the writes that unhid or un-inerted the
 * target are in the DOM, the blur that hiding a focused subtree causes has
 * already fired, and the rows a keyed repeat re-inserted are back in place.
 */
export function marklessEndFocusCommit(dispatch: number): void {
	openFocusDispatches.delete(dispatch);
	const held = pendingFocus.get(dispatch);
	if (!held) return;
	pendingFocus.delete(dispatch);
	if (held.target.isConnected === false) return;
	// A hold whose call took is landed only when the commit dropped focus to the
	// body: an element that claimed focus in the meantime keeps it.
	if (held.took && held.target.ownerDocument?.activeElement !== held.target.ownerDocument?.body)
		return;
	held.target[NATIVE_FOCUS]?.call(held.target, held.options);
	lastHandlerFocus = [held.target, performance.now()];
}

// A key pressed while an earlier dispatch ran goes where that dispatch's handler then put focus, as if it had run at once.
function keyTargetAfterHandlerFocus(event: ResumeDomEvent, root: ResumeDomElement) {
	const key = event;
	const active =
		key.key &&
		key.isTrusted &&
		lastHandlerFocus &&
		lastHandlerFocus[1] > key.timeStamp! &&
		lastHandlerFocus[0];
	return active &&
		active !== event.target &&
		active.ownerDocument?.activeElement === active &&
		containsElement(root, active as ResumeDomElement)
		? (active as ResumeDomElement)
		: undefined;
}

// Focus reaches an element before any key event can. These are the names a
// focused element can still receive, so a record naming one is a handler the
// page is about to need. Restated in render-csr and in the serialized inline
// boot: neither can reach a shared module without paying a chunk for it.
// A pointer crosses onto a control before it presses it, and Safari focuses no
// button on click - so hover, not focus, is what reliably precedes a first
// press. A focused control still reaches these through Enter and Space.
const PRESS_EVENT_NAMES = ['click', 'pointerdown', 'pointerup'];
// The two lists are written out rather than spread together: they are read on
// every focusin, so they are built once, and the caller only ever iterates them.
const FOCUS_PRELOAD_EVENT_NAMES = [
	'keydown',
	'keyup',
	'keypress',
	'click',
	'pointerdown',
	'pointerup',
];
const EDITABLE_PRELOAD_EVENT_NAMES = [
	'keydown',
	'keyup',
	'keypress',
	'beforeinput',
	'input',
	'change',
	'click',
	'pointerdown',
	'pointerup',
];

function focusPreloadEventNames(element: object): ReadonlyArray<string> {
	return marklessEditableControl(element)
		? EDITABLE_PRELOAD_EVENT_NAMES
		: FOCUS_PRELOAD_EVENT_NAMES;
}

function isFocusPreloadEventName(eventName: string): boolean {
	return EDITABLE_PRELOAD_EVENT_NAMES.includes(eventName);
}

// `__mIdle` is set only by a module with an `onIdle` record.
function queueDeferredHost(root: unknown, host: unknown, eventName: string): void {
	if (eventName === PROTOCOL_IDLE_EVENT_NAME)
		(globalThis as MarklessIdleHost).__mIdle?.queue(root, host);
	else if (eventName === PROTOCOL_VISIBLE_EVENT_NAME)
		void import('./fns/visible-trigger.ts').then((trigger) =>
			trigger.queueMarklessVisibleHost(root as object, host as object),
		);
}

function marklessEventReceived(root: object, event: object): () => void {
	const handling = ((root as HandlingRoot)[CONTAINER_HANDLING_PROPERTY] ??= new Map());
	const entry = handling.get(event);
	if (entry) return entry[1];
	let resolve!: () => void;
	const handled = new Promise<void>((done) => (resolve = done));
	const settle = () => (resolve(), handling.delete(event));
	handling.set(event, [handled, settle]);
	return settle;
}

export function createEventWiring(input: {
	readonly root: ResumeDomElement;
	readonly graph: RuntimeGraph;
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly elementsByHostId: Map<string, ResumeDomElement>;
	readonly elementHandles: ElementHandleRegistry;
	readonly view: ResumeRuntimeInput['view'];
	readonly eventTypes: Set<string>;
	readonly disposedHosts: Set<string>;
	readonly ignoredDisposedEventTargets: WeakSet<ResumeDomElement>;
	readonly prepareRuntimeShared: () => Promise<void>;
	readonly flushRuntimeGraph: () => Promise<void>;
	readonly reportRuntimeError: (
		error: unknown,
		context: ResumeRuntimeErrorContext,
	) => Promise<void>;
	readonly activateBehaviorsFromTrigger: (hostNodeId: string) => Promise<void> | undefined;
	readonly behaviorHostIdsForAncestors: (element: ResumeDomElement | undefined) => string[];
	readonly delegatedTriggers?: ResumeRuntimeInput['delegatedTriggers'];
	readonly asyncBoundaries?: () => Iterable<ResumeAsyncBoundaryRecord>;
	readonly failEnclosingCatch?: (element: ResumeDomElement, error: unknown) => Promise<boolean | undefined>;
}) {
	const readHandle = marklessHandleFocusReader(input.elementHandles.get);
	const eventRecords = new WeakMap<ResumeDomElement, Map<string, ResumeEventRecord>>();
	const rowEventRecords: ResumeRowEventRecords = new WeakMap();
	// The detached subtree's own top is the row the repeat took out, and it carries
	// where it hung. That is what lets a dispatch several microtasks behind its
	// press finish the walk the DOM would have given it at press time.
	const detachedRowAnchor = (target: ResumeDomElement): ResumeDomElement | undefined => {
		let current: ResumeDomElement = target;
		for (;;) {
			const parent = current.parentElement;
			if (!parent) return (current as DisposedRepeatRow).__marklessRowParent;
			current = parent;
		}
	};
	let debugRegistrations: Set<Promise<unknown>> | undefined;
	const trackDebug = (pending: Promise<unknown>) => {
		(debugRegistrations ??= new Set()).add(pending);
		void pending.finally(() => debugRegistrations?.delete(pending));
	};
	let runPolicy:
		| undefined
		| ((
				policy: ResumeEventRecord['syncPolicy'],
				graph: RuntimeGraph,
				event: ResumeDomEvent,
		  ) => void);
	// A build loads a page's handlers together; a dev server serves each as its own file, so a drag's are asked for
	// here, with the callbacks they call: the browser takes and gives a drag's data only during its events.
	const devAhead = new Set<string>();
	const loadDevDrag = (
		element: ResumeDomElement,
		{ eventName, symbolIds }: { readonly eventName: string; readonly symbolIds: ReadonlyArray<string> },
	): void => {
		if (eventName !== 'dragstart' && eventName !== 'drop') return;
		void Promise.all([loadDevRowModules(), input.prepareRuntimeShared()]).catch(() => {});
		for (const symbolId of symbolIds) {
			if (devAhead.has(symbolId)) continue;
			devAhead.add(symbolId);
			// The dispatch that needs one reports its failure.
			void Promise.resolve(input.loadSymbol(symbolId))
				.then((symbol) =>
					symbol.marklessCalls?.(symbol, symbolId, {
						graph: input.graph,
						element,
						getElementHandle: readHandle,
						loadSymbol: input.loadSymbol,
						callSymbol: (callee, _id, context) => callee(context),
					}),
				)
				.catch(() => {});
		}
	};
	const addEventRecord = (element: ResumeDomElement, record: ResumeEventRecord) => {
		if (import.meta.env?.DEV) loadDevDrag(element, record);
		let byName = eventRecords.get(element);
		if (!byName) {
			byName = new Map();
			eventRecords.set(element, byName);
		}
		// One element, one listener list. A part's own record and a record the
		// consumer's `{...rest}` forwarded onto the same element arrive as two
		// records - they are compiled by two different modules and only meet here -
		// so the second MERGES into the first instead of replacing it. The part's
		// own symbols stay first: the consumer is adding to the part's behavior,
		// not taking it over. (React's last-writer-wins is the deliberate
		// divergence; this is what two DOM listeners do.)
		const held = byName.get(record.eventName);
		const added = held
			? record.symbolIds.filter((symbolId) => !held.symbolIds.includes(symbolId))
			: [];
		byName.set(
			record.eventName,
			held && held !== record && added.length > 0
				? {
						...held,
						syncPolicy: held.syncPolicy ?? record.syncPolicy,
						symbolIds: [...held.symbolIds, ...added],
					}
				: record,
		);
		input.eventTypes.add(record.eventName);
		input.delegatedTriggers?.registerEventRecord(element, record);
		queueDeferredHost(input.root, element, record.eventName);
		wantPreload(record.eventName);
		if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
			trackDebug(
				recordDebugInteraction(
					input.root,
					element,
					record.eventName,
					{
						kind: 'resume-record',
						hostNodeId: record.hostNodeId,
						symbolIds: record.symbolIds,
					},
				),
			);
	};
	// Fetch only, never a dispatch: a rejection is left for the dispatch that
	// actually needs the symbol to report.
	const preloadedSymbolIds = new Set<string>();
	let preloadArmed = false;
	const preloadSymbolsFor = (
		target: ResumeDomElement | null | undefined,
		namesFor: (element: ResumeDomElement) => ReadonlyArray<string>,
	): void => {
		for (
			let element: ResumeDomElement | null | undefined = target;
			element;
			element = element.parentElement
		) {
			const byName = eventRecords.get(element);
			if (byName)
				for (const eventName of namesFor(element)) {
					const record = byName.get(eventName);
					if (!record) continue;
					for (const symbolId of record.symbolIds) {
						if (preloadedSymbolIds.has(symbolId)) continue;
						preloadedSymbolIds.add(symbolId);
						void Promise.resolve(input.loadSymbol(symbolId)).catch(() => {});
					}
				}
			if (element === input.root) break;
		}
	};
	// Armed by startup, after the container's dispatch listeners: these only
	// fetch modules and must never sit ahead of the authority that dispatches.
	const preloadTrigger = (
		triggerName: string,
		namesFor: (element: ResumeDomElement) => ReadonlyArray<string>,
	) => {
		let wanted = false,
			release: (() => void) | undefined;
		const listener = (event: ResumeDomEvent) =>
			preloadSymbolsFor(event.target as ResumeDomElement | null, namesFor);
		const wire = (): void => {
			if (!wanted || !preloadArmed || release) return;
			input.root.addEventListener?.(triggerName, listener, { capture: true });
			release = () =>
				input.root.removeEventListener?.(triggerName, listener, { capture: true });
		};
		return {
			want: () => {
				wanted = true;
				wire();
			},
			wire,
			release: () => release?.(),
		};
	};
	const focusPreload = preloadTrigger('focusin', focusPreloadEventNames);
	// pointerenter does not bubble, so a delegated listener would only ever see
	// the container's own crossing.
	const pressPreload = preloadTrigger('pointerover', () => PRESS_EVENT_NAMES);
	const wantPreload = (eventName: string): void => {
		if (isFocusPreloadEventName(eventName)) focusPreload.want();
		if (PRESS_EVENT_NAMES.includes(eventName)) pressPreload.want();
	};
	const armFocusPreload = (): void => {
		preloadArmed = true;
		focusPreload.wire();
		pressPreload.wire();
		// The crossing that woke this runtime happened before the wiring existed,
		// and a resting pointer sends no second one; the boot leaves it here.
		preloadSymbolsFor(
			(input.root as ResumeDomElement & { readonly __marklessPrimedHover?: ResumeDomElement })
				.__marklessPrimedHover,
			() => PRESS_EVENT_NAMES,
		);
	};
	const preloadFocusKeySymbols = (target: ResumeDomElement | null | undefined): void =>
		preloadSymbolsFor(target, focusPreloadEventNames);
	const releaseFocusPreload = (): void => {
		focusPreload.release();
		pressPreload.release();
	};
	const addRowEvent = (host: ResumeDomElement, match: ResumeRowEventMatch) => {
		if (import.meta.env?.DEV) loadDevDrag(host, match.rowEvent);
		let byName = rowEventRecords.get(host);
		if (!byName) {
			byName = new Map();
			rowEventRecords.set(host, byName);
		}
		byName.set(match.rowEvent.eventName, match);
		input.eventTypes.add(match.rowEvent.eventName);
		input.delegatedTriggers?.registerRowEventName(match.rowEvent.eventName);
		queueDeferredHost(input.root, host, match.rowEvent.eventName);
		if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
			trackDebug(
				recordDebugInteraction(
					input.root,
					host,
					match.rowEvent.eventName,
					{
						kind: 'row-record',
						repeatId: match.repeat.id,
						symbolIds: match.rowEvent.symbolIds,
					},
				),
			);
	};
	async function prepareSyncPolicy(
		viewEvents: ReadonlyArray<{ readonly syncPolicy?: unknown }>,
		rowEvents: ReadonlyArray<{ readonly syncPolicy?: unknown }>,
	): Promise<void> {
		if (![...viewEvents, ...rowEvents].some((record) => record.syncPolicy)) return;
		runPolicy = (await import('./inline/sync-policy-core-lazy.ts'))
			.runSyncPolicyActions as never;
	}
	function dispatch(event: ResumeDomEvent, dispatchOptions?: ResumeDispatchOptions): Promise<void> {
		// Another dispatch's flush may land while this one's handler still loads.
		const releaseArrivingEdits = marklessNoteArrivingControlEdits(event);
		const pressed = submittedForm(event);
		if (pressed) pressRecords.set(event, submitRecord(pressed));
		const handled = marklessEventReceived(input.root, event);
		const turn = pressTurn();
		return dispatchArrived(event, handled, turn, dispatchOptions).finally(() => {
			turn.start();
			handled();
			releaseArrivingEdits();
		});
	}
	// Presses that let the dispatch queue go while their arm registered, in arrival order, until each one's handler starts.
	const releasedPresses = new Set<PressTurn>();
	function pressTurn(): PressTurn {
		let start!: () => void;
		const started = new Promise<void>((resolve) => (start = resolve));
		const turn: PressTurn = {
			entries: new Set(),
			started,
			start: () => {
				releasedPresses.delete(turn);
				start();
			},
		};
		return turn;
	}
	async function dispatchArrived(
		event: ResumeDomEvent,
		handled: () => void,
		turn: PressTurn,
		dispatchOptions?: ResumeDispatchOptions,
	): Promise<void> {
		const ahead = [...releasedPresses];
		const queueRelease = input.root.__marklessReleaseDispatch;
		const moved = keyTargetAfterHandlerFocus(event, input.root);
		if (moved) Object.defineProperty(event, 'target', { value: moved });
		const target = event.target;
		const options: { -readonly [Key in keyof ResumeDispatchOptions]: ResumeDispatchOptions[Key] } = {
			...dispatchOptions,
			// A key the browser would have sent to an element with no handler does nothing there.
			...(moved ? { ignoreUnmatched: true } : {}),
			// An authored await also ends what a navigation waits for.
			releaseQueue: () => {
				queueRelease?.();
				turn.start();
				handled();
			},
		};
		if (!target) throw unmatchedDispatchError(event, undefined);
		const selector = describeResumeEventTarget(target);
		const ignoredDisposed = input.ignoredDisposedEventTargets.has(target);
		// The browser aimed this event at a page where the row was still there; a
		// keyed repeat has taken the row out since. The parent it left stands in for
		// the link the walk would have crossed at press time.
		const attached = containsElement(input.root, target);
		const anchor = attached ? undefined : detachedRowAnchor(target);
		const rowAnchor = anchor && containsElement(input.root, anchor) ? anchor : undefined;
		// A script outside Markless took the target out after the press: the walk starts at the nearest element still on the page.
		const pressPath = event.__marklessPressPath || [];
		const pressAnchor =
			attached || rowAnchor
				? undefined
				: pressPath.find((element) => element.nodeType === 1 && containsElement(input.root, element));
		// The host itself went with the redraw: nothing on the page is left to run.
		if (!attached && !rowAnchor && pressPath[0] && !pressAnchor) return;
		const bubbles = event.bubbles !== false;
		const collect = () =>
			collectDispatchPath(pressAnchor ?? target, event.type, eventRecords, rowEventRecords, bubbles);
		let path = collect();
		// Arm content lands before it is wired: a press inside it waits for the whole registration, and one that failed runs nothing.
		const registeringAt = () =>
			[...((input.root as ArmRegisteringRoot).__marklessArmRegistering ?? [])].filter((entry) =>
				entry.holds(pressAnchor ?? target),
			);
		for (let waits = registeringAt(); waits.length; waits = registeringAt()) {
			for (const entry of waits) turn.entries.add(entry);
			releasedPresses.add(turn);
			queueRelease?.();
			if ((await Promise.all(waits.map((entry) => entry.settled))).includes(false)) return;
			path = collect();
		}
		// Letting the queue go must not let a later press on the same content overtake, as a submit reading the field an input writes.
		for (const earlier of ahead)
			if ([...earlier.entries].some((entry) => entry.holds(pressAnchor ?? target))) await earlier.started;
		// A broad forward of markup no record owns may find it already removed by a script (a copy fallback's textarea).
		if (
			!attached &&
			!ignoredDisposed &&
			!rowAnchor &&
			!pressAnchor &&
			(path[0] || !options.ignoreUnmatched)
		)
			throw unmatchedDispatchError(event, selector);
		if (path.length === 0) {
			if (ignoredDisposed) return;
			// A capture listener on the container receives a non-bubbling DOM event from
			// every descendant in turn, so "the target itself carries no record" is the
			// ordinary case rather than a routing defect: the element that does carry
			// one gets its own event when the pointer enters it.
			if (!bubbles && event.stopPropagation) return;
			await marklessLogInteraction({
				eventName: event.type,
				eventRecord: null,
				before: marklessExecutionLogSnapshot(),
				view: input.view,
				selector,
				element: target,
				noMatch: true,
				dispatchModuleId: 'web:resume-events',
			});
			// Broad entry capture (inline resumer / specialized-wrapper fallback)
			// forwards every captured event; non-markless clicks (e.g. router
			// links) must pass through silently rather than throw.
			if (options.ignoreUnmatched === true) return;
			// Reported above before it is let go: a row the app itself removed is
			// not a routing defect, but the no-match still belongs in the log.
			if (rowAnchor) return;
			throw unmatchedDispatchError(event, selector);
		}
		if (!options.syncPolicyAlreadyApplied && runPolicy) {
			applyPolicies(path, event);
			options.syncPolicyAlreadyApplied = true;
		}
		const propagation = trackPropagationStops(event, options.propagationStopped);
		let stopAfterElement: ResumeDomElement | undefined;
		const releaseControlEdits = marklessNoteControlEdits(target, event);
		try {
			for (const matched of path) {
				if (stopAfterElement && matched.element !== stopAfterElement) return;
				if ('rowMatch' in matched)
					await dispatchRowEvent(
						matched.element,
						matched.rowMatch,
						event,
						options,
						propagation.stoppedImmediate,
					);
				else {
					// A record owned by another system (a router link) ends the markless
					// walk, exactly as it did when only the innermost record ever ran.
					if (!protocolEventDispatchesMarkless(matched.eventRecord)) return;
					await dispatchViewEvent(
						matched.element,
						matched.eventRecord,
						event,
						options,
						selector,
						propagation.stoppedImmediate,
					);
				}
				if (propagation.stoppedImmediate()) return;
				if (propagation.stopped()) stopAfterElement = matched.element;
			}
		} finally {
			propagation.release();
			releaseControlEdits();
		}
	}
	async function dispatchViewEvent(
		element: ResumeDomElement,
		eventRecord: ResumeEventRecord,
		event: ResumeDomEvent,
		options: ResumeDispatchOptions,
		selector: string,
		stopsImmediately?: () => boolean,
	): Promise<void> {
		await runRecordSymbols(
			element,
			eventRecord,
			eventRecord.hostNodeId,
			event,
			options,
			selector,
			marklessExecutionLogSnapshot(),
			stopsImmediately,
			async (rowScope) => {
				for (const hostNodeId of [
					...input.behaviorHostIdsForAncestors(element),
					eventRecord.hostNodeId,
				]) {
					const activation = input.activateBehaviorsFromTrigger(hostNodeId);
					if (activation) await activation;
				}
				if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) {
					const starting = (globalThis as RowBehaviorsStart).__marklessStartRowBehaviorsAround?.(element);
					if (starting) await starting;
				}
				await settleWriteObservers();
				return rowScope?.length
					? ((import.meta.env?.DEV && devRowLocals) || (await import('./fns/row-locals.ts'))).marklessRowLocals(input, element)
					: undefined;
			},
		);
	}
	async function dispatchRowEvent(
		element: ResumeDomElement,
		match: ResumeRowEventMatch,
		event: ResumeDomEvent,
		options: ResumeDispatchOptions,
		stopsImmediately?: () => boolean,
	): Promise<void> {
		const beforeExecution = marklessExecutionLogSnapshot();
		const repeats = (import.meta.env?.DEV && devRepeats) || (await import('./resume-keyed-repeats-lazy.ts'));
		const { repeat, rowKey, rowEvent } = match;
		const item = () => repeats.findRepeatItemByKey(input.graph, repeat, rowKey);
		// The row is out of the document AND its item is out of the collection, so
		// this record has no item left to act on. The walk carries on, so an
		// enclosing record still answers the gesture rather than it being dropped.
		if (!match.rowRoot.parentElement && item() === undefined) return;
		await runRecordSymbols(
			element,
			rowEvent,
			repeat.parentHostNodeId,
			event,
			options,
			describeResumeEventTarget(element),
			beforeExecution,
			stopsImmediately,
			async () => {
				await settleWriteObservers();
				repeats.validateOneRepeat(input.graph, repeat);
				if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) {
					const starting = (globalThis as RowBehaviorsStart).__marklessStartRowBehaviorsAround?.(element);
					if (starting) await starting;
				}
				// A nested row's instance also names the items of the rows enclosing it.
				return {
					...(repeat as { readonly locals?: () => object }).locals?.(),
					...repeats.rowLocals(input.graph, repeat, rowKey),
				};
			},
		);
	}
	// What the graph's write observers are already loading. A handler's write
	// is answered synchronously only by an observer whose module has arrived,
	// so a gesture that got here first would read its own write stale.
	async function settleWriteObservers(): Promise<void> {
		const settling = input.graph.settleWriteObservers?.();
		if (settling) await settling;
	}
	// A view record and a row record run one listener list the same way; only what
	// is prepared before the first symbol, and which host reports a failure, differ.
	async function runRecordSymbols(
		element: ResumeDomElement,
		record: ResumeEventRecord | ResumeKeyedRepeatRowEvent,
		hostNodeId: string,
		event: ResumeDomEvent,
		options: ResumeDispatchOptions,
		selector: string,
		beforeExecution: Set<string> | undefined,
		stopsImmediately: (() => boolean) | undefined,
		prepare: (rowScope: MarklessRowScope | undefined) => Promise<Record<string, unknown> | undefined>,
	): Promise<void> {
		if (record.syncPolicy && !options.syncPolicyAlreadyApplied) {
			marklessControlEditsRead(event);
			runPolicy?.(record.syncPolicy, input.graph, event);
		}
		let activeSymbolId: string | undefined;
		const report = (error: unknown, symbolId: string | undefined) =>
			input.reportRuntimeError(error, {
				phase: 'event',
				hostNodeId,
				eventName: record.eventName,
				symbolId,
				event,
				element,
			});
		// Opened before the try: beginning the window cannot throw, and the finally
		// that closes it then needs no guard.
		const focusCommit = marklessBeginFocusCommit(input.graph.hasPendingFlush);
		let threw = false;
		// Only a real DOM event opens a user action; every call this dispatch makes inherits it.
		const form = submittedForm(event);
		const userActionToken: DispatchSpan = {
			open: true,
			control: event.type === 'submit' ? undefined : element,
		};
		// What the hold's repeat check compares with: the form as the handler reads it, or as an in-place send took it.
		let sent: string | undefined;
		let hold: Promise<(() => void) | undefined> | undefined;
		// Its span outlives `open`: a refresh after a save waits until the handler's writes have flushed.
		dispatchSpans().add(userActionToken);
		try {
			await input.prepareRuntimeShared();
			// Which rendered row this record belongs to. A bound symbol's id names
			// only the component edge, so without this the handler for row B would
			// spell the same node as the handler for row A - the write lands
			// nowhere, or worse, on the wrong row.
			const rowScope = marklessRecordRowScope(hostNodeId, input.graph, (record as ResumeEventRecord).forwarded);
			const locals = await prepare(rowScope);
			// A widget rooted inside this row files its handles under the row, which only the row-scoped qualifier reaches.
			const runHere: NonNullable<ResumeSymbolContext['callSymbol']> = (symbol, symbolId, context) =>
				runAsDispatchOwn(userActionToken, () =>
					marklessRunAtCurrentTarget(context.event, element, symbol, {
						...context,
						...(rowScope && marklessIsBoundSymbolId(symbolId)
							? marklessRowScopedSymbolContext(context as DispatchSymbolContext, rowScope)
							: {}),
					}),
				);
			const runSymbol = async (
				symbolId: string,
				context: DispatchSymbolContext,
				held?: boolean,
			) => {
				// The caller's writes wait for this symbol's own, so loading its code splits no task.
				const releaseFlush = held ? input.graph.holdFlush?.() : undefined;
				const { graph } = context;
				let quiet = false;
				try {
					const symbol = await input.loadSymbol(symbolId);
					if (symbol.marklessCalls)
						context = (await symbol.marklessCalls(symbol, symbolId, context)) as DispatchSymbolContext;
					quiet = context.quietTurn === true;
					if (quiet) graph.markQuietStart?.();
					marklessControlEditsRead(event);
					if (form && !held) sent ??= submitRecord(form);
					// A write sent in this synchronous run is this dispatch's own.
					const result = runHere(symbol, symbolId, context);
					// The hold covers the callee's synchronous run; its writes after an await land when they happen.
					releaseFlush?.();
					if (typeof (result as PromiseLike<unknown> | undefined)?.then !== 'function') return result;
					if (form && !held && !hold) {
						// The marks paint with the pass that paints the handler's writes before its first await, held as they are.
						const painted = graph.pendingFlush?.();
						// A hold that fails to load or start leaves the submission unmarked, never failing it.
						hold = loadSubmitHold()
							.then((module) =>
								module?.holdSubmit(
									form,
									event.submitter as HTMLElement | null,
									sent!,
									record.authoredSubmitAriaDisabled,
									painted,
								),
							)
							.catch(() => undefined);
						// Only a build preloads the marks' code; on a dev server the pass waits for it, so both still paint together.
						if (import.meta.env?.DEV && painted) void hold.then(graph.holdFlush?.());
					}
					// A body that returns a promise owns what follows, which may be the navigation it started.
					marklessEventHandled(input.root, event);
					return await Promise.resolve(result).catch(async (error: unknown) => {
						if (!(await input.failEnclosingCatch?.(element, error))) throw error;
					});
				} finally {
					if (quiet) graph.markQuietEnd?.();
					releaseFlush?.();
				}
			};
			// A symbol reached through a callback slot runs inside a dispatching
			// body no caller awaits, so its failure is reported here rather than
			// escaping the dispatch as an unhandled rejection.
			const invokeSymbol = async (symbolId: string, context: ResumeSymbolContext) => {
				// Decided when called, not when the callee's code arrives.
				const calleeToken = context.userActionToken?.open ? { open: true } : undefined;
				// The callback channel belongs to this dispatch, so a context that arrived without one runs on the dispatch's own graph.
				const graph = context.graph ?? input.graph;
				try {
					return await runSymbol(
						symbolId,
						{
							...context,
							graph,
							userActionToken: calleeToken,
							quietTurn: graph.isQuiet?.() ? true : undefined,
						},
						true,
					);
				} catch (error) {
					await report(error, symbolId);
					return undefined;
				} finally {
					if (calleeToken) calleeToken.open = false;
				}
			};
			const baseContext = {
				graph: input.graph,
				event,
				element,
				getElementHandle: readHandle,
				...(input.asyncBoundaries && {
					catchScope: { graph: input.graph, boundaries: input.asyncBoundaries },
				}),
				...(locals ? { locals } : {}),
				releaseQueue: options.releaseQueue,
				userActionToken,
			} as DispatchSymbolContext;
			const invokeCallback = (symbolId: string, args: ReadonlyArray<unknown>) =>
				invokeSymbol(symbolId, { ...baseContext, args });
			Object.assign(baseContext, { invokeCallback, invokeSymbol, callSymbol: runHere, loadSymbol: input.loadSymbol });
			for (const symbolId of record.symbolIds) {
				activeSymbolId = symbolId;
				await runSymbol(symbolId, baseContext);
				// One element's handlers are one listener list: a handler that calls
				// stopImmediatePropagation ends it here, before the next one runs. The
				// stopping entry's own writes still commit - the `finally` flushes them.
				if (stopsImmediately?.()) return;
			}
			// A form with no handler whose submit was kept from the browser once every listener passed: sent here, as a handler's save is.
			const kept = form && record.inPlaceSubmit ? await keptSubmission(event) : undefined;
			if (kept)
				await import('./form-send.ts')
					.then(
						// The submission is this dispatch's own save, so its reload is the one the form's hold waits for.
						(module) =>
							runAsDispatchOwn(userActionToken, () =>
								module.sendInPlace(event as ResumeDomEvent & SubmitEvent, kept, record, pressRecords.get(event) ?? submitRecord(form!), (end) => {
									hold = Promise.resolve(end);
									// Waiting on the answer is this dispatch's own await, so the next gesture starts now.
									options.releaseQueue?.();
									marklessEventHandled(input.root, event);
								}),
							),
						// A sender that cannot load leaves the submit to the browser, which would have sent it.
						() => kept.native(),
					)
					.catch(async (error: unknown) => {
						if (!(await input.failEnclosingCatch?.(element, error))) throw error;
					});
		} catch (error) {
			threw = true;
			await report(error, activeSymbolId);
			throw error;
		} finally {
			userActionToken.open = false;
			try {
				await input.flushRuntimeGraph();
			} finally {
				dispatchSpans().delete(userActionToken);
				userActionToken.closed?.();
				// A submission stays held until the reload its save caused has landed.
				if (hold) void Promise.all([hold, userActionToken.refreshed]).then(([end]) => end?.());
			}
			marklessEndFocusCommit(focusCommit);
			await marklessLogInteraction({
				eventName: event.type,
				eventRecord: record,
				before: beforeExecution,
				view: input.view,
				selector,
				element,
				threw,
				dispatchModuleId: 'web:resume-events',
			});
		}
	}
	// The browser reads defaultPrevented when the DOM dispatch returns; a forwarded dispatch runs after an await.
	const applyPolicies = (path: ReturnType<typeof collectDispatchPath>, event: ResumeDomEvent) => {
		for (const matched of path) {
			const policy = ('rowMatch' in matched ? matched.rowMatch.rowEvent : matched.eventRecord).syncPolicy;
			if (!policy) continue;
			// Only a policy that runs reads the edit; an input event with none keeps its text held until its handler does.
			marklessControlEditsRead(event);
			runPolicy?.(policy, input.graph, event);
		}
	};
	const applySyncPolicy = (event: ResumeDomEvent): void => {
		if (event.target)
			applyPolicies(
				collectDispatchPath(event.target, event.type, eventRecords, rowEventRecords, event.bubbles !== false),
				event,
			);
	};
	return {
		eventRecords,
		rowEventRecords,
		applySyncPolicy,
		addEventRecord,
		addRowEvent,
		armFocusPreload,
		preloadFocusKeySymbols,
		releaseFocusPreload,
		prepareSyncPolicy,
		...(typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__
			? { whenDebugRegistered: () => Promise.all(debugRegistrations ?? []) }
			: {}),
		dispatch,
	};
}

// Only a bound symbol needs the row threaded in: every other id reaches its
// instance through the path it already carries, which the loader boundary
// consumes. A nested compose may have prefixed the bound id, so the reading is
// taken past any instance path.
export function marklessIsBoundSymbolId(symbolId: string): boolean {
	return symbolId.slice(marklessInstancePath(symbolId).length).startsWith('bound:');
}

/** A bound symbol's context placed in the row its record names: a handler's dispatching host, or the node a derive writes. */
export function marklessRowScopedSymbolContext(
	context: DispatchSymbolContext,
	rowScope: MarklessRowScope,
): Pick<DispatchSymbolContext, 'graph'> & Partial<Pick<DispatchSymbolContext, 'getElementHandle'>> {
	const graph = marklessRowScopedGraph(context.graph, rowScope) as MarklessScopedGraph;
	const qualify = graph.marklessQualifyGraphNodeId;
	const read = context.getElementHandle;
	if (!qualify || typeof read !== 'function') return { graph };
	return {
		graph,
		getElementHandle: (handleIdOrName, ownScope) => read(qualify(handleIdOrName), ownScope),
	};
}

function recordDebugInteraction(root: Element, element: Element, eventName: string, record: InteractionInput) {
	const rootRef = new WeakRef(root),
		elementRef = new WeakRef(element);
	return import('./debug-channel.ts')
		.then((debug) => {
			const liveRoot = rootRef.deref(),
				liveElement = elementRef.deref();
			if (liveRoot && liveElement)
				debug.__marklessDebugRecordInteraction(liveRoot, liveElement, eventName, record);
		})
		.catch(() => {});
}

function marklessExecutionLogSnapshot(): Set<string> | undefined {
	const log = (globalThis as ExecutionLogGlobal).__mxLog;
	return log ? new Set(log) : undefined;
}
function describeResumeEventTarget(target: ResumeDomElement): string {
	const tag = typeof target.tagName === 'string' ? target.tagName.toLowerCase() : 'element';
	const id = typeof target.id === 'string' && target.id ? `#${target.id}` : '';
	return `${tag}${id}`;
}

async function marklessLogInteraction(input: {
	readonly eventName: string;
	readonly eventRecord?: ResumeEventRecord | ResumeKeyedRepeatRowEvent | null;
	readonly before?: ReadonlySet<string>;
	readonly view: ResumeRuntimeInput['view'];
	readonly selector?: string;
	readonly dispatchModuleId?: string;
	readonly noMatch?: boolean;
	readonly element?: ResumeDomElement;
	readonly threw?: boolean;
}): Promise<void> {
	const global = globalThis as ExecutionLogGlobal;
	if (!global.__mxLog) return;
	try {
		await (
			global.__mxLogInteraction ?? (await global.__mxLoadLog?.())?.logMarklessInteraction
		)?.({ ...input, after: new Set(global.__mxLog) });
	} catch {
		// Execution logging is observability only; app dispatch must not depend on it.
	}
}

type PressTurn = {
	readonly entries: Set<ResumeArmRegistration>;
	readonly started: Promise<void>;
	readonly start: () => void;
};

type ResumeDispatchMatch =
	| { readonly element: ResumeDomElement; readonly rowMatch: ResumeRowEventMatch }
	| { readonly element: ResumeDomElement; readonly eventRecord: ResumeEventRecord };

// The DOM runs every listener on the target-to-root chain, innermost first, each
// on the element it was declared on. A nested widget root and the widget that
// encloses it both answer for the same key, so the walk collects the whole path
// rather than the first record it finds. One record per element, row before
// view, is the precedence this match already had.
//
// A non-bubbling event is the exception the DOM itself makes: only the target's
// own listeners run. Dispatch reaches this walk from a capture listener on the
// container, which sees such an event too, so the walk has to make the same cut
// or `focus`, `blur`, and the runtime's own `dismiss` would run on every
// ancestor that declared the same handler.
function collectDispatchPath(
	target: ResumeDomElement,
	eventName: string,
	eventRecords: WeakMap<ResumeDomElement, Map<string, ResumeEventRecord>>,
	rowEventRecords: ResumeRowEventRecords,
	bubbles = true,
): ResumeDispatchMatch[] {
	const path: ResumeDispatchMatch[] = [];
	let current: ResumeDomElement | null | undefined = target;
	while (current) {
		const rowMatch = rowEventRecords.get(current)?.get(eventName);
		if (rowMatch) path.push({ element: current, rowMatch });
		else {
			const eventRecord = eventRecords.get(current)?.get(eventName);
			if (eventRecord) path.push({ element: current, eventRecord });
		}
		// A detached row root has no parent left, so the walk crosses on the parent
		// it was removed from - the same link the DOM would have handed it had the
		// removal not beaten this dispatch to it.
		current = bubbles
			? (current.parentElement ?? (current as DisposedRepeatRow).__marklessRowParent ?? null)
			: null;
	}
	return path;
}

// Dispatch runs from one capture listener on the container root, so the DOM's
// own propagation flags never see this synthetic walk: a handler's
// stopPropagation call has to be observed here.
// stopImmediatePropagation is read separately: one element's record carries an
// ordered symbolIds list, so there IS a same-element listener left for it to
// drop that stopPropagation alone would not stop. Row hosts and view hosts read
// the same flag.
function trackPropagationStops(
	event: ResumeDomEvent,
	initiallyStopped = false,
): {
	readonly stopped: () => boolean;
	readonly stoppedImmediate: () => boolean;
	readonly release: () => void;
} {
	const host = event as ResumeDomEvent & Record<string, unknown>;
	// Native dispatch can clear cancelBubble before the lazy handoff resumes.
	let stopped = initiallyStopped || host.cancelBubble === true;
	// stopImmediatePropagation is the DOM's own answer for several listeners on
	// ONE element, which is what a handler array and a merged spread handler are:
	// the rest of this element's list is skipped, not only the ancestors'.
	let immediate = false;
	const restore: Array<() => void> = [];
	let patched = false;
	const patch = (name: string, mark: () => void): void => {
		const own = Object.prototype.hasOwnProperty.call(host, name);
		const native = host[name];
		try {
			host[name] = (...args: unknown[]) => {
				mark();
				return typeof native === 'function'
					? (native as (...call: unknown[]) => unknown).apply(event, args)
					: undefined;
			};
		} catch {
			// A frozen event still reports through cancelBubble.
			return;
		}
		patched = true;
		restore.push(() => {
			if (own) host[name] = native;
			else delete host[name];
		});
	};
	patch('stopPropagation', () => {
		stopped = true;
	});
	patch('stopImmediatePropagation', () => {
		stopped = true;
		immediate = true;
	});
	return {
		stopped: () => stopped || (!patched && host.cancelBubble === true),
		stoppedImmediate: () => immediate,
		release: () => {
			for (const undo of restore) undo();
		},
	};
}
// Keep locator materialization outside the dispatch module's eager imports.
function containsElement(root: ResumeDomElement, target: ResumeDomElement): boolean {
	if (root === target) return true;
	if (root.contains) return root.contains(target);
	for (const child of root.childNodes ?? [])
		if (child.nodeType === 1 && containsElement(child as ResumeDomElement, target)) return true;
	return false;
}
function unmatchedDispatchError(event: ResumeDomEvent, selector: string | undefined): Error {
	return marklessCodedError(
		'RuntimeResumeError',
		'MARKLESS_EVENT_DISPATCH_UNMATCHED',
		`No event record matched ${event.type} dispatch${selector ? ` at ${selector}` : ''}.`,
		{
			phase: 'event',
			eventName: event.type,
			selector,
			dispatchModuleId: 'web:resume-events',
		},
	);
}

