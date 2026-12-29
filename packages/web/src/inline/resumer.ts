import type {
	ProtocolEventActionKind,
	ProtocolStatePayload,
	ProtocolSyncPolicy,
	ProtocolSyncPolicyCondition,
	ProtocolViewPayload,
} from '@markless/serializer/protocol';
import {
	PROTOCOL_CONTAINER_END_COMMENT,
	PROTOCOL_CONTAINER_START_COMMENT,
	PROTOCOL_EVENT_ACTION_KIND,
	PROTOCOL_EVENT_HOST_ATTRIBUTE,
	PROTOCOL_LOCATOR_PATHS_ATTRIBUTE,
	PROTOCOL_SYNC_POLICY_TABLE_TYPE,
	PROTOCOL_VISIBLE_EVENT_NAME,
} from '@markless/serializer/protocol';
import type { MarklessExecutionLogMode } from '../dev-log.ts';
import type { OverlayInstalledRoot, OverlayPrimedDismissalHost } from '../overlay-handoff.ts';
import { INLINE_DEFER_LOADER_SOURCE, inlineDeferSource, type MarklessDefer } from './defer.ts';
import { reloadForGoneFiles } from './gone-build-files.ts';
import type { EarlyEventRoot } from './early-events.ts';
import { INLINE_RESUMER_PAGE_TOKEN } from './page-token.ts';
import { marklessServedCensus } from './served-census.ts';
import { inPlaceNavigation, IN_PLACE_NAVIGATION } from './in-place-navigation.ts';
import { inPlaceSubmission } from './sync-policy-core.ts';
import type { HandlingRoot } from '../event-current-target.ts';
import { expandRecordTemplates } from '../../../serializer/src/protocol-record-templates.ts';
import type {
	ProtocolInstancePaths,
	ProtocolServedRecords,
} from '../../../serializer/src/protocol-record-templates.ts';
import { PROTOCOL_RECORD_KEYS } from '../../../serializer/src/records/keys.ts';
import { setDataField } from '../../../serializer/src/value/own-field.ts';

const listKeys = (type: keyof typeof PROTOCOL_RECORD_KEYS, list: string) =>
	(PROTOCOL_RECORD_KEYS[type] as Readonly<Record<string, string | undefined>>)[list] ?? '';
const inlineListKeys = {
	cells: listKeys('markless/state', 'cells'),
	sharedRecords: listKeys('markless/state', 'sharedRecords'),
	events: listKeys('markless/view', 'events'),
};

declare const __MARKLESS_PAGE_START__: string;
declare const __MARKLESS_PAGE_END__: string;

const withPageMarkers = (source: string) =>
	source
		.replaceAll('__MARKLESS_PAGE_START__', JSON.stringify(PROTOCOL_CONTAINER_START_COMMENT))
		.replaceAll('__MARKLESS_PAGE_END__', JSON.stringify(PROTOCOL_CONTAINER_END_COMMENT));

const servedCensusSource = () => withPageMarkers(marklessServedCensus.toString());

type InlineDebugControls = {
	record(
		element: Element,
		eventName: string,
		input: {
			readonly kind: 'inline-resumer';
			readonly source: 'ssr-inline';
			readonly hostNodeId?: string;
		},
	): void;
	activate(): void;
	delegated?(eventNames: readonly string[]): void;
};

declare const __MARKLESS_PRERENDER_DEBUG_BOOTSTRAP__:
	| ((root: Element, phase: 'ssr-inline', active: false) => InlineDebugControls)
	| undefined;

declare const __MARKLESS_INLINE_SYNC_POLICY__: boolean;
declare const __MARKLESS_INLINE_SHARED_GRAPH_POLICY__: boolean;
declare const __MARKLESS_INLINE_DEBUG__: boolean;
declare const __MARKLESS_INLINE_EXECUTION_LOG__: MarklessExecutionLogMode;
declare const __MARKLESS_INLINE_RESUME_MODULE_URL__: string | undefined;
declare const __MARKLESS_INLINE_VISIBLE_EVENT__: typeof PROTOCOL_VISIBLE_EVENT_NAME;
declare const __MARKLESS_INLINE_PATHS_ATTRIBUTE__: typeof PROTOCOL_LOCATOR_PATHS_ATTRIBUTE;
declare const __MARKLESS_INLINE_HOST_ATTRIBUTE__: typeof PROTOCOL_EVENT_HOST_ATTRIBUTE;
declare const __MARKLESS_INLINE_EXPAND__: typeof expandRecordTemplates;
declare const __MARKLESS_INLINE_KEYS__: typeof inlineListKeys;
declare const __MARKLESS_INLINE_SET_FIELD__: typeof setDataField;
type InlineServed = {
	readonly instancePaths?: ProtocolInstancePaths;
	readonly inRows?: Readonly<Record<string, ProtocolServedRecords>>;
};
declare const __MARKLESS_INLINE_POLICY_TYPE__: typeof PROTOCOL_SYNC_POLICY_TABLE_TYPE;
declare const __MARKLESS_INLINE_DEBUG_BOOTSTRAP__:
	| ((root: Element, phase: 'ssr-inline', active: false) => InlineDebugControls)
	| undefined;
declare const __MARKLESS_INLINE_DEBUG_REGISTER__:
	| ((input: {
			readonly controls: InlineDebugControls | undefined;
			readonly root: Element;
			readonly eventName: string;
	  }) => void)
	| undefined;

export type InlineResumerBuildOptions = {
	readonly debug: boolean;
	readonly debugBootstrapSource?: string;
	readonly debugRegistrationSource?: string;
	readonly executionLog: MarklessExecutionLogMode;
	readonly graphSyncPolicy: boolean;
	readonly resumeModuleUrl?: string;
	readonly sharedGraphPolicy: boolean;
	readonly syncPolicy: boolean;
	/** False for a page whose policies all stand in its marks: it serves no guard table to run. */
	readonly guardTable?: boolean;
	/** Texts to pass the boot in place of the authored ones. */
	readonly parts?: InlineResumerParts;
};

/**
 * Per boundary, per bound symbol: the parent route that answers each of that
 * symbol's own legacy graph reads. The read is keyed `node|a.b` — flattened at
 * build time so the boot looks a slot up instead of matching one, because the
 * matcher would be load-path bytes on every settled page.
 */
export type PrerenderSettleBoundMap = Record<
	string,
	Record<string, Record<string, readonly [string, ReadonlyArray<string>]>>
>;

/**
 * The precompiled prerender boots a page can ship, each still carrying the
 * unresolved event-names token. `settle` is present only when the build also
 * produced a fill plan and a settle module for this page.
 */
export type PrerenderBootArtifact = {
	readonly prerender: string;
	readonly prerenderSelfWake: string;
	readonly settle?: {
		readonly moduleUrl: string;
		readonly boot: string;
		readonly bound: PrerenderSettleBoundMap;
	};
};

export type InlineResumerSourceVariants = {
	readonly debug: boolean;
	readonly executionLog: MarklessExecutionLogMode;
	readonly event: string;
	readonly syncPolicy: string;
	/** `syncPolicy` for a page without a guard table. */
	readonly markPolicy?: string;
	readonly graphSyncPolicyOwner: string;
	readonly graphSyncPolicyConsumer: string;
	/** The census the boots are given, as it stands in them. */
	readonly census?: string;
	/** The deferred-trigger helper factory, minified; served in place of its authored text. */
	readonly defer?: string;
	/** The wake functions, minified; served in place of their authored text. */
	readonly wakes?: InlineWakeSources;
	/** The document and window relay function, minified. */
	readonly globalRelay?: string;
	/** The drag data function, minified. */
	readonly dragData?: string;
	/** The function that serves a pointer capture asked for after the pointer lifted, minified. */
	readonly lateCapture?: string;
	/** The capture of events that land before the boot, minified. */
	readonly earlyCapture?: string;
	/** What cancels such an event as its handler would, minified. */
	readonly earlyPolicy?: string;
	/** The form field capture, minified. */
	readonly fieldCapture?: string;
	readonly refilledFields?: string;
	/** The in-place POST submit check, minified. */
	readonly inPlaceCheck?: string;
	/** The in-place GET submit check, minified. */
	readonly inPlaceNavigation?: string;
	/** The browser file holding these texts, where the build emits one: a page swapped in refers to it. */
	readonly file?: string;
};

/** Function expressions the wake scripts call, plus the module loader they pass. */
export type InlineWakeSources = {
	readonly selfWake: string;
	readonly returnWake: string;
	readonly storageWake: string;
	readonly moduleLoader: string;
	/** The head script that fills in a prerendered page's saved storage() values, minified. */
	readonly storagePaint?: string;
};

export function authoredInlineWakeSources(): InlineWakeSources {
	return {
		selfWake: runInlineResumerSelfWake.toString(),
		returnWake: runInlineResumerReturnWake.toString(),
		storageWake: runInlineResumerStorageWake.toString(),
		moduleLoader: INLINE_MODULE_LOADER_SOURCE,
	};
}

type InlineView = ProtocolViewPayload;
type InlineEventRecord = InlineView['events'][number];
/**
 * What the settle boot hands the wake path for one boundary it already filled:
 * the boundary id, and a reader over the SAME settled value the fill used. The
 * wake re-derives that boundary's arm records from it, so the runtime adopts
 * the DOM the filler produced instead of re-rendering it.
 */
export type MarklessSettledArmHandoff = {
	readonly boundaryId: string;
	readonly read: (graphNodeId: string, path?: ReadonlyArray<string>) => unknown;
};

type InlineRoot = HTMLElement &
	EarlyEventRoot &
	HandlingRoot &
	OverlayInstalledRoot &
	OverlayPrimedDismissalHost & {
		__asyncResumeRuntimeStarted?: boolean;
		__marklessDelegatedDispatch?: boolean | string;
		__marklessListen?: (eventName: string) => void;
		// The resume module's import, shared by every startup script on this root: a resolved one answers in the same task.
		__mResume?: Promise<InlineResumeModule>;
		__marklessSettledArms?: Array<MarklessSettledArmHandoff>;
		__marklessEventOnlyGraph?: Map<string, unknown>;
		__marklessEventOnlyGraphInitialized?: boolean;
		__mFired?: WeakSet<Element>;
		// This page's lifetime: a navigation that keeps the container in place replaces it, and every listener of the leaving page goes quiet.
		__mL?: object;
		// The control a crossing woke this page on. A resting pointer sends no
		// second crossing, so the runtime's own preload would otherwise miss it.
		__marklessPrimedHover?: Element;
		// DOM order as the first event found it; later changes splice it rather than renumbering around them.
		__marklessCensus?: Array<Element | null>;
		// Set when that census no longer matches what the server counted; resume renumbers it.
		__marklessShifted?: number;
	};
type InlineDispatchInput = {
	readonly root: InlineRoot;
	readonly event: Event | 0;
	readonly element?: Element | EventTarget | null;
	readonly eventRecord?: InlineEventRecord | null;
	/** The host's record, as its index in the container's served `events`; the resume module reads the record. */
	readonly eventIndex?: number;
	readonly syncPolicyAlreadyApplied?: boolean;
	readonly propagationStopped?: boolean;
	readonly logOnly?: boolean;
};
type InlineResumeModule = {
	resumeContainerEvent(input: InlineDispatchInput): Promise<void> | void;
};
type InlineSyncPolicyRuntime = {
	decode?: (slot: unknown, records: ReadonlyMap<number, SerializedRecord>) => unknown;
	graph?: (root: InlineRoot) => Map<string, unknown>;
	read?: (root: InlineRoot, graphNodeId: string, path?: ReadonlyArray<string>) => unknown;
	matches?: (condition: ProtocolSyncPolicyCondition, event: Event, root: InlineRoot) => boolean;
	run?: (policy: ProtocolSyncPolicy, event: Event, root: InlineRoot) => void;
};
type SerializedRecord = {
	readonly id: number;
	readonly type: string;
	readonly fields?: ReadonlyArray<readonly [string, unknown]>;
	readonly items?: ReadonlyArray<unknown>;
	readonly entries?: ReadonlyArray<readonly [unknown, unknown]>;
	readonly values?: ReadonlyArray<unknown>;
	readonly value?: string;
	readonly source?: string;
	readonly flags?: string;
	readonly bytes?: ReadonlyArray<number>;
	readonly arrayType?: string;
	readonly buffer?: unknown;
	readonly byteOffset?: number;
	readonly byteLength?: number;
	readonly length?: number;
};

const _INLINE_EVENT_ACTIONS = {
	[PROTOCOL_EVENT_ACTION_KIND.event]: 'forward',
	[PROTOCOL_EVENT_ACTION_KIND.externalDelegate]: 'noop',
} as const satisfies Record<ProtocolEventActionKind, 'forward' | 'noop'>;

// Written into startup scripts as text: a serialized function body containing import() would carry the host's transform of it.
export const INLINE_MODULE_LOADER_SOURCE = INLINE_DEFER_LOADER_SOURCE;

/** What a boot is given as arguments. Texts of their own, so a build's boots share one copy of each. */
export type InlineResumerParts = {
	readonly moduleLoader: string;
	readonly census: string;
	/** Handles a press whose import failed. */
	readonly gone: string;
	/** Runs the page's guard table. */
	readonly guard?: string;
};

export function authoredInlineResumerParts(
	options: Pick<InlineResumerBuildOptions, 'syncPolicy' | 'guardTable' | 'graphSyncPolicy' | 'sharedGraphPolicy'>,
): InlineResumerParts {
	const constants: Record<string, string> = {
		__MARKLESS_INLINE_POLICY_TYPE__: JSON.stringify(PROTOCOL_SYNC_POLICY_TABLE_TYPE),
		__MARKLESS_INLINE_SHARED_GRAPH_POLICY__: JSON.stringify(options.sharedGraphPolicy),
		__MARKLESS_INLINE_KEYS__: JSON.stringify(inlineListKeys),
		__MARKLESS_INLINE_EXPAND__: expandRecordTemplates.toString(),
		__MARKLESS_INLINE_SET_FIELD__: `(${setDataField.toString()})`,
	};
	const guard = options.graphSyncPolicy ? createGraphGuard : createServedGuard;
	return {
		moduleLoader: INLINE_MODULE_LOADER_SOURCE,
		census: servedCensusSource(),
		gone: reloadForGoneFiles.toString(),
		guard: options.syncPolicy && options.guardTable !== false
			? guard.toString().replace(/__MARKLESS_INLINE_\w+?__/g, (name) => constants[name]!)
			: undefined,
	};
}

export function createInlineResumerSource(options: InlineResumerBuildOptions): string {
	if (options.debug && (!options.debugBootstrapSource || !options.debugRegistrationSource)) {
		throw new Error('MARKLESS_INLINE_RESUMER_DEBUG_SOURCE_REQUIRED');
	}
	const debugBootstrap = options.debug ? options.debugBootstrapSource : 'undefined';
	const debugRegistration = options.debug ? options.debugRegistrationSource : 'undefined';
	// Composed in, not runtime-gated: a `never` document must not carry the
	// logging text at all, which is what the prerender variant already does.
	const logging = options.executionLog !== 'never';
	const parts = options.parts ?? authoredInlineResumerParts(options);
	return `{
const __MARKLESS_INLINE_SYNC_POLICY__=${JSON.stringify(options.syncPolicy)};
const __MARKLESS_INLINE_DEBUG__=${JSON.stringify(options.debug)};
const __MARKLESS_INLINE_EXECUTION_LOG__=${JSON.stringify(options.executionLog)};
const __MARKLESS_INLINE_RESUME_MODULE_URL__=${JSON.stringify(options.resumeModuleUrl)};
const __MARKLESS_INLINE_VISIBLE_EVENT__=${JSON.stringify(PROTOCOL_VISIBLE_EVENT_NAME)};
const __MARKLESS_INLINE_PATHS_ATTRIBUTE__=${JSON.stringify(PROTOCOL_LOCATOR_PATHS_ATTRIBUTE)};
const __MARKLESS_INLINE_HOST_ATTRIBUTE__=${JSON.stringify(PROTOCOL_EVENT_HOST_ATTRIBUTE)};
const __MARKLESS_INLINE_EXPAND__=${options.debug ? expandRecordTemplates.toString() : 'undefined'};
const __MARKLESS_INLINE_KEYS__=${options.debug ? JSON.stringify(inlineListKeys) : 'undefined'};
const __MARKLESS_INLINE_DEBUG_BOOTSTRAP__=${debugBootstrap};
const __MARKLESS_INLINE_DEBUG_REGISTER__=${debugRegistration};
${logging ? `(${runGeneralInlineLogSummary.toString()})(${JSON.stringify(options.executionLog)});\n` : ''}(${runInlineResumer.toString()})(${parts.moduleLoader},${INLINE_RESUMER_PAGE_TOKEN},${parts.census},${parts.gone}${parts.guard ? `,${parts.guard}` : ''});
}`;
}

/**
 * The page facts the classic boot reads before any event: the event names it
 * listens for, the names nested records (rows, arms) use, and a flag set
 * (`INLINE_PAGE_FORWARDS_UNKNOWN`, `INLINE_PAGE_SCOPED`).
 */
export type InlineResumerPage = readonly [
	eventNames: ReadonlyArray<string>,
	nestedEventNames: ReadonlyArray<string>,
	flags: number,
];
/** A press no host claims may still need the runtime: rows built from components, escalating branches. */
export const INLINE_PAGE_FORWARDS_UNKNOWN = 1;
/** The page has branches or async boundaries, so a link click can land in an arm. */
export const INLINE_PAGE_SCOPED = 2;

export { INLINE_RESUMER_PAGE_TOKEN };

const PRESS_EVENT_NAMES = ['click', 'pointerdown', 'pointerup'];
const FOCUS_WAKE_EVENT_NAMES = [
	'keydown',
	'keyup',
	'keypress',
	'beforeinput',
	'input',
	...PRESS_EVENT_NAMES,
];
// Which wakes the boot listens for follows from the page's event names, so the server works it out: focus, hover, focus over nested records.
const INLINE_PAGE_WAKES_ON_FOCUS = 4;
const INLINE_PAGE_WAKES_ON_HOVER = 8;
const INLINE_PAGE_NESTED_FOCUS = 16;

/** `syncPolicy`: whether the boot can cancel an event, so a form's submit wakes it too. */
export function renderInlineResumerPageSource(
	source: string,
	[eventNames, nestedEventNames, flags]: InlineResumerPage,
	syncPolicy = true,
): string {
	if (!source.includes(INLINE_RESUMER_PAGE_TOKEN))
		throw new Error('MARKLESS_INLINE_RESUMER_PAGE_TOKEN_MISSING');
	const submits = syncPolicy && eventNames.includes('submit');
	const listens = (names: ReadonlyArray<string>) => names.some((name) => eventNames.includes(name));
	const wakes =
		(submits || listens(FOCUS_WAKE_EVENT_NAMES) ? INLINE_PAGE_WAKES_ON_FOCUS : 0) |
		(submits || listens(PRESS_EVENT_NAMES) ? INLINE_PAGE_WAKES_ON_HOVER : 0) |
		(FOCUS_WAKE_EVENT_NAMES.some((name) => nestedEventNames.includes(name)) ? INLINE_PAGE_NESTED_FOCUS : 0);
	return source.replace(INLINE_RESUMER_PAGE_TOKEN, JSON.stringify([eventNames, nestedEventNames, flags | wakes]));
}

export function createInlineResumerDebugRegistrationSource(): string {
	return `(${registerInlineResumerDebug.toString()})`;
}

const selfWakeCall = (resumeModuleUrl: string | undefined, wakes: InlineWakeSources) =>
	`(${wakes.selfWake})(${JSON.stringify(resumeModuleUrl)},${wakes.moduleLoader},${inlineDeferSource()})`;

export function createInlineResumerSelfWakeSource(
	resumeModuleUrl: string | undefined,
	wakes: InlineWakeSources = authoredInlineWakeSources(),
): string {
	return `;${selfWakeCall(resumeModuleUrl, wakes)};`;
}

// Appended to a page whose async values the browser can re-ask: shown again as it was left, it wakes at idle and re-asks them.
export function createInlineResumerReturnWakeSource(
	resumeModuleUrl: string | undefined,
	reaskProperty: string,
	wakes: InlineWakeSources = authoredInlineWakeSources(),
): string {
	return `;(${wakes.returnWake})(${JSON.stringify(reaskProperty)},${JSON.stringify(resumeModuleUrl)},${wakes.moduleLoader});`;
}

// Appended only to a page that renders storage() cells: starts the runtime at idle when a saved value differs from
// the rendered one, and on a change another tab makes to a key it follows. `cellsJson` is script-safe JSON.
export function createInlineResumerStorageWakeSource(
	resumeModuleUrl: string | undefined,
	slotSymbolKey: string,
	cellsJson: string,
	wakes: InlineWakeSources = authoredInlineWakeSources(),
	comparesRendered = true,
	paintedProperty?: string,
): string {
	return `;(${wakes.storageWake})(${JSON.stringify(slotSymbolKey)},${cellsJson},${JSON.stringify(resumeModuleUrl)},${wakes.moduleLoader}${comparesRendered ? `,${inlineDeferSource()}${paintedProperty ? `,${JSON.stringify(paintedProperty)}` : ''}` : ''});`;
}

// The window property holding the in-place submit check, written only by pages with a form the runtime sends in place.
export const IN_PLACE_CHECK = '__mInPlace';

/** The in-place submit check, emitted once per page that has a form the runtime sends in place. */
export function createInlineInPlaceCheckSource(check = inPlaceSubmission.toString()): string {
	return `;self.${IN_PLACE_CHECK}||=${check};`;
}

/** The GET submit check, emitted once per page that has a form whose GET submits the runtime follows as a link. */
export function createInlineInPlaceNavigationSource(
	check = inPlaceNavigation.toString(),
): string {
	return `;self.${IN_PLACE_NAVIGATION}||=${check};`;
}

// Appended only to a page whose state declares an app-scoped shared() definition: the
// container joins the document's dormant list, so another container's write can wake it.
export function createInlineResumerSharedWakeSource(
	instancesProperty: string,
	instancesVersion: number,
	containerAttribute: string,
): string {
	return `;((document[${JSON.stringify(instancesProperty)}]||={version:${instancesVersion},instances:{}}).dormant||=[]).push(document.currentScript.closest(${JSON.stringify(`[${containerAttribute}]`)}));`;
}

function runInlineResumerStorageWake(
	slotSymbolKey: string,
	cells: ReadonlyArray<readonly [slotKey: string, rendered: string | null, key: string]>,
	fallbackResumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<InlineResumeModule>,
	// Absent on a page that wakes itself anyway, which carries no rendered values to compare.
	defer?: MarklessDefer,
	// Set when the head script may have painted the saved values in, which then needs no correction.
	paintedProperty?: string,
): void {
	const slot = (globalThis as Record<symbol, Record<string, unknown> | undefined>)[
		Symbol.for(slotSymbolKey)
	];
	const script = document.currentScript as HTMLScriptElement | null;
	const root = script?.closest<InlineRoot>('[data-async-container]');
	const resumeModuleUrl =
		script?.getAttribute?.('data-markless-resume-module') ?? fallbackResumeModuleUrl;
	if (!slot || !root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	// The runtime renders from the slot. A preload may already hold the module without having started it.
	const start = () => {
		if (root.__asyncResumeRuntimeStarted || root.__mL !== life) return;
		root.__marklessDelegatedDispatch = true;
		void (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		})).then((module) => root.__mL === life && module.resumeContainerEvent({ root, event: 0 }));
	};
	// A saved value other than the rendered one starts the runtime once the page has loaded and is idle.
	if (
		!(paintedProperty && (script as typeof script & Record<string, unknown>)[paintedProperty]) &&
		cells.some(([key, value]) => value !== null && Object.hasOwn(slot, key) && slot[key] !== value)
	)
		defer?.idle(root, start);
	// What this container last saw, apart from the slot every container on the page shares.
	const seen = cells.map(([key]) => slot[key]);
	const shown = () => {
		if (document.hidden) return;
		document.removeEventListener('visibilitychange', shown);
		start();
	};
	// Another tab saved one of these keys: read it back into the slot and, once visible, start now rather than at idle.
	// Kept for the page's life: some entries mark the runtime started before its storage plane listens.
	const changed = (event: Event) => {
		if (root.__mL !== life) {
			removeEventListener('storage', changed);
			removeEventListener('pageshow', changed);
			return;
		}
		const key = (event as StorageEvent).key;
		if (event.type === 'pageshow' && !(event as PageTransitionEvent).persisted) return;
		// The user is typing: take every key once focus leaves the field, as a running page does.
		if (document.hasFocus() && document.activeElement?.matches(':read-write'))
			return document.addEventListener('focusout', changed, { once: true });
		let moved = false;
		for (const [index, [slotKey, , cellKey]] of cells.entries()) {
			if (key != null && key !== cellKey) continue;
			let value: string | null = null;
			try {
				value = localStorage.getItem(cellKey);
			} catch {}
			if (value === null || seen[index] === value) continue;
			seen[index] = slot[slotKey] = value;
			moved = true;
		}
		if (!moved) return;
		if (document.hidden) document.addEventListener('visibilitychange', shown);
		else start();
	};
	addEventListener('storage', changed);
	addEventListener('pageshow', changed);
}

/**
 * The Escape primer, appended only to a page whose served HTML carries an
 * `overlay` mark.
 *
 * Appended rather than composed into the resumer body for the same reason the
 * self-wake is: the body is serialized whole, so a flag inside it would put the
 * text on every page in the world to serve the few that elevate anything. A page
 * with no mark ships a byte-identical resumer.
 */
export function createInlineResumerOverlayPrimerSource(
	resumeModuleUrl: string | undefined,
): string {
	return `;(${withPageMarkers(runInlineResumerOverlayPrimer.toString())})(${JSON.stringify(resumeModuleUrl)},${INLINE_MODULE_LOADER_SOURCE});`;
}

// The page's event names vary, so a precompiled boot cannot bake them in. The
// compiled source leaves this identifier unresolved and the emitter substitutes
// the page's names; the bundler's compile step fails closed if a minifier ever
// folded it away. Owned here because both producers of the boot source live in
// this module.
export const PRERENDER_INLINE_EVENT_NAMES_TOKEN = '__MARKLESS_PRERENDER_EVENT_NAMES__';

export function renderPrerenderInlineResumerSource(
	compiled: string,
	eventNames: ReadonlyArray<string>,
): string {
	return compiled.replace(PRERENDER_INLINE_EVENT_NAMES_TOKEN, JSON.stringify(eventNames));
}

// Prerendered CSR already carries its rendered DOM, while its resume records
// stay in demand-loaded chunks. Delegate only the compiler-known event names;
// the demanded resume module derives records and performs exact target matching.
export function createPrerenderInlineResumerSource(
	eventNames: ReadonlyArray<string>,
	resumeModuleUrl: string | undefined,
	options?: {
		readonly debug?: { readonly bootstrapSource: string };
		readonly executionLog?: MarklessExecutionLogMode;
	},
): string {
	const plain = `(${runPrerenderInlineResumer.toString()})(${JSON.stringify(eventNames)},${JSON.stringify(resumeModuleUrl)},u=>import(u),${servedCensusSource()},${JSON.stringify(PROTOCOL_LOCATOR_PATHS_ATTRIBUTE)});`;
	const logging = options?.executionLog !== undefined && options.executionLog !== 'never';
	if (!options?.debug && !logging) return plain;
	return `{
${options?.debug ? `const __MARKLESS_PRERENDER_DEBUG_BOOTSTRAP__=${options.debug.bootstrapSource};\n(${runPrerenderInlineResumerDebugSetup.toString()})(${JSON.stringify(eventNames)});` : ''}
${logging ? `(${runPrerenderInlineResumerLogSummary.toString()})(${JSON.stringify(options.executionLog)});` : ''}
${plain}
}`;
}

// The settle boot: emitted only for a prerendered page that ships a fill plan
// AND a settle module. It replaces the self-wake boot — nothing on this path
// imports the resume module, so the runtime stays unloaded until a gesture.
export function createPrerenderSettleInlineResumerSource(
	eventNames: ReadonlyArray<string>,
	resumeModuleUrl: string | undefined,
): string {
	return `(${runPrerenderSettleBoot.toString()})(${JSON.stringify(eventNames)},${JSON.stringify(resumeModuleUrl)},u=>import(u),${servedCensusSource()},${JSON.stringify(PROTOCOL_LOCATOR_PATHS_ATTRIBUTE)});`;
}

type SettlePlanDocument = {
	readonly boundaries: ReadonlyArray<{
		readonly id: string;
		readonly node: string;
		readonly key?: unknown;
		readonly version?: number;
	}>;
	readonly bound?: PrerenderSettleBoundMap;
	readonly initial?: Record<string, unknown>;
};

type SettleModule = {
	// The DOM filler, the boundary runners by graph node, and the derive symbols
	// by bound-symbol id. Data and import targets only: the module has no logic.
	readonly f: (input: unknown) => void;
	readonly r: Record<string, (input: { readonly key: unknown }) => Promise<unknown>>;
	readonly d: Record<string, (input: unknown) => unknown>;
};

function runPrerenderSettleBoot(
	eventNames: ReadonlyArray<string>,
	fallbackResumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<InlineResumeModule & SettleModule>,
	census: typeof marklessServedCensus,
	pathsAttribute: string,
): void {
	const currentScript = document.currentScript as HTMLScriptElement | null;
	const root = currentScript?.closest<InlineRoot>('[data-async-container]');
	const resumeModuleUrl =
		currentScript?.getAttribute?.('data-markless-resume-module') ?? fallbackResumeModuleUrl;
	if (!root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	const settleModuleUrl = currentScript?.getAttribute?.('data-markless-settle-module');
	const planScript = root.querySelector('script[type="markless/fill-plan"]');
	const filled: Array<readonly [Node, Node]> = [];
	let replayed = false;
	// Resolves when this page's arms are filled (or the fallback has taken the
	// boundary). Gestures queue behind it, so the runtime a gesture boots always
	// sees a settled arm it can adopt.
	let ready: Promise<unknown> = Promise.resolve();
	// Safety net for a pre-boot gesture on a filled arm. The wake normally adopts
	// the filled arm and matches the event directly; if it cannot (the settle
	// kernel refuses that arm, so the runtime re-renders it instead), the event
	// would be dropped. Re-deliver it once, on the element that took the
	// target's place, so a click landing before the runtime is never lost.
	const replay = (target: Element) => {
		if (replayed) return;
		if (
			!filled.some(
				(range) =>
					!!(range[0].compareDocumentPosition(target) & 4) &&
					!!(range[1].compareDocumentPosition(target) & 2),
			)
		)
			return;
		replayed = true;
		const elements = root.getElementsByTagName('*');
		// HTMLCollection is array-like, not an Array; borrowing indexOf avoids a copy.
		const index = ([] as Element[]).indexOf.call(elements, target);
		const observer = new MutationObserver(() => {
			const next = elements[index];
			if (!next || next === target) return;
			observer.disconnect();
			(next as HTMLElement).click();
		});
		observer.observe(root, { childList: true, subtree: true });
	};
	// Same one-promise rule as the classic resumer's `forward`: reusing this
	// root's import promise is what keeps queued gestures arriving FIFO.
	let loaded: Promise<InlineResumeModule & SettleModule> | undefined;
	const resume = (
		input: InlineDispatchInput | { readonly root: InlineRoot; readonly event: 0 },
	) =>
		(loaded ||= loadModule(resumeModuleUrl)).then(
			(module) => root.__mL === life && module.resumeContainerEvent(input as never),
		);
	const dispatch = (event: Event): unknown => {
		if (root.__mL !== life) return root.removeEventListener(event.type, dispatch, true);
		root.__marklessDelegatedDispatch = true;
		if (!root.__marklessCensus) census(root, pathsAttribute);
		replay(event.target as Element);
		// Queued, not dropped: a gesture arriving before the arm settles
		// waits for the fill. Dispatching it first would boot a runtime whose
		// records still describe @pending — and whichever trigger group
		// covered the gesture would leave the boundary unowned.
		const handling = (root.__mH ||= new Map());
		let settle: (() => void) | undefined;
		// A followed link is the navigation itself: it holds none back.
		if (!(event.target as Element).closest?.('a[href]'))
			handling.set(event, [
				new Promise<void>((resolve) => (settle = () => (resolve(), handling.delete(event)))),
				settle!,
			]);
		return ready
			.then(() => resume({ root, event, element: event.target, eventRecord: null }))
			.finally(settle);
	};
	eventNames.map(
		(root.__marklessListen = (eventName) => root.addEventListener(eventName, dispatch, true)),
	);
	// Only the failure paths reach the runtime without a gesture: no plan, no
	// settle module, a rejected runner, or a filler that refused to place a hole.
	const wake = () => {
		if (root.__marklessDelegatedDispatch || root.__mL !== life) return;
		root.__marklessDelegatedDispatch = true;
		resume({ root, event: 0 });
	};
	const plan = (
		planScript && settleModuleUrl ? JSON.parse(planScript.textContent || 'null') : null
	) as SettlePlanDocument | null;
	if (!plan) {
		wake();
		return;
	}
	ready = loadModule(settleModuleUrl!)
		.then(async (settle) => {
			const comments: Record<string, Node> = {};
			const walker = document.createTreeWalker(root, 128);
			for (let node = walker.nextNode(); node; node = walker.nextNode())
				comments[(node as Comment).data] = node;
			for (const boundary of plan.boundaries) {
				const value = await settle.r[boundary.node]!({ key: boundary.key ?? null });
				// A gesture already landed: its own state change (a weight bump, say)
				// is newer than anything this fill could place, so hand the boundary
				// to the runtime and let it render the arm from the live graph. The
				// event-less wake is what owns a boundary — the trigger group the
				// gesture matched does not.
				if (root.__mL !== life) return;
				if (root.__marklessDelegatedDispatch) return resume({ root, event: 0 });
				const anchors = [
					comments[`markless:async:${boundary.id}`]!,
					comments[`/markless:async:${boundary.id}`]!,
				] as const;
				const read = (node: string, path: ReadonlyArray<string>) => {
					let current: unknown = node === boundary.node ? value : plan.initial?.[node];
					for (const key of path)
						current =
							current == null ? undefined : (current as Record<string, unknown>)[key];
					return current;
				};
				const template = (kind: string) =>
					root.querySelector(`template[m\\:${kind}="${boundary.id}"]`);
				settle.f({
					plan: boundary,
					templates: {
						arm: template('arm'),
						row: template('row'),
						empty: template('empty'),
					},
					value,
					anchors,
					read,
					// The plan names a compiled derive symbol; the descriptor answers
					// that symbol's own legacy graph reads with this page's routes.
					// Nothing here evaluates an expression.
					derive: (symbolId: string) => {
						const slots = plan.bound![boundary.id]![symbolId]!;
						return settle.d[symbolId]!({
							graph: {
								read: (node: string, path: ReadonlyArray<string> = []) => {
									const slot = slots[`${node}|${path.join('.')}`];
									if (!slot) throw new Error('MARKLESS_SETTLE_SLOT_UNKNOWN');
									return read(slot[0], slot[1]);
								},
							},
						});
					},
				});
				filled.push(anchors);
				// The wake reads the boundary's own node with an empty path to get a
				// SNAPSHOT (that is the graph's shape for an async computed); every
				// other read is a plain value walk.
				(root.__marklessSettledArms ??= []).push({
					boundaryId: boundary.id,
					read: (node, path) =>
						node === boundary.node && !path?.length
							? {
									status: 'fulfilled',
									version: boundary.version ?? 1,
									key: boundary.key ?? null,
									value,
								}
							: read(node, path ?? []),
				});
			}
		})
		// The fallback owns the boundary from here: nothing else on this page
		// will settle it, so this wake runs even after a gesture set the flag.
		.catch(() => resume({ root, event: 0 }));
}

// Log builds only, composed into both inline boots: the empty-delta page
// executes nothing at load, so the truthful summary and byte mirrors are
// written inline. Never mode composes it out, so it costs a `never` page zero.
type MarklessInlineLedger = {
	unit: string;
	load: { app: number; framework: number; instrument: number; inline: number; modules: string[] };
	total: { app: number; framework: number; instrument: number; inline: number };
	turns: Array<{
		kind: string;
		label?: string;
		delta: { app: number; framework: number; instrument: number };
		modules: string[];
	}>;
	incomplete: null | { reason: string; ids: string[] };
	loadClosed?: boolean;
	// The load figure the console last showed; the instrument, which alone knows module sizes, prints a new one only when it differs.
	printedLoad?: number;
};

// These bodies are serialized with Function.prototype.toString and inlined into
// the document, so every one of them has to carry its own ledger arithmetic: a
// module-scope helper would not survive the trip.
function runPrerenderInlineResumerLogSummary(mode: 'always' | 'auto'): void {
	const shouldLog = (() => {
		if (mode === 'always') return true;
		const currentLocation = location;
		if (
			/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|$)/.test(currentLocation.origin) ||
			new URLSearchParams(currentLocation.search).has('markless-log')
		)
			return true;
		try {
			return localStorage.getItem('marklessLog') === '1';
		} catch {
			return false;
		}
	})();
	if (!shouldLog) return;
	const globalScope = globalThis as typeof globalThis & {
		__mxLog?: Set<string>;
		__marklessExecutionLedger?: MarklessInlineLedger;
	};
	// The one figure an inline script can back without a size map: its own
	// shipped bytes — which for an SSR page is 100% of the JS executed at load.
	const ledger = (globalScope.__marklessExecutionLedger ||= {
		unit: 'chunk-raw-bytes',
		load: { app: 0, framework: 0, instrument: 0, inline: 0, modules: [] },
		total: { app: 0, framework: 0, instrument: 0, inline: 0 },
		turns: [],
		incomplete: null,
	});
	const ownBytes = (document.currentScript as HTMLScriptElement | null)?.textContent?.length ?? 0;
	ledger.total.inline += ownBytes;
	if (!ledger.loadClosed) ledger.load.inline += ownBytes;
	// Load ends at the first user gesture, and an inline document script is the
	// only observer early enough to see it. A module-scope helper cannot be used:
	// these bodies are serialized with toString and would lose the reference.
	for (const type of ['pointerdown', 'touchstart', 'keydown'])
		addEventListener(
			type,
			(event) => {
				if (event.isTrusted) ledger.loadClosed = true;
			},
			{ capture: true, passive: true },
		);
	ledger.turns.push({
		kind: 'resume',
		delta: { app: 0, framework: 0, instrument: 0 },
		modules: [],
	});
	const executed = [...(globalScope.__mxLog ||= new Set())];
	const preloaded = document.querySelectorAll('link[rel=modulepreload]').length;
	const loadBytes = ledger.load.app + ledger.load.framework + ledger.load.inline;
	const totalBytes = ledger.total.app + ledger.total.framework + ledger.total.inline;
	// Zero executed modules is the honest whole story for a resumed SSR page, so
	// that arm keeps its exact sentence and its exact zero mirrors; anything else
	// has to come from the ledger, which is the only thing that can back it.
	const summary =
		executed.length === 0
			? `markless: resumed — 0.0 KB app executed, ${preloaded} modules preloaded (0 app executed) · 0.0 KB instrument`
			: `markless: ${(loadBytes / 1024).toFixed(1)} KB executed at load · total ${(totalBytes / 1024).toFixed(1)} KB · ${executed.length} modules pending sizes`;
	if (!executed.length)
		console.log(
			`markless: page loaded · ${((ledger.printedLoad = loadBytes) / 1024).toFixed(1)} KB executed at load (inline only)`,
		);
	const documentElement = document.documentElement;
	if (documentElement) {
		documentElement.setAttribute('data-markless-log-summary', summary);
		documentElement.setAttribute('data-markless-log-inline-bytes', String(ledger.total.inline));
		documentElement.setAttribute('data-markless-log-load-bytes', String(loadBytes));
		if (executed.length === 0) {
			documentElement.setAttribute('data-markless-log-app-bytes', '0');
			documentElement.setAttribute('data-markless-log-instrument-bytes', '0');
		} else {
			documentElement.removeAttribute('data-markless-log-app-bytes');
		}
	}
}

// The general resumer's copy of the same summary. It was inline in
// runInlineResumer and gated on a baked-in const, which shipped its text into
// `never` documents; composed in here, a consumer page carries none of it.
function runGeneralInlineLogSummary(mode: 'always' | 'auto'): void {
	const shouldLog = (() => {
		if (mode === 'always') return true;
		const currentLocation = location;
		if (
			/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|$)/.test(currentLocation.origin) ||
			new URLSearchParams(currentLocation.search).has('markless-log')
		)
			return true;
		try {
			return localStorage.getItem('marklessLog') === '1';
		} catch {
			return false;
		}
	})();
	if (!shouldLog) return;
	const currentDocument = document;
	const currentScript = currentDocument.currentScript as HTMLScriptElement | null;
	const globalScope = globalThis as typeof globalThis & {
		__mxLog?: Set<string>;
		__marklessExecutionLedger?: MarklessInlineLedger;
	};
	const executionLog = (globalScope.__mxLog ||= new Set());
	// Same ledger, same one figure this script can back: its own bytes.
	const ledger = (globalScope.__marklessExecutionLedger ||= {
		unit: 'chunk-raw-bytes',
		load: { app: 0, framework: 0, instrument: 0, inline: 0, modules: [] },
		total: { app: 0, framework: 0, instrument: 0, inline: 0 },
		turns: [],
		incomplete: null,
	});
	const ownBytes = currentScript?.textContent?.length ?? 0;
	ledger.total.inline += ownBytes;
	if (!ledger.loadClosed) ledger.load.inline += ownBytes;
	// Load ends at the first user gesture, and an inline document script is the
	// only observer early enough to see it. A module-scope helper cannot be used:
	// these bodies are serialized with toString and would lose the reference.
	for (const type of ['pointerdown', 'touchstart', 'keydown'])
		addEventListener(
			type,
			(event) => {
				if (event.isTrusted) ledger.loadClosed = true;
			},
			{ capture: true, passive: true },
		);
	ledger.turns.push({
		kind: 'resume',
		delta: { app: 0, framework: 0, instrument: 0 },
		modules: [],
	});
	const executed = [...executionLog];
	const preloaded = currentDocument.querySelectorAll('link[rel=modulepreload]').length;
	const loadBytes = ledger.load.app + ledger.load.framework + ledger.load.inline;
	const totalBytes = ledger.total.app + ledger.total.framework + ledger.total.inline;
	const summary =
		executed.length === 0
			? `markless: resumed — 0.0 KB app executed, ${preloaded} modules preloaded (0 app executed) · 0.0 KB instrument`
			: `markless: ${(loadBytes / 1024).toFixed(1)} KB executed at load · total ${(totalBytes / 1024).toFixed(1)} KB · ${executed.length} modules pending sizes`;
	if (!executed.length)
		console.log(
			`markless: page loaded · ${((ledger.printedLoad = loadBytes) / 1024).toFixed(1)} KB executed at load (inline only)`,
		);
	const documentElement = currentDocument.documentElement;
	if (documentElement) {
		documentElement.setAttribute('data-markless-log-summary', summary);
		documentElement.setAttribute('data-markless-log-inline-bytes', String(ledger.total.inline));
		documentElement.setAttribute('data-markless-log-load-bytes', String(loadBytes));
		if (executed.length === 0) {
			documentElement.setAttribute('data-markless-log-app-bytes', '0');
			documentElement.setAttribute('data-markless-log-instrument-bytes', '0');
		} else {
			documentElement.removeAttribute('data-markless-log-app-bytes');
			documentElement.removeAttribute('data-markless-log-instrument-bytes');
		}
	}
}

// Flagged builds only: publish the debug channel and register the delegated
// event names so explainInteraction answers before per-element records exist.
function runPrerenderInlineResumerDebugSetup(eventNames: ReadonlyArray<string>): void {
	const currentScript = document.currentScript as HTMLScriptElement | null;
	const root = currentScript?.closest('[data-async-container]');
	if (!root) return;
	try {
		const controls = __MARKLESS_PRERENDER_DEBUG_BOOTSTRAP__?.(root, 'ssr-inline', false);
		controls?.delegated?.(eventNames);
		controls?.activate();
	} catch {}
}

function runPrerenderInlineResumer(
	eventNames: ReadonlyArray<string>,
	fallbackResumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<InlineResumeModule>,
	census: typeof marklessServedCensus,
	pathsAttribute: string,
): void {
	const currentScript = document.currentScript as HTMLScriptElement | null;
	const root = currentScript?.closest<InlineRoot>('[data-async-container]');
	const resumeModuleUrl =
		currentScript?.getAttribute?.('data-markless-resume-module') ?? fallbackResumeModuleUrl;
	if (!root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	// One import promise for this root, not one per event: same FIFO rule the
	// classic resumer's `forward` follows.
	let loaded: Promise<InlineResumeModule> | undefined;
	const dispatch = (event: Event): unknown => {
		if (root.__mL !== life) return root.removeEventListener(event.type, dispatch, true);
		root.__marklessDelegatedDispatch = true;
		if (!root.__marklessCensus) census(root, pathsAttribute);
		const handling = (root.__mH ||= new Map());
		let settle: (() => void) | undefined;
		// A followed link is the navigation itself: it holds none back.
		if (!(event.target as Element).closest?.('a[href]'))
			handling.set(event, [
				new Promise<void>((resolve) => (settle = () => (resolve(), handling.delete(event)))),
				settle!,
			]);
		return (loaded ||= loadModule(resumeModuleUrl))
			.then(
				(module) =>
					root.__mL === life &&
					module.resumeContainerEvent({
						root,
						event,
						element: event.target,
						eventRecord: null,
					}),
			)
			.finally(settle);
	};
	eventNames.map(
		(root.__marklessListen = (eventName) => root.addEventListener(eventName, dispatch, true)),
	);
}

// Serialized only into documents whose payload has an unsettled async runner.
// Keeping this outside runInlineResumer leaves event-only documents on the
// smaller interaction-triggered bootstrap.
function runInlineResumerSelfWake(
	fallbackResumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<InlineResumeModule>,
	defer: MarklessDefer,
): void {
	const currentScript = document.currentScript as HTMLScriptElement | null;
	const root = currentScript?.closest<InlineRoot>('[data-async-container]');
	const resumeModuleUrl =
		currentScript?.getAttribute?.('data-markless-resume-module') ?? fallbackResumeModuleUrl;
	if (!root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	defer.idle(root, async () => {
		if (root.__asyncResumeRuntimeStarted || root.__mL !== life) return;
		root.__marklessDelegatedDispatch = true;
		const module = await (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		}));
		if (root.__mL === life) await module.resumeContainerEvent({ root, event: 0 });
	});
}

// Shown again as it was left: the router marks the page before this runs; a back-forward cache restore or an HTTP cache replay arrives as `pageshow`.
function runInlineResumerReturnWake(
	reaskProperty: string,
	resumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<InlineResumeModule>,
): void {
	const root = (document.currentScript as HTMLScriptElement | null)?.closest<
		InlineRoot & Record<string, unknown>
	>('[data-async-container]');
	if (!root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	// A streamed page installed the deferred-trigger helper, which also waits for its arms to land.
	const idle =
		(globalThis as { __mDefer?: MarklessDefer }).__mDefer?.idle ??
		((_: Element, run: () => void) => (globalThis.requestIdleCallback ?? setTimeout)(run));
	const wake = () =>
		idle(root, async () => {
			// A runtime that wired since re-asked as it did; the router leaves the started mark of the page it replaced.
			if (typeof root[reaskProperty] === 'function' || root.__mL !== life) return;
			root.__marklessDelegatedDispatch = true;
			const module = await (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
				throw ((root.__mResume = undefined), error);
			}));
			if (root.__mL === life) await module.resumeContainerEvent({ root, event: 0 });
		});
	if (root[reaskProperty] === true) wake();
	const shown = (event: PageTransitionEvent) => {
		if (root.__mL !== life || !root.isConnected) return removeEventListener('pageshow', shown);
		const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
		const replayed = !event.persisted && entry?.type === 'back_forward' && entry.transferSize === 0;
		const reask = root[reaskProperty];
		// A wired runtime re-asks a restore on its own listener.
		if (typeof reask === 'function') {
			if (replayed) reask();
		} else if (event.persisted || replayed) {
			root[reaskProperty] = true;
			wake();
		}
	};
	addEventListener('pageshow', shown);
}

// Retain Escape until installation; defer the wake so authored dispatch (`true`, never a visible forward) can claim it.
function runInlineResumerOverlayPrimer(
	fallbackResumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<InlineResumeModule>,
): void {
	const currentScript = document.currentScript as HTMLScriptElement | null;
	const root = currentScript?.closest<InlineRoot>('[data-async-container]');
	const resumeModuleUrl =
		currentScript?.getAttribute?.('data-markless-resume-module') ?? fallbackResumeModuleUrl;
	if (!root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	const prime = (event: Event) => {
		if (root.__marklessOverlayInstalled || root.__mL !== life) {
			removeEventListener('keydown', prime, true);
			removeEventListener('pointerdown', prime, true);
			return;
		}
		if (!root.querySelector('[overlay]:not([hidden])')) return;
		if ((event as KeyboardEvent).key === 'Escape')
			root.__marklessOverlayPrimedDismissal = 'escape';
		if (root.__marklessDelegatedDispatch === true) return;
		if (!root.__marklessCensus) {
			const census: Element[] = [root];
			const walker = document.createTreeWalker(root, 129);
			for (let next = walker.nextNode(); next; next = walker.nextNode())
				if (next.nodeType !== 8) census.push(next as Element);
				else if ((next as Comment).data === __MARKLESS_PAGE_START__) census.length = 1;
				else if ((next as Comment).data === __MARKLESS_PAGE_END__) break;
			root.__marklessCensus = census;
		}
		setTimeout(() => {
			if (root.__marklessDelegatedDispatch === true || root.__mL !== life) return;
			root.__marklessDelegatedDispatch = true;
			loadModule(resumeModuleUrl).then(
				(module) => root.__mL === life && module.resumeContainerEvent({ root, event: 0 }),
			);
		});
	};
	addEventListener('keydown', prime, true);
	addEventListener('pointerdown', prime, true);
}

function registerInlineResumerDebug(input: {
	readonly controls: InlineDebugControls | undefined;
	readonly root: Element;
	readonly eventName: string;
}): void {
	if (!input.controls || input.eventName === __MARKLESS_INLINE_VISIBLE_EVENT__) return;
	let events: InlineView['events'] = [];
	try {
		const view = JSON.parse(
			input.root.querySelector('script[type="markless/view"]')?.textContent || 'null',
		) as (InlineView & InlineServed) | null;
		const rows = __MARKLESS_INLINE_EXPAND__(
			view?.inRows?.events ?? [],
			__MARKLESS_INLINE_KEYS__.events,
			view?.instancePaths,
		);
		let at = 0;
		events = (view?.events ?? []).map((record) => record ?? rows[at++]) as InlineView['events'];
	} catch {}
	for (const element of input.root.querySelectorAll(
		`[${CSS.escape(__MARKLESS_INLINE_HOST_ATTRIBUTE__)}]`,
	)) {
		for (const entry of element.getAttribute(__MARKLESS_INLINE_HOST_ATTRIBUTE__)!.split(';')) {
			const [name, ref] = entry.split('!')[0]!.split(':');
			const record = name === input.eventName && ref ? events[Number(ref)] : undefined;
			if (!record) continue;
			try {
				input.controls.record(element, input.eventName, {
					kind: 'inline-resumer',
					source: 'ssr-inline',
					hostNodeId: record.hostNodeId,
				});
			} catch {}
		}
	}
}

/** Runs a row of the page's guard table: the third argument of a boot whose page serves one. */
type InlineGuard = (root: InlineRoot) => (row: number, event: Event) => void;

// Serialized like the boot, but a text of its own: a page that serves no guard table carries neither guard.
function createServedGuard(root: InlineRoot): ReturnType<InlineGuard> {
	const matches = (condition: ProtocolSyncPolicyCondition, event: Event): boolean => {
		if (condition.type === 'and')
			return condition.conditions.every((item) => matches(item, event));
		if (condition.type === 'or')
			return condition.conditions.some((item) => matches(item, event));
		if (condition.type === 'not') return !matches(condition.condition, event);
		if (condition.type === 'constant-truthy') return !!condition.value;
		return (
			condition.type === 'event-equals' &&
			(event as Event & Record<string, unknown>)[condition.field] === condition.value
		);
	};
	let table: ReadonlyArray<ProtocolSyncPolicy> | undefined;
	return (row, event) => {
		table ||= JSON.parse(
			root.querySelector(`script[type="${__MARKLESS_INLINE_POLICY_TYPE__}"]`)?.textContent ||
				'[]',
		) as ReadonlyArray<ProtocolSyncPolicy>;
		const policy = table[row];
		if (!policy) return;
		for (const branch of 'branches' in policy ? policy.branches : [policy]) {
			if (!matches(branch.when, event)) continue;
			for (const action of branch.actions) {
				if (action === 'preventDefault') event.preventDefault?.();
				if (action === 'stopPropagation') event.stopPropagation?.();
			}
		}
	};
}

function createGraphGuard(root: InlineRoot): ReturnType<InlineGuard> {
	const globalScope = globalThis as typeof globalThis & {
		__marklessInlineSyncPolicy?: InlineSyncPolicyRuntime;
	};
	const expand = __MARKLESS_INLINE_EXPAND__;
	if (__MARKLESS_INLINE_SHARED_GRAPH_POLICY__) {
		const shared = (globalScope.__marklessInlineSyncPolicy ||= {});
		shared.decode ||= (slot, records) => {
			if (slot === null || typeof slot !== 'object') return slot;
			if ('$ref' in slot) {
				const record = records.get((slot as { readonly $ref: number }).$ref);
				if (!record) return undefined;
				if (record.type === 'object') {
					const value: Record<string, unknown> = {};
					for (const [key, field] of record.fields ?? []) {
						__MARKLESS_INLINE_SET_FIELD__(value, key, shared.decode!(field, records));
					}
					return value;
				}
				if (record.type === 'array')
					return (record.items ?? []).map((value) => shared.decode!(value, records));
				if (record.type === 'map')
					return new Map(
						(record.entries ?? []).map(([key, value]) => [
							shared.decode!(key, records),
							shared.decode!(value, records),
						]),
					);
				if (record.type === 'set')
					return new Set(
						(record.values ?? []).map((value) => shared.decode!(value, records)),
					);
				if (record.type === 'date') return new Date(record.value!);
				if (record.type === 'regexp') return new RegExp(record.source!, record.flags);
				if (record.type === 'url') return new URL(record.value!);
				if (record.type === 'array-buffer')
					return new Uint8Array(record.bytes ?? []).buffer;
				if (record.type === 'typed-array') {
					const TypedArray = (
						globalThis as typeof globalThis &
							Record<
								string,
								new (buffer: ArrayBuffer, offset: number, length: number) => unknown
							>
					)[record.arrayType!];
					const buffer = shared.decode!(record.buffer, records);
					return TypedArray && buffer instanceof ArrayBuffer
						? new TypedArray(buffer, record.byteOffset!, record.length!)
						: undefined;
				}
				if (record.type === 'data-view') {
					const buffer = shared.decode!(record.buffer, records);
					return buffer instanceof ArrayBuffer
						? new DataView(buffer, record.byteOffset, record.byteLength)
						: undefined;
				}
				return undefined;
			}
			const tagged = slot as { readonly $type?: string; readonly value?: string };
			if (tagged.$type === 'undefined') return undefined;
			if (tagged.$type === 'bigint') return BigInt(tagged.value!);
			if (tagged.$type === 'number') return Number(tagged.value!);
			if (tagged.$type === 'date') return new Date(tagged.value!);
			if (tagged.$type === 'regexp') {
				const regexp = slot as { readonly source: string; readonly flags?: string };
				return new RegExp(regexp.source, regexp.flags);
			}
			if (tagged.$type === 'url') return new URL(tagged.value!);
			return (slot as { readonly value?: unknown }).value;
		};
		shared.graph ||= (container) => {
			const graph = (container.__marklessEventOnlyGraph ||= new Map());
			const stateScript = container.querySelector<HTMLScriptElement>(
				'script[type="markless/state"]',
			);
			if (stateScript && !container.__marklessEventOnlyGraphInitialized) {
				const state = JSON.parse(
					stateScript.textContent || 'null',
				) as ProtocolStatePayload & InlineServed;
				const [cells, sharedRecords] = (['cells', 'sharedRecords'] as const).map((list): ReadonlyArray<unknown> => {
					const read = (served?: ProtocolServedRecords) =>
						expand(
							served ?? [],
							__MARKLESS_INLINE_KEYS__[list],
							state.instancePaths,
						);
					const rows = read(state.inRows?.[list]);
					let at = 0;
					return read(state[list]).map((record) => record ?? rows[at++]);
				}) as [ProtocolStatePayload['cells'], ReadonlyArray<SerializedRecord>];
				const { computed } = state;
				// The server leaves worked-out values plain when a guard reads one.
				for (const cell of [...cells, ...(Array.isArray(computed) ? computed : [])]) {
					if (!cell.value || graph.has(cell.graphNodeId)) continue;
					const payload = cell.value as {
						readonly root: unknown;
						readonly records?: ReadonlyArray<SerializedRecord>;
					};
					const records = new Map(
						[...sharedRecords, ...(payload.records ?? [])].map((record) => [
							record.id,
							record,
						]),
					);
					graph.set(cell.graphNodeId, shared.decode!(payload.root, records));
				}
				container.__marklessEventOnlyGraphInitialized = true;
			}
			return graph;
		};
		shared.read ||= (container, graphNodeId, path) => {
			let value = shared.graph!(container).get(graphNodeId);
			for (const key of path ?? []) {
				value = value == null ? undefined : (value as Record<string, unknown>)[key];
			}
			return value;
		};
		shared.matches ||= (condition, event, container) => {
			if (condition.type === 'and')
				return condition.conditions.every((item) =>
					shared.matches!(item, event, container),
				);
			if (condition.type === 'or')
				return condition.conditions.some((item) => shared.matches!(item, event, container));
			if (condition.type === 'not')
				return !shared.matches!(condition.condition, event, container);
			if (condition.type === 'graph-truthy') {
				const value = shared.read!(container, condition.graphNodeId, condition.path);
				return 'equals' in condition ? value === condition.equals : !!value;
			}
			if (condition.type === 'constant-truthy') return !!condition.value;
			if (condition.type === 'event-equals')
				return (
					(event as Event & Record<string, unknown>)[condition.field] ===
					condition.value
				);
			return false;
		};
		shared.run ||= (policy, event, container) => {
			const branches = 'branches' in policy ? policy.branches : [policy];
			for (const branch of branches) {
				if (!shared.matches!(branch.when, event, container)) continue;
				for (const action of branch.actions) {
					if (action === 'preventDefault') event.preventDefault?.();
					if (action === 'stopPropagation') event.stopPropagation?.();
				}
			}
		};
	}
	let table: ReadonlyArray<ProtocolSyncPolicy> | undefined;
	return (row, event) => {
		table ||= expand(
			JSON.parse(
				root.querySelector(`script[type="${__MARKLESS_INLINE_POLICY_TYPE__}"]`)
					?.textContent || '[]',
			) as ProtocolServedRecords,
		) as ReadonlyArray<ProtocolSyncPolicy>;
		const policy = table[row];
		if (policy) globalScope.__marklessInlineSyncPolicy!.run!(policy, event, root);
	};
}

// This function is serialized as the classic inline bootstrap. Keep every
// runtime dependency inside its body; type-only declarations above disappear
// before serialization and Rolldown/OXC owns production identifier mangling.
function runInlineResumer(
	loadModule: (url: string) => Promise<InlineResumeModule>,
	page: InlineResumerPage,
	servedCensus: typeof marklessServedCensus,
	reloadGone: typeof reloadForGoneFiles,
	createGuard?: InlineGuard,
): void {
	const currentScript = document.currentScript as HTMLScriptElement | null;
	const root = currentScript?.closest<InlineRoot>('[data-async-container]');
	const resumeModuleUrl =
		currentScript?.getAttribute?.('data-markless-resume-module') ??
		__MARKLESS_INLINE_RESUME_MODULE_URL__;
	if (!root || !resumeModuleUrl) return;
	const life = (root.__mL ||= {});
	const [eventNames, nestedEventNames, flags] = page;
	let forwardsUnknownElements = !!(flags & 1);
	// Reuse the import promise to preserve native event arrival order.
	// The shell's DOM order, pinned once the page is idle or at the first forward, before any arm commits.
	const pin = () => {
		if (
			root.__mL === life &&
			!root.__marklessCensus &&
			!servedCensus(root, __MARKLESS_INLINE_PATHS_ATTRIBUTE__)[0]
		)
			forwardsUnknownElements = true;
	};
	addEventListener('load', () => (globalThis.requestIdleCallback || setTimeout)(pin), {
		once: true,
	});
	// `recorded`: a host on the press path names a record for the event, so a navigation waits for it.
	const forward = (input: Omit<InlineDispatchInput, 'root'>, recorded?: unknown) => {
		root.__marklessDelegatedDispatch = true;
		pin();
		const event = input.event;
		let settle: (() => void) | undefined;
		if (recorded && event) {
			const handling = (root.__mH ||= new Map());
			handling.set(event, [
				new Promise<void>((resolve) => (settle = () => (resolve(), handling.delete(event)))),
				settle!,
			]);
		}
		// A failed import is not kept: the next forward or wake imports again.
		// Settled on the returned chain, so a failed forward still surfaces as this listener's rejection.
		return (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		}))
			.then(
				(module) => root.__mL === life && module.resumeContainerEvent({ root, ...input }),
				(error) => reloadGone(resumeModuleUrl, event, input.eventRecord === null, error),
			)
			.finally(settle);
	};
	// The entry for this event name on one element: [ref, policy], either possibly undefined.
	const entryOf = (element: Element, eventName: string) => {
		const value = element.getAttribute?.(__MARKLESS_INLINE_HOST_ATTRIBUTE__);
		if (value)
			for (const entry of value.split(';')) {
				const [head, policy] = entry.split('!');
				const [name, ref] = head!.split(':');
				if (name === eventName) return [ref, policy] as const;
			}
		return undefined;
	};

	const globalScope = globalThis as typeof globalThis & {
		__mxLog?: Set<string>;
		// IN_PLACE_CHECK and IN_PLACE_NAVIGATION: this serialized function cannot import the names.
		__mInPlace?: typeof inPlaceSubmission;
		__mGo?: typeof inPlaceNavigation;
	};
	const runSyncPolicy = (code: string, event: Event) => {
		if (/\d/.test(code)) return runGuard?.(+code, event);
		if (code.includes('p')) event.preventDefault();
		if (code.includes('f')) globalScope.__mInPlace?.(event as SubmitEvent, true);
		if (code.includes('g')) globalScope.__mGo?.(event as SubmitEvent, true);
		if (code.includes('s')) event.stopPropagation();
	};
	const runGuard = __MARKLESS_INLINE_SYNC_POLICY__ ? createGuard?.(root) : undefined;

	let debugControls: InlineDebugControls | undefined;
	if (__MARKLESS_INLINE_DEBUG__) {
		try {
			debugControls = __MARKLESS_INLINE_DEBUG_BOOTSTRAP__?.(root, 'ssr-inline', false);
		} catch {}
	}

	// This serialized function cannot import the shared event-name constants.
	const pressPreloadEventNames = ['click', 'pointerdown', 'pointerup'];
	const focusWakeEventNames = [
		'keydown',
		'keyup',
		'keypress',
		'beforeinput',
		'input',
		...pressPreloadEventNames,
	];
	// A followed link no host scopes reaches no row; the router prevents only the clicks it navigates.
	const leavesPage = ({ defaultPrevented, target }: Event) =>
		!forwardsUnknownElements &&
		!(flags & 2) &&
		(target as Element).closest?.(
			defaultPrevented ? 'a[href][data-markless-router-link]' : 'a[href]',
		);
	const primeEventNames = ['focusin', 'pointerover'].filter((_name, hover) => flags & (4 << hover));
	if (primeEventNames.length > 0) {
		const prime = (event: Event) => {
			if (root.__marklessDelegatedDispatch || root.__mL !== life) return;
			const hover = event.type === 'pointerover';
			const wanted = hover ? pressPreloadEventNames : focusWakeEventNames;
			let primed: Element | undefined;
			for (
				let element = event.target as Element | null;
				element;
				element = element.parentElement
			) {
				const editable =
					(element as HTMLElement).isContentEditable ||
					element.tagName === 'INPUT' ||
					element.tagName === 'TEXTAREA' ||
					element.tagName === 'SELECT';
				// A form whose submit has a policy wakes on a pointer over its submit button or a focus inside it, unless the boot alone owns that submit.
				if (
					__MARKLESS_INLINE_SYNC_POLICY__ &&
					element.tagName == 'FORM' &&
					(entryOf(element, 'submit') || ['-'])[0] !== '-' &&
					(!hover || (event.target as HTMLButtonElement).type == 'submit')
				) {
					primed = element;
					break;
				}
				if (
					wanted.some((eventName) => {
						const ref = entryOf(element!, eventName)?.[0];
						return (
							!!ref &&
							ref !== '-' &&
							(editable || (eventName !== 'beforeinput' && eventName !== 'input'))
						);
					})
				) {
					primed = element;
					break;
				}
				if (element === root) break;
			}
			if (!primed) {
				if (
					hover ||
					!(
						forwardsUnknownElements || flags & 16
					) ||
					leavesPage(event)
				)
					return;
				primed = root;
			}
			// Retain the hovered control because a resting pointer sends no second crossing.
			if (hover) root.__marklessPrimedHover = primed;
			for (const primeEventName of primeEventNames)
				root.removeEventListener(primeEventName, prime, true);
			forward({ event: 0, element: primed });
		};
		for (const primeEventName of primeEventNames)
			root.addEventListener(primeEventName, prime, true);
	}
	const dispatch = (event: Event): unknown => {
		if (root.__mL !== life) return root.removeEventListener(event.type, dispatch, true);
		let policyApplied = false;
		let scoped = false;
		// The press-time path, so a target an earlier listener took out still reaches its host; a replayed early event has none.
		const path = (event.composedPath?.() || []) as Element[];
		for (
			let index = 0, element = event.target as Element | null;
			element;
			element = path[++index] || element.parentElement
		) {
			const entry = entryOf(element, event.type);
			if (entry) {
				const [ref, policy] = entry;
				if (__MARKLESS_INLINE_SYNC_POLICY__ && policy && !policyApplied) {
					runSyncPolicy(policy, event);
					policyApplied = true;
				}
				if (ref) {
					let up: Element | null = element;
					while (up && up !== root) up = up.parentElement;
					// An external delegate owns the press, or the host left the page with an ancestor an earlier listener redrew.
					if (ref === '-' || !up) return;
					const input: Omit<InlineDispatchInput, 'root'> = {
						event,
						element,
						eventIndex: Number(ref),
						propagationStopped: event.cancelBubble,
					};
					if (__MARKLESS_INLINE_SYNC_POLICY__) {
						(input as { syncPolicyAlreadyApplied?: boolean }).syncPolicyAlreadyApplied =
							policyApplied;
					}
					return forward(input, 1);
				}
				scoped = true;
			}
			if (element === root) break;
		}
		if (
			scoped ||
			((forwardsUnknownElements || nestedEventNames.includes(event.type)) &&
				!leavesPage(event))
		) {
			// The runtime may hold a record this listener cannot see; it walks this path if the target leaves first.
			(event as Event & { __marklessPressPath?: Element[] }).__marklessPressPath = path;
			return forward({
				event,
				element: event.target,
				eventRecord: null,
				propagationStopped: event.cancelBubble,
				...(policyApplied ? { syncPolicyAlreadyApplied: true } : {}),
			});
		}
		if (__MARKLESS_INLINE_EXECUTION_LOG__ !== 'never' && globalScope.__mxLog) {
			return forward({ event, element: event.target, eventRecord: null, logOnly: true });
		}
	};
	root.__marklessListen = (eventName) => {
		forwardsUnknownElements = true;
		root.addEventListener(eventName, dispatch, true);
	};
	for (const eventName of eventNames) {
		root.addEventListener(eventName, dispatch, true);
		if (__MARKLESS_INLINE_DEBUG__) {
			__MARKLESS_INLINE_DEBUG_REGISTER__?.({ controls: debugControls, root, eventName });
		}
	}
	const earlyEvents = root.__marklessEarlyEvents;
	root.__marklessEarlyEvents = 0;
	if (earlyEvents) for (const run of earlyEvents) run(dispatch);
	if (__MARKLESS_INLINE_DEBUG__) {
		try {
			debugControls?.activate();
		} catch {}
	}
}
