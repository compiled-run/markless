import { STORAGE_COOKIES_LIMIT } from './fns/storage-cookie-limit.ts';
import { reportedRuns, type LoadReports } from './load-reports.ts';
import {
	createStorageCookieReader,
	escapeScriptJson,
	STORAGE_RENDER_CONTEXT_READER,
	STORAGE_SLOT_SYMBOL_KEY,
	storageAttributeName,
	storageCookieName,
	storageSlotEntryKeyFromGraphNodeId,
	type ProtocolSyncPolicy,
	type ProtocolSyncPolicyCondition,
	type ProtocolStatePayload,
	type ProtocolViewPayload,
	type StorageSeedMetadata,
} from '@markless/serializer';
import { savedValueHint } from './saved-value-hint.ts';
import {
	payloadScriptTexts,
	type ProtocolStorageLookup,
} from '../../serializer/src/payload-script-texts.ts';
import {
	encodeProtocolPayloadLists,
	encodeRecordTemplates,
	type CompiledRecordTable,
	type PayloadListEncoder,
	renderPayloadScripts,
	serializeGraphValue,
	setDataField,
} from '@markless/serializer';
import {
	type ProtocolArmRecordSet,
	type ProtocolEventRecord,
	protocolEventDispatchesMarkless,
	PROTOCOL_IDLE_EVENT_NAME,
	PROTOCOL_LOCATOR_PATHS_ATTRIBUTE,
	PROTOCOL_EVENT_HOST_ATTRIBUTE,
	PROTOCOL_EVENT_HOST_DELEGATED_REF,
	PROTOCOL_SYNC_POLICY_TABLE_TYPE,
	PROTOCOL_VISIBLE_EVENT_NAME,
	constantSyncPolicyCode,
	formatEventHostEntries,
	isInPlaceSubmitPolicy,
	syncPolicyNeverActs,
	type ProtocolEventHostEntry,
} from '@markless/serializer/protocol';
import {
	classifyResumeRecordDelta,
	mergeResumeRecordDelta,
} from '@markless/serializer/resume-record-delta';
import { __marklessDebugBootstrapSource } from './debug-channel.ts';
import type { MarklessExecutionLogMode } from './dev-log.ts';
import {
	createInlineResumerDebugRegistrationSource,
	createInlineResumerOverlayPrimerSource,
	createPrerenderInlineResumerSource,
	createInlineResumerSelfWakeSource,
	createInlineResumerSource,
	createInlineResumerReturnWakeSource,
	createInlineResumerStorageWakeSource,
	createInlineResumerSharedWakeSource,
	createInlineInPlaceCheckSource,
	createInlineInPlaceNavigationSource,
	renderPrerenderInlineResumerSource,
	renderInlineResumerPageSource,
	INLINE_PAGE_FORWARDS_UNKNOWN,
	INLINE_PAGE_SCOPED,
	type InlineResumerPage,
	type InlineResumerSourceVariants,
	type InlineWakeSources,
	type PrerenderBootArtifact,
} from './inline/resumer.ts';
import { createInlineDeferTriggerSource, inlineDeferSource } from './inline/defer.ts';
import { prepareSsrResumeRecords } from './prerender/records.ts';
import { CONTAINER_ATTRIBUTE, RESUME_MODULE_ATTRIBUTE } from './fns/container-region.ts';
import {
	hasLiveSharedDefinitions,
	PROTOCOL_SHARED_INSTANCES_PROPERTY,
	PROTOCOL_SHARED_INSTANCES_VERSION,
} from '../../serializer/src/protocol/shared-instances.ts';
import {
	marklessSsrRosterCounted,
	marklessSsrRosterPositionContext,
} from './fns/roster-position.ts';
import { marklessRosterPositions } from './prerender/shared-seed-slot.ts';
import { derivePrerenderResumeRecords } from './prerender/evaluator.ts';
import type { FieldReads } from './fns/field-properties.ts';
import { createInlineFieldCaptureSource } from './inline/field-capture.ts';
import {
	authoredEarlyPolicySource,
	createEarlyEventCaptureSource,
	EARLY_CAPTURE_PROPERTY,
} from './inline/early-events.ts';
import {
	createInlineRefilledFieldsSource,
	PUTS_BACK_ATTRIBUTE,
	putsRefillBack,
	type Refill,
} from './inline/refilled-fields.ts';
import {
	escapeInlineScript,
	heldScriptTexts,
	holdingScript,
	holdsReferences,
	referencedSources,
	referringScript,
	type InlineScript,
} from './held-script.ts';
import { INLINE_RESUMER_ATTRIBUTE, STORAGE_PAINTED_PROPERTY } from './inline/storage-paint.ts';
import {
	createEarlyGlobalEventCaptureSource,
	createInlineGlobalRelaySource,
	globalEventNames,
} from './inline/global-relay.ts';
import { createInlineDragDataSource } from './inline/drag-data.ts';
import { createInlineLateCaptureSource, type GestureEvent } from './inline/late-capture.ts';
import { CONTAINER_REASK_PROPERTY } from './resume-return-reask.ts';
import {
	servedElementAt,
	servedElementTree,
	servedLocatorPaths,
	withElementAttributes,
} from './locator-paths.ts';
import { enclosingHost, throughPolicies } from './enclosing-policies.ts';

export { prepareSsrResumeRecords } from './prerender/records.ts';
export { CONTAINER_RETIRE_PROPERTY } from './payload-resume-registry.ts';
export { CONTAINER_HANDLING_PROPERTY } from './event-current-target.ts';
export { CONTAINER_REASK_PROPERTY } from './resume-return-reask.ts';
export { EDITED_FIELDS } from './inline/in-place-navigation.ts';
export { PAGE_SAVES } from './fns/in-place-headers.ts';

type RosterResumeHost = {
	__marklessRosterResume?: () => Promise<typeof import('./fns/roster-resume.ts')>;
};

export type SsrRenderOutput = {
	readonly html: string;
	readonly state?: ProtocolStatePayload;
	readonly view?: ProtocolViewPayload;
	readonly structure?: {
		readonly anchors: ReadonlyArray<{
			readonly kind: 'branch' | 'async' | 'arm-branch';
			readonly id: string;
			readonly html: string;
			/** How many page elements precede the anchor. */
			readonly elementStart: number;
			/** How many page elements precede the anchor's end. */
			readonly elementEnd: number;
			/** The arm a branch painted. */
			readonly arm?: number;
			/** A @try in a keyed row: the boundary's own id, which `id` qualifies with the row. */
			readonly site?: string;
		}>;
	};
};

// The property the bundler stamps a non-root component export with. That export
// is a bare render part: it carries none of its module's page wiring.
export const MARKLESS_COMPONENT_PART_BRAND = 'marklessComponentPart';

export type SsrRenderArtifact = {
	// renderContext carries the per-request prerender/streaming mode the compiled
	// artifact reads; hosts that do not set a mode omit it.
	readonly renderSsr: (props?: unknown, renderContext?: unknown) => SsrRenderOutput;
	/** The export name, when this artifact is a bare part rather than a page surface. */
	readonly marklessComponentPart?: string;
	readonly headInjections?: ReadonlyArray<RenderHeadInjection>;
	readonly storageSeeds?: ReadonlyArray<StorageSeedMetadata>;
	readonly modulePreloads?: ReadonlyArray<ModulePreloadInput>;
	readonly resumeModuleUrl?: string;
	readonly executionLog?: MarklessExecutionLogMode;
	readonly inlineResumerSources?: InlineResumerSourceVariants;
	readonly prerenderBoot?: PrerenderBootArtifact;
};

export type SsrRenderable = (() => SsrRenderOutput) | SsrRenderArtifact;

export type RenderToStringOptions = {
	readonly nonce?: string;
	readonly resumeModuleUrl?: string;
	readonly prerenderWakeModuleUrl?: string;
	readonly resumerSource?: string;
	readonly containerId?: string;
	// Static preloads, or a callback resolved against the rendered page html
	// (streaming hosts compute Link-target preloads from the shell output).
	readonly modulePreloads?:
		| ReadonlyArray<ModulePreloadInput>
		| ((html: string, resumes: boolean) => ReadonlyArray<ModulePreloadInput> | undefined);
	readonly inlineRuntimeRegistry?: Set<string>;
	readonly executionLog?: MarklessExecutionLogMode;
	// Page props forwarded to the compiled renderSsr (router hosts).
	readonly props?: unknown;
	/** The request's Cookie header. storage() cells render from the values saved in it. */
	readonly cookie?: string | null;
	// Build-computed settled-arm templates plus their fill plan. Inert markup:
	// it sits after the rendered page so no page element or comment index moves.
	readonly armEmission?: string;
	/** The records of the parts `armEmission` fills in: the page listens for their events before it holds them. */
	readonly armBoundaries?: ProtocolViewPayload['asyncBoundaries'];
	/** Rendered ahead of time at this path: every spot a saved storage() value shows is filled in before the first frame. */
	readonly storagePaint?: { readonly page: string };
	/** The page is swapped into a loaded document: it needs no early event capture, and refers to the scripts that document holds. */
	readonly arrives?: boolean;
	/** The script texts the document says it holds (HELD_TEXTS_HEADER); a page asked for without saying comes with its own. */
	readonly holds?: string | null;
	/** The compiled records the page's own code holds: it serves references to them. */
	readonly compiledRecords?: CompiledRecordTable;
	/** Told of every value that fails to load while the page renders. */
	readonly loadReports?: LoadReports;
};

export type ModulePreloadInput =
	| string
	| {
			readonly href: string;
			readonly fetchPriority?: 'high' | 'low' | 'auto';
			readonly crossOrigin?: 'anonymous' | 'use-credentials';
	  };

export type RenderHeadInjection = {
	readonly tag: string;
	readonly attributes?: Record<string, string>;
	readonly children?: string;
	readonly location: 'head' | 'body';
};

export async function renderToString(
	component: SsrRenderable,
	options: RenderToStringOptions = {},
): Promise<string> {
	// Start every value the page reaches before waiting on any, so separate blocks load side by side.
	const runs = reportedRuns<{ readonly promise?: Promise<unknown> }>(options.loadReports);
	const storage = storageRenderContext(options.cookie);
	const discovered = await renderSsrOutput(component, options.props, {
		...storage,
		streaming: { runs, prestart: true, ...options.loadReports },
	});
	if (runs.size === 0) return assembleSsrContainer(component, discovered, options);
	await Promise.all([...runs.values()].map((run) => run.promise));
	// A whole-page render has no first flush, so a value the discovery pass did not reach is waited for in place.
	const output = await renderSsrOutput(component, options.props, {
		...storage,
		streaming: { runs, deadline: new Promise<never>(() => {}), ...options.loadReports },
	});
	return assembleSsrContainer(component, output, options);
}

/** The render-context half of `cookie`: compiled storage() cells read their value through it. */
export function storageRenderContext(cookie: string | null | undefined): {
	readonly [STORAGE_RENDER_CONTEXT_READER]?: (key: string) => string | undefined;
} {
	if (!cookie) return {};
	const saved = createStorageCookieReader(cookie);
	const keys = new Set<string>();
	const read = (key: string) => {
		const value = saved(key);
		if (value !== undefined) keys.add(key);
		return value;
	};
	savedKeysRead.set(read, keys);
	return { [STORAGE_RENDER_CONTEXT_READER]: read };
}

// Per request, by its reader: the storage() keys whose saved value a render took.
const savedKeysRead = new WeakMap<object, Set<string>>();

function logSavedKeysRead(error: unknown, renderContext: unknown): void {
	const read = (renderContext as { readonly [STORAGE_RENDER_CONTEXT_READER]?: object } | undefined)?.[
		STORAGE_RENDER_CONTEXT_READER
	];
	const keys = read && savedKeysRead.get(read);
	if (!keys?.size) return;
	console.error(savedValueHint(error, keys));
	// A request that renders again after a failure says it once.
	savedKeysRead.delete(read!);
}

// A rebuilt value the serializer refuses is compared as absent: the request left it out too, or serves its own.
function withoutUnserializableComputedValues<T extends { readonly state: ProtocolStatePayload }>(
	baseline: T,
): T {
	const unserializable = (record: ProtocolStatePayload['computed'][number]) =>
		record.directValue !== undefined && !serializeGraphValue(record.directValue).ok;
	if (!baseline.state.computed.some(unserializable)) return baseline;
	const computed = baseline.state.computed.map((record) => {
		if (!unserializable(record)) return record;
		const { directValue: _, ...kept } = record;
		return kept;
	});
	return { ...baseline, state: { ...baseline.state, computed } };
}

// Shared container assembly for the blocking (renderToString) and streaming
// (renderToStream) paths: payload scripts, preload links, head injections,
// and the inline resumer around the rendered page html.
export async function assembleSsrContainer(
	component: SsrRenderable,
	output: SsrRenderOutput,
	options: RenderToStringOptions,
): Promise<string> {
	const hasPayload = !!output.state || !!output.view;
	const { state, view } = await prepareSsrResumeRecords(output);
	const browserTriggers = hasBrowserTriggers(view, state);
	const selfWake = hasUnsettledAsyncBoundaryRunner(view, state);
	const resumeModuleUrl = options.resumeModuleUrl ?? artifactResumeModuleUrl(component);
	const prerenderWakeModuleUrl =
		options.prerenderWakeModuleUrl ?? artifactPrerenderWakeModuleUrl(component);
	const wakeChannelEnabled =
		hasPayload && browserTriggers && prerenderWakeModuleUrl !== undefined;
	const baseline = wakeChannelEnabled
		? withoutUnserializableComputedValues(await derivePrerenderResumeRecords(component, options.props))
		: undefined;
	const requestRecords = { state, view };
	const classification = baseline
		? classifyResumeRecordDelta(baseline, requestRecords)
		: undefined;
	if (baseline && classification?.kind === 'divergent') {
		const merged = mergeResumeRecordDelta(baseline, classification.delta);
		if (classifyResumeRecordDelta(merged, requestRecords).kind !== 'empty') {
			throw new Error('MARKLESS_RESUME_RECORD_DELTA_PARITY_MISMATCH');
		}
	}
	const payloadRecords =
		classification?.kind === 'divergent' ? classification.delta : requestRecords;
	const executionLog =
		options.executionLog ??
		artifactExecutionLog(component) ??
		artifactInlineResumerSources(component)?.executionLog ??
		'auto';
	const servedView =
		payloadRecords === requestRecords
			? withNamedHostLocators(executionLog === 'never' ? withoutReadSources(view) : view)
			: view;
	const payloadScripts =
		hasPayload && browserTriggers && classification?.kind !== 'empty'
			? renderPayloadScripts(
					payloadRecords === requestRecords
						? { state, view: servedView }
						: payloadRecords,
					encodeForGuards(
						view,
						options.compiledRecords &&
							executionLog === 'never' &&
							payloadRecords === requestRecords &&
							// A page's first document would only trade these bytes for a file it does not have yet.
							options.arrives
							? (type, payload) => encodeProtocolPayloadLists(type, payload, options.compiledRecords)
							: encodeProtocolPayloadLists,
					),
				)
			: undefined;
	const selectedResumeModuleUrl = wakeChannelEnabled ? prerenderWakeModuleUrl : resumeModuleUrl;
	const wholeSources = artifactInlineResumerSources(component);
	const artifactSources = wholeSources?.file ? referencedSources(wholeSources) : wholeSources;
	const inlineScript = (source: string): InlineScript =>
		!wholeSources?.file
			? { text: escapeInlineScript(source) }
			: options.arrives &&
				  options.holds != null &&
				  holdsReferences(options.holds, source, wholeSources.file)
				? referringScript(source, wholeSources.file)
				: holdingScript(source, wholeSources.file, heldScriptTexts(wholeSources));
	const optionPreloads =
		typeof options.modulePreloads === 'function'
			? options.modulePreloads(output.html, hasPayload && browserTriggers)
			: options.modulePreloads;
	const modulePreloads =
		optionPreloads ?? (browserTriggers ? artifactModulePreloads(component) : undefined);
	const sourceMatchesRenderMode = artifactSources?.executionLog === executionLog;
	const syncPolicy = hasSyncPolicies(view);
	const graphSyncPolicy = hasGraphSyncPolicies(view);
	const guardTable = servesGuardTable(view);
	const sharedGraphPolicy =
		graphSyncPolicy && shouldEmitInlineRuntime(options.inlineRuntimeRegistry, 'sync-policy');
	const defaultSource =
		sourceMatchesRenderMode && artifactSources
			? graphSyncPolicy
				? sharedGraphPolicy
					? artifactSources.graphSyncPolicyOwner
					: artifactSources.graphSyncPolicyConsumer
				: syncPolicy
					? guardTable
						? artifactSources.syncPolicy
						: (artifactSources.markPolicy ?? artifactSources.syncPolicy)
					: artifactSources.event
			: defaultInlineResumerSource({
					executionLog,
					graphSyncPolicy,
					resumeModuleUrl,
					sharedGraphPolicy,
					syncPolicy,
					guardTable,
				});
	const overlayPrimer = hasOverlayMark(output.html);
	const fieldCapture = createInlineFieldCaptureSource(browserEvents(view), artifactSources?.fieldCapture);
	const capturesInHead = selectedResumeModuleUrl && !wakeChannelEnabled && !options.resumerSource;
	// `painted`: the head script filled the page in on load, so only a page a navigation brings in still needs the wake.
	const resumerFor = (storageWake: boolean | 'unpainted') =>
		hasPayload && browserTriggers
			? renderInlineResumerScript(
					wakeChannelEnabled
						? createPrerenderInlineResumerSource(
								browserEventNames(view),
								selectedResumeModuleUrl,
								{
									...(typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' &&
									__MARKLESS_DEBUG_ENABLED__
										? {
												debug: {
													bootstrapSource:
														__marklessDebugBootstrapSource(),
												},
											}
										: {}),
									executionLog,
								},
							)
						: (options.resumerSource ??
								renderInlineResumerPageSource(
									defaultSource,
									inlineResumerPage(view),
									syncPolicy,
								)),
					options.nonce,
					selectedResumeModuleUrl,
					selfWake,
					undefined,
					true,
					overlayPrimer,
					deferredTriggerSource(view) +
						createInlineGlobalRelaySource(browserEventNames(view), artifactSources?.globalRelay) +
						dragSources(browserEventNames(view), browserEvents(view), artifactSources) +
						storageWakeSource(state, selectedResumeModuleUrl, artifactSources?.wakes, selfWake ? false : storageWake) +
						sharedWakeSource(state) +
						returnWakeSource(view, selectedResumeModuleUrl, artifactSources?.wakes) +
						inPlaceFormChecksSource(view, artifactSources) +
						(capturesInHead ? '' : fieldCapture) +
						// A page swapped in is new to the browser, which refills nothing in it.
						(options.arrives ? '' : createInlineRefilledFieldsSource(browserEvents(view), artifactSources?.refilledFields)),
					artifactSources?.defer,
					artifactSources?.wakes,
					inlineScript,
				)
			: '';
	const policyTable = createSyncPolicyTable();
	const resumes = !!resumerFor(true);
	const markedHtml = resumes
		? withEventHostMarks(view, output.html, policyTable, output.structure?.anchors, !options.arrives)
		: output.html;
	const storageSeeds = artifactStorageSeeds(component);
	const painted =
		options.storagePaint && resumes && storageSeeds?.length && state.storage?.length
			? await (await import('./storage-paint.ts')).planStoragePaint({
					state,
					view,
					lookups: renderedStorageLookups.get(output) ?? new Map(),
					html: markedHtml,
					seeds: storageSeeds,
					wiring: storagePaintWiring(state, view, wholeSources),
					scripts:
						payloadRecords === requestRecords
							? payloadScriptTexts({ state, view: servedView }, encodeForGuards(view, encodeWithPlainCells))
							: [],
					nonce: options.nonce,
					page: options.storagePaint.page,
					source: artifactSources?.wakes?.storagePaint,
					render: async (key, value) => {
						if (payloadRecords !== requestRecords || view.asyncBoundaries.length > 0) return null;
						const seed = storageSeeds.find((candidate) => candidate.slotKey === key);
						const rendered = await renderSsrOutput(component, options.props, {
							[STORAGE_RENDER_CONTEXT_READER]: (driverKey: string) =>
								driverKey === seed?.driverKey ? value : undefined,
						});
						const records = await prepareSsrResumeRecords(rendered);
						const served = withNamedHostLocators(
							executionLog === 'never' ? withoutReadSources(records.view) : records.view,
						);
						const html = withEventHostMarks(
							records.view,
							rendered.html,
							policyTable,
							rendered.structure?.anchors,
							!options.arrives,
						);
						const scripts = renderPayloadScripts(
							{ state: records.state, view: served },
							encodeForGuards(records.view, encodeWithPlainCells),
						);
						return {
							view: records.view,
							anchors: rendered.structure?.anchors ?? [],
							scripts: payloadScriptTexts({ state: records.state, view: served }, encodeForGuards(records.view, encodeWithPlainCells)),
							paths:
								servedLocatorPaths(
									[html, scripts.stateScript, scripts.viewScript, '<script></script>'].join(''),
									served.locators,
								) ?? null,
							wiring: storagePaintWiring(records.state, records.view, wholeSources),
						};
					},
				})
			: undefined;
	for (const warning of painted?.warnings ?? []) console.warn(warning);
	// The head script writes each saved value into the state it serves, so that list stays a plain array there.
	const servedPayloadScripts =
		painted?.head && payloadScripts && payloadRecords === requestRecords
			? renderPayloadScripts({ state, view: servedView }, encodeForGuards(view, encodeWithPlainCells))
			: payloadScripts;
	const captureSource = !capturesInHead
		? ''
		: options.arrives
			? fieldCapture
			: createEarlyEventCaptureSource(
					elementEventNames(view),
					artifactSources?.earlyCapture,
					cancelsAtPress(view)
						? (artifactSources?.earlyPolicy ?? authoredEarlyPolicySource())
						: undefined,
				) +
				createEarlyGlobalEventCaptureSource(browserEventNames(view)) +
				fieldCapture;
	const capture = inlineScript(captureSource);
	const resumerScript = resumerFor(!painted?.covered || (painted.head ? 'unpainted' : false));
	const pageHtml = resumerScript ? (painted?.html ?? markedHtml) : output.html;
	const storageSeedScript = renderStorageSeedScript(storageSeeds, options.nonce);

	return [
		resumerScript && captureSource
			? `<script${options.nonce ? ` nonce="${escapeAttribute(options.nonce)}"` : ''}${scriptAttribute(capture)}>${capture.text}</script>`
			: '',
		storageSeedScript,
		painted?.head,
		renderHeadInjections(artifactHeadInjections(component), options.nonce),
		renderModulePreloadLinks(modulePreloads, options.nonce),
		renderContainer(
			options.containerId,
			[
				pageHtml,
				servedPayloadScripts?.stateScript,
				servedPayloadScripts?.viewScript,
				renderSyncPolicyTableScript(policyTable.policies),
				resumerScript,
			],
			resumerScript ? servedView.locators : [],
		),
	]
		.filter(Boolean)
		.join('');
}

// Internal prerender assembly deliberately omits state/view scripts. The
// demanded resume module recreates these records from the linked render closure.
export async function assemblePrerenderContainer(
	component: SsrRenderable,
	output: SsrRenderOutput,
	options: RenderToStringOptions,
): Promise<string> {
	const parts = await assemblePrerenderPageParts(component, output, options);
	return `${parts.head}${parts.container}`;
}

export async function assemblePrerenderPageParts(
	component: SsrRenderable,
	output: SsrRenderOutput,
	options: RenderToStringOptions,
): Promise<{ readonly head: string; readonly container: string }> {
	const { state, view } = await prepareSsrResumeRecords(output);
	const browserTriggers = hasBrowserTriggers(view, state);
	const resumeModuleUrl =
		options.prerenderWakeModuleUrl ??
		options.resumeModuleUrl ??
		artifactPrerenderWakeModuleUrl(component) ??
		artifactResumeModuleUrl(component);
	const optionPreloads =
		typeof options.modulePreloads === 'function'
			? options.modulePreloads(output.html, browserTriggers && resumeModuleUrl !== undefined)
			: options.modulePreloads;
	const modulePreloads =
		optionPreloads ?? (browserTriggers ? artifactModulePreloads(component) : undefined);
	const listened = options.armBoundaries
		? { ...view, asyncBoundaries: [...view.asyncBoundaries, ...options.armBoundaries] }
		: view;
	const eventNames = browserEventNames(listened);
	const selfWake = hasUnsettledAsyncBoundaryRunner(view, state);
	const boot = artifactPrerenderBoot(component);
	const wakes = artifactInlineResumerSources(component)?.wakes;
	// The settle path replaces the self-wake: it fills the arm from the plan and
	// never imports the resume module, so a page only takes it when the build
	// produced BOTH the plan this document ships and the settle module it needs.
	const settle = options.armEmission && selfWake ? boot?.settle : undefined;
	const resumerScript =
		browserTriggers && resumeModuleUrl
			? renderInlineResumerScript(
					settle
						? renderPrerenderInlineResumerSource(settle.boot, eventNames)
						: boot
							? renderPrerenderInlineResumerSource(
									selfWake ? boot.prerenderSelfWake : boot.prerender,
									eventNames,
								)
							: createPrerenderInlineResumerSource(eventNames, resumeModuleUrl),
					options.nonce,
					resumeModuleUrl,
					selfWake && !settle,
					settle?.moduleUrl,
					// The precompiled self-wake variant already carries the self-wake
					// body; only the authored fallback appends it separately.
					!boot,
					false,
					deferredTriggerSource(listened) +
						createInlineGlobalRelaySource(
							eventNames,
							artifactInlineResumerSources(component)?.globalRelay,
						) +
						dragSources(eventNames, browserEvents(listened), artifactInlineResumerSources(component)) +
						storageWakeSource(state, resumeModuleUrl, wakes, !selfWake) +
						sharedWakeSource(state) +
						returnWakeSource(view, resumeModuleUrl, wakes) +
						createInlineFieldCaptureSource(
							browserEvents(listened),
							artifactInlineResumerSources(component)?.fieldCapture,
						) +
						createInlineRefilledFieldsSource(
							browserEvents(listened),
							artifactInlineResumerSources(component)?.refilledFields,
							// The browser fills a pending block in without marks.
							!selfWake,
						),
					artifactInlineResumerSources(component)?.defer,
					wakes,
				)
			: '';

	const head = [
		renderStorageSeedScript(artifactStorageSeeds(component), options.nonce),
		renderHeadInjections(artifactHeadInjections(component), options.nonce),
		renderModulePreloadLinks(modulePreloads, options.nonce),
	]
		.filter(Boolean)
		.join('');
	const policyTable = createSyncPolicyTable();
	const container = renderContainer(
		options.containerId,
		[
			resumerScript
				? withEventHostMarks(view, output.html, policyTable, output.structure?.anchors)
				: output.html,
			options.armEmission,
			renderSyncPolicyTableScript(policyTable.policies),
			resumerScript,
		],
		resumerScript ? view.locators : [],
	);
	return { head, container };
}

// The optional render context is the per-request streaming channel: compiled
// renderSsr threads it into child renders and async runners (T107).
type LookedComputed = ProtocolStatePayload['computed'][number] & {
	readonly storageLookup?: ProtocolStorageLookup;
};

// The compiler's storage lookups a server render carries, kept off the output the page is served from.
const renderedStorageLookups = new WeakMap<SsrRenderOutput, ReadonlyMap<string, ProtocolStorageLookup>>();

export async function renderSsrOutput(
	component: SsrRenderable,
	props: unknown,
	renderContext: unknown,
): Promise<SsrRenderOutput> {
	const output = await renderSsrOutputWithLookups(component, props, renderContext).catch((error: unknown) => {
		logSavedKeysRead(error, renderContext);
		throw error;
	});
	const looked = (
		output.state?.computed as ReadonlyArray<LookedComputed> | undefined
	)?.filter((computed) => computed.storageLookup);
	if (!looked?.length) return output;
	const served = {
		...output,
		state: {
			...output.state!,
			computed: (output.state!.computed as ReadonlyArray<LookedComputed>).map((computed) => {
				const { storageLookup: _, ...served } = computed;
				return served;
			}),
		},
	};
	renderedStorageLookups.set(served, new Map(looked.map((computed) => [computed.graphNodeId, computed.storageLookup!])));
	return served;
}

async function renderSsrOutputWithLookups(
	component: SsrRenderable,
	props: unknown,
	renderContext: unknown,
): Promise<SsrRenderOutput> {
	assertPageRenderable(component);
	// The server has no emitted source module to write the roster loader, and a
	// count is answered through it on this side too.
	(globalThis as RosterResumeHost).__marklessRosterResume ??= () =>
		import('./fns/roster-resume.ts');
	// One position counter per render, minted here because this is the one place
	// a served page's render context is made.
	const context = marklessSsrRosterPositionContext(renderContext);
	if (typeof component === 'function') {
		return marklessSsrRosterCounted(
			context,
			await marklessSsrDeferredCounted(
				context,
				await (component as (props?: unknown, renderContext?: unknown) => SsrRenderOutput)(
					props,
					context,
				),
			),
		);
	}
	if (component && typeof component.renderSsr === 'function') {
		return marklessSsrRosterCounted(
			context,
			await marklessSsrDeferredCounted(
				context,
				await (
					component.renderSsr as (
						props?: unknown,
						renderContext?: unknown,
					) => SsrRenderOutput
				)(props, context),
			),
		);
	}
	throw new TypeError('renderToString(App) requires a compiled TSUI artifact.');
}

/**
 * The count-spending expressions this render handed over unevaluated. They are
 * answered first: the placeholder resolver that runs after them only has plain
 * count reads left to replace.
 */
async function marklessSsrDeferredCounted<Surface extends SsrRenderOutput>(
	renderContext: unknown,
	surface: Surface,
): Promise<Surface> {
	const seeds = (renderContext as { readonly sharedSeeds?: ReadonlyMap<string, unknown> } | null)
		?.sharedSeeds;
	const deferred = marklessRosterPositions(seeds)?.deferred;
	if (!deferred || deferred.length === 0) return surface;
	const roster = await (globalThis as RosterResumeHost).__marklessRosterResume?.();
	if (!roster) throw new Error('MARKLESS_ROSTER_COUNT_UNRESOLVED');
	return roster.marklessResolveDeferredCounts(surface, deferred);
}

/**
 * Refuses a bare component part used AS A PAGE. `renderSsrOutput` is the one
 * place a surface becomes a served page - composition reaches a part through
 * `marklessSsrComponentPart` and never comes here - so the refusal costs
 * composition nothing while a part-as-page can no longer be served inert.
 */
export function assertPageRenderable(component: SsrRenderable): void {
	const partName = componentPartName(component);
	if (partName === undefined) return;
	throw new Error(
		`MARKLESS_COMPONENT_PART_AS_PAGE: "${partName}" is published as a bare render part, not a page. ` +
			`A non-root export carries none of its module's page wiring (no resume module, no preloads, no head injections), ` +
			`so a page rendered from it is served complete and inert: no client runtime is ever fetched and no gesture can dispatch. ` +
			`Render "${partName}" inside a page, or make it the module's root export - the root is published merged with the module surface.`,
	);
}

function componentPartName(component: SsrRenderable): string | undefined {
	if (typeof component !== 'object' || component === null) return undefined;
	const name = (component as Record<string, unknown>)[MARKLESS_COMPONENT_PART_BRAND];
	return typeof name === 'string' ? name : undefined;
}

export function artifactResumeModuleUrl(component: SsrRenderable): string | undefined {
	return typeof component === 'object' ? component.resumeModuleUrl : undefined;
}

function artifactPrerenderBoot(component: SsrRenderable): PrerenderBootArtifact | undefined {
	return typeof component === 'object'
		? (component as SsrRenderArtifact).prerenderBoot
		: undefined;
}

function artifactPrerenderWakeModuleUrl(component: SsrRenderable): string | undefined {
	return typeof component === 'object'
		? (component as SsrRenderArtifact & { readonly prerenderWakeModuleUrl?: string })
				.prerenderWakeModuleUrl
		: undefined;
}

function artifactModulePreloads(
	component: SsrRenderable,
): ReadonlyArray<ModulePreloadInput> | undefined {
	return typeof component === 'object' ? component.modulePreloads : undefined;
}

function artifactHeadInjections(
	component: SsrRenderable,
): ReadonlyArray<RenderHeadInjection> | undefined {
	return typeof component === 'object' ? component.headInjections : undefined;
}

function artifactStorageSeeds(
	component: SsrRenderable,
): ReadonlyArray<StorageSeedMetadata> | undefined {
	return typeof component === 'object' ? component.storageSeeds : undefined;
}

function artifactExecutionLog(component: SsrRenderable): MarklessExecutionLogMode | undefined {
	return typeof component === 'object' ? component.executionLog : undefined;
}

export function artifactInlineResumerSources(
	component: SsrRenderable,
): InlineResumerSourceVariants | undefined {
	return typeof component === 'object' ? component.inlineResumerSources : undefined;
}

function renderHeadInjections(
	injections: ReadonlyArray<RenderHeadInjection> | undefined,
	nonce: string | undefined,
): string {
	if (!injections?.length) return '';
	return injections
		.filter((injection) => injection.location === 'head')
		.map((injection) => renderHeadInjection(injection, nonce))
		.join('');
}

function renderStorageSeedScript(
	seeds: ReadonlyArray<StorageSeedMetadata> | undefined,
	nonce: string | undefined,
): string {
	if (!seeds?.length) return '';
	const nonceAttribute = nonce ? ` nonce="${escapeAttribute(nonce)}"` : '';
	// Leading-fragment seed: before the framework wakes, read each driver key
	// (fallback on miss/throw), publish it into the landing slot the runtime
	// consumes, and set the no-flash data attribute on <html>. The attribute name
	// is precomputed (sanitized) so a derived markless:<key> becomes data-markless-<key>.
	// localStorage is read first: a value too big for the cookies is only there, whatever an older cookie says.
	// Cookies that together grew past the limit lose the largest that localStorage also holds, so requests stay accepted.
	const prefix = JSON.stringify(storageCookieName(''));
	const source = `(()=>{const s=globalThis[Symbol.for(${JSON.stringify(STORAGE_SLOT_SYMBOL_KEY)})]||={},c=document.cookie.split('; ');for(const[k,d,a,f,n]of ${escapeScriptJson(JSON.stringify(seeds.map((seed) => [seed.slotKey, seed.driverKey, storageAttributeName(seed.driverKey), seed.fallback, storageCookieName(seed.driverKey)])))}){let v=null;try{v=localStorage.getItem(d)}catch{}try{const e=v===null&&c.find(e=>e.startsWith(n+'='));if(e)v=decodeURIComponent(e.slice(n.length+1))}catch{}s[k]=v??=f;document.documentElement.setAttribute(a,v)}const o=c.filter(e=>e.startsWith(${prefix})).sort((a,b)=>b.length-a.length);let t=o.join('; ').length+2;for(const e of o)if(t>${STORAGE_COOKIES_LIMIT})try{const n=e.slice(0,e.indexOf('='));if(localStorage.getItem(decodeURIComponent(n.slice(${prefix}.length)))!==null){document.cookie=n+'=;path=/;max-age=0';t-=e.length+2}}catch{}})()`;
	return `<script${nonceAttribute}>${escapeInlineScript(source)}</script>`;
}

type FormRecord = Pick<ProtocolEventRecord, 'inPlaceSubmit' | 'syncPolicy'>;

type EventLists = {
	readonly events?: ReadonlyArray<FormRecord>;
	readonly keyedRepeats?: ReadonlyArray<{
		readonly rowEvents?: ReadonlyArray<FormRecord>;
	}>;
	readonly branches?: ReadonlyArray<{ readonly armRecords?: ReadonlyArray<EventLists> }>;
	readonly asyncBoundaries?: ReadonlyArray<{
		readonly armRecords?: EventLists | ReadonlyArray<EventLists>;
	}>;
};

const sendsPost = (event: FormRecord) => event.inPlaceSubmit === 'reset' || event.inPlaceSubmit === 'keep';
const followsGet = (event: FormRecord) =>
	!!event.inPlaceSubmit &&
	!!event.syncPolicy &&
	!('branches' in event.syncPolicy) &&
	event.syncPolicy.when.type === 'submits-in-place' &&
	!!event.syncPolicy.when.methods?.includes('get');

// A form record anywhere in the page's records that passes `test`.
function hasFormRecord(lists: EventLists, test: (event: FormRecord) => boolean): boolean {
	const sets = (records: EventLists | ReadonlyArray<EventLists> | undefined) =>
		records === undefined
			? []
			: Array.isArray(records)
				? (records as ReadonlyArray<EventLists>)
				: [records as EventLists];
	const inside = (records: EventLists | ReadonlyArray<EventLists> | undefined) =>
		sets(records).some((set) => hasFormRecord(set, test));
	return (
		!!lists.events?.some(test) ||
		!!lists.keyedRepeats?.some((repeat) => repeat.rowEvents?.some(test)) ||
		!!lists.branches?.some((branch) => inside(branch.armRecords)) ||
		!!lists.asyncBoundaries?.some((boundary) => inside(boundary.armRecords))
	);
}

// The checks the boot runs on submit, carried only by a page with a form the runtime sends in place or whose GET it follows.
export function inPlaceFormChecksSource(
	lists: EventLists,
	sources: InlineResumerSourceVariants | undefined,
): string {
	return (
		(hasFormRecord(lists, sendsPost) ? createInlineInPlaceCheckSource(sources?.inPlaceCheck) : '') +
		(hasFormRecord(lists, followsGet)
			? createInlineInPlaceNavigationSource(sources?.inPlaceNavigation)
			: '')
	);
}

// Only app-scoped instances are shared with other containers; container and subtree instances are a container's own.
function sharedWakeSource(state: ProtocolStatePayload): string {
	return (state.sharedDefinitions ?? []).some(
		(definition) => definition.scope !== 'subtree' && definition.scope !== 'container',
	)
		? createInlineResumerSharedWakeSource(
				PROTOCOL_SHARED_INSTANCES_PROPERTY,
				PROTOCOL_SHARED_INSTANCES_VERSION,
				CONTAINER_ATTRIBUTE,
			)
		: '';
}

function returnWakeSource(
	view: ProtocolViewPayload,
	resumeModuleUrl: string | undefined,
	wakes: InlineWakeSources | undefined,
): string {
	return Object.keys(view.asyncRunners ?? {}).length > 0 ||
		view.asyncBoundaries.some((boundary) => boundary.asyncReads.some((read) => !!read.runnerSymbolId))
		? createInlineResumerReturnWakeSource(resumeModuleUrl, CONTAINER_REASK_PROPERTY, wakes)
		: '';
}

// Each storage cell's slot key, the value this render gave it when the page corrects one at idle, and its key.
function storageWakeSource(
	state: ProtocolStatePayload,
	resumeModuleUrl: string | undefined,
	wakes: InlineWakeSources | undefined,
	// 'unpainted': only when the head script did not paint the saved values in.
	corrects: boolean | 'unpainted',
): string {
	const cells = (state.storage ?? []).map((record) => [
		storageSlotEntryKeyFromGraphNodeId(record.graphNodeId),
		(corrects
			? renderedCellValue(state.cells.find((cell) => cell.graphNodeId === record.graphNodeId))
			: undefined) ?? null,
		record.key,
	]);
	if (cells.length === 0) return '';
	return createInlineResumerStorageWakeSource(
		resumeModuleUrl,
		STORAGE_SLOT_SYMBOL_KEY,
		escapeScriptJson(JSON.stringify(cells)),
		wakes,
		cells.some((cell) => cell[1] !== null),
		corrects === 'unpainted' ? STORAGE_PAINTED_PROPERTY : undefined,
	);
}

function renderedCellValue(
	cell: ProtocolStatePayload['cells'][number] | undefined,
): string | undefined {
	if (typeof cell?.directValue === 'string') return cell.directValue;
	const value = cell?.value;
	if (typeof value === 'string') return value;
	const root = (value as { readonly root?: unknown } | undefined)?.root;
	return typeof root === 'string' ? root : undefined;
}

function renderHeadInjection(injection: RenderHeadInjection, nonce: string | undefined): string {
	const attributes = { ...injection.attributes };
	if (nonce && (injection.tag === 'script' || injection.tag === 'style') && !attributes.nonce) {
		attributes.nonce = nonce;
	}
	const renderedAttributes = Object.entries(attributes)
		.map(([name, value]) => `${name}="${escapeAttribute(value)}"`)
		.join(' ');
	const suffix = renderedAttributes ? ` ${renderedAttributes}` : '';
	if (injection.tag === 'link') return `<${injection.tag}${suffix}>`;
	const children = injection.children ?? '';
	return `<${injection.tag}${suffix}>${injection.tag === 'style' ? escapeInlineStyle(children) : escapeInlineScript(children)}</${injection.tag}>`;
}

function renderModulePreloadLinks(
	preloads: ReadonlyArray<ModulePreloadInput> | undefined,
	nonce: string | undefined,
): string {
	if (!preloads?.length) return '';

	const seen = new Set<string>();
	const links: string[] = [];
	for (const preload of preloads) {
		const entry = typeof preload === 'string' ? { href: preload } : preload;
		if (!entry.href || seen.has(entry.href)) continue;
		seen.add(entry.href);

		const attributes = [
			'rel="modulepreload"',
			`href="${escapeAttribute(entry.href)}"`,
			`crossorigin="${escapeAttribute(entry.crossOrigin ?? 'anonymous')}"`,
			entry.fetchPriority ? `fetchpriority="${entry.fetchPriority}"` : '',
			nonce ? `nonce="${escapeAttribute(nonce)}"` : '',
		].filter(Boolean);
		links.push(`<link ${attributes.join(' ')}>`);
	}
	return links.join('');
}

function hasBrowserTriggers(view: ProtocolViewPayload, state: ProtocolStatePayload): boolean {
	return (
		(state.storage?.length ?? 0) > 0 ||
		// A page that only reads a shared() instance still binds to its live value after a swap or another container's write.
		hasLiveSharedDefinitions(state) ||
		view.events.some(protocolEventDispatchesMarkless) ||
		state.computed.some(
			(computed) =>
				computed.async === false &&
				typeof (computed as { readonly deriveSymbolId?: unknown }).deriveSymbolId ===
					'string',
		) ||
		view.behaviors.some((behavior) => !!behavior.symbolId) ||
		Object.keys(view.asyncRunners ?? {}).length > 0 ||
		view.asyncBoundaries.some((boundary) =>
			boundary.asyncReads.some((read) => !!read.runnerSymbolId),
		) ||
		// Keyed repeat row events live on rowEvents, not view.events.
		(view.keyedRepeats ?? []).some((repeat) => repeat.rowEvents.length > 0) ||
		// Branch and async boundary arm events live on armRecords, not view.events (D3).
		(view.branches ?? []).some((branch) => branchEventNames(branch).length > 0) ||
		view.asyncBoundaries.some((boundary) => armEventNames(boundary.armRecords).length > 0)
	);
}

function hasUnsettledAsyncBoundaryRunner(
	view: ProtocolViewPayload,
	state: ProtocolStatePayload,
): boolean {
	const runners = { ...view.asyncRunners };
	const reachable = new Set<string>();
	for (const boundary of view.asyncBoundaries) {
		for (const read of boundary.asyncReads) {
			reachable.add(read.graphNodeId);
			if (read.runnerSymbolId) runners[read.graphNodeId] ??= read.runnerSymbolId;
		}
	}
	const computedByGraphNode = new Map(
		state.computed.map((computed) => [computed.graphNodeId, computed]),
	);
	for (const graphNodeId of reachable) {
		const computed = computedByGraphNode.get(graphNodeId);
		if (!computed) continue;
		if (runners[graphNodeId]) {
			const status = computed.snapshot?.status;
			if (status !== 'fulfilled' && status !== 'rejected') return true;
		}
		for (const dependency of computed.dependencies ?? []) reachable.add(dependency.graphNodeId);
	}
	return false;
}

type ArmEvent = Pick<ProtocolEventRecord, 'eventName' | 'action' | 'syncPolicy'> & FieldReads & GestureEvent & Refill;
type ArmEvents = { readonly events: ArmEvent[]; readonly rowEvents: ArmEvent[] };

// Every event an arm can paint: its own, its rows', and those of each @if and @try block inside it.
// CSR-composed pages may still carry the compile-time per-arm array, which is not wake-relevant.
function armEvents(
	armRecords: ProtocolArmRecordSet | ReadonlyArray<unknown> | undefined,
	found: ArmEvents = { events: [], rowEvents: [] },
): ArmEvents {
	if (!armRecords || Array.isArray(armRecords)) return found;
	const set = armRecords as ProtocolArmRecordSet;
	found.events.push(...(set.events ?? []));
	for (const repeat of set.keyedRepeats ?? []) found.rowEvents.push(...repeat.rowEvents);
	for (const branch of set.branches ?? []) branchEvents(branch, found);
	for (const boundary of set.asyncBoundaries ?? []) armEvents(boundary.armRecords, found);
	return found;
}

// An @if's events are on the page whenever one of its arms is: the compiler's per-arm plan, and the arm an escalating branch served.
function branchEvents(
	branch: {
		readonly armRecords?: ReadonlyArray<{ readonly events: ReadonlyArray<ArmEvent> }>;
		readonly servedArmRecords?: ProtocolArmRecordSet;
	},
	found: ArmEvents = { events: [], rowEvents: [] },
): ArmEvents {
	for (const arm of branch.armRecords ?? []) found.events.push(...arm.events);
	return armEvents(branch.servedArmRecords, found);
}

const eventNamesOf = ({ events, rowEvents }: ArmEvents): ReadonlyArray<string> => [
	...events.filter(protocolEventDispatchesMarkless).map((event) => event.eventName),
	...rowEvents.map((event) => event.eventName),
];
export const armEventNames = (armRecords: Parameters<typeof armEvents>[0]) =>
	eventNamesOf(armEvents(armRecords));
const branchEventNames = (branch: Parameters<typeof branchEvents>[0]) =>
	eventNamesOf(branchEvents(branch));

// A streamed arm can bring the page's first document or window owner, after the shell chose its relays.
export function armGlobalRelaySource(
	armRecords: ProtocolArmRecordSet,
	sources: InlineResumerSourceVariants | undefined,
): string {
	return createInlineGlobalRelaySource(armEventNames(armRecords), sources?.globalRelay);
}

const dragSources = (
	eventNames: ReadonlyArray<string>,
	events: ReadonlyArray<ArmEvent>,
	sources: InlineResumerSourceVariants | undefined,
) =>
	createInlineDragDataSource(eventNames, sources?.dragData, sources?.wakes?.moduleLoader) +
	createInlineLateCaptureSource(events, sources?.lateCapture);

// A streamed arm can bring the page's first drag.
export function armDragSources(
	armRecords: ProtocolArmRecordSet,
	sources: InlineResumerSourceVariants | undefined,
): string {
	const { events, rowEvents } = armEvents(armRecords);
	return dragSources(armEventNames(armRecords), [...events, ...rowEvents], sources);
}

// A streamed arm can bring the page's first handler that reads its field.
export function armFieldCaptureSource(
	armRecords: ProtocolArmRecordSet,
	sources: InlineResumerSourceVariants | undefined,
): string {
	const { events, rowEvents } = armEvents(armRecords);
	return createInlineFieldCaptureSource([...events, ...rowEvents], sources?.fieldCapture);
}

function browserEvents(view: ProtocolViewPayload): ReadonlyArray<ArmEvent> {
	const found: ArmEvents = { events: [...view.events], rowEvents: [] };
	for (const repeat of view.keyedRepeats ?? []) found.rowEvents.push(...repeat.rowEvents);
	for (const branch of view.branches ?? []) branchEvents(branch, found);
	for (const boundary of view.asyncBoundaries) armEvents(boundary.armRecords, found);
	return [...found.events, ...found.rowEvents];
}

// A child's @if in a @try arm is filed under that arm; its painted arm is on the page as much as the arm's own events are.
function boundaryArmBranches(
	boundaries: ProtocolViewPayload['asyncBoundaries'],
): NonNullable<ProtocolViewPayload['branches']> {
	return boundaries.flatMap((boundary) => {
		const armRecords = boundary.armRecords as
			| ProtocolArmRecordSet
			| ReadonlyArray<unknown>
			| undefined;
		return armRecords && !Array.isArray(armRecords)
			? ((armRecords as ProtocolArmRecordSet).branches ?? []).filter(
					(branch) =>
						(branch as { readonly servedArmRecords?: unknown }).servedArmRecords,
				)
			: [];
	}) as NonNullable<ProtocolViewPayload['branches']>;
}

type PaintedArmBranch = {
	readonly id: string;
	readonly takenArm?: number;
	readonly armRecords?: ReadonlyArray<{
		readonly events: ReadonlyArray<ArmEvent & { readonly hostPath: ReadonlyArray<number> }>;
	}>;
};

// The plain @if blocks a @try arm painted, its nested @try blocks' included; each addresses hosts from its own painted arm.
function paintedArmBranches(
	armRecords: ProtocolArmRecordSet | ReadonlyArray<unknown> | undefined,
): ReadonlyArray<PaintedArmBranch> {
	if (!armRecords || Array.isArray(armRecords)) return [];
	const set = armRecords as ProtocolArmRecordSet;
	return [
		...(
			(set.branches ?? []) as ReadonlyArray<
				PaintedArmBranch & { readonly servedArmRecords?: unknown }
			>
		).filter((branch) => !branch.servedArmRecords),
		...(set.asyncBoundaries ?? []).flatMap((boundary) =>
			paintedArmBranches(boundary.armRecords),
		),
	];
}

// A read's authored `source` text only feeds dev tooling and the execution log; a `never` page serves none.
export function withoutReadSources<Value>(value: Value): Value {
	if (Array.isArray(value)) return value.map(withoutReadSources) as Value;
	if (!value || typeof value !== 'object') return value;
	const record = value as Record<string, unknown>;
	const read = typeof record.source === 'string' && 'graphNodeId' in record && 'path' in record;
	const copy: Record<string, unknown> = {};
	for (const key in record)
		if (!(read && key === 'source')) setDataField(copy, key, withoutReadSources(record[key]));
	return copy as Value;
}

// The browser only ever locates a host a top-level record names; arm record sets carry their own locators.
export function withNamedHostLocators(view: ProtocolViewPayload): ProtocolViewPayload {
	const named = new Set<string>();
	for (const record of [
		...view.events,
		...view.domUpdates,
		...view.behaviors,
		...view.elementHandles,
	])
		named.add(record.hostNodeId);
	for (const repeat of view.keyedRepeats ?? []) {
		named.add(repeat.parentHostNodeId);
		if (repeat.ownerHostNodeId) named.add(repeat.ownerHostNodeId);
	}
	for (const branch of view.branches ?? [])
		for (const site of branch.idrefSites ?? []) named.add(site.hostNodeId);
	const locators = view.locators.filter((locator) => named.has(locator.hostNodeId));
	return locators.length === view.locators.length ? view : { ...view, locators };
}

type EventHostMarks = Map<number, ProtocolEventHostEntry[]>;
const DEFERRED_EVENT_NAMES: ReadonlyArray<string> = [
	PROTOCOL_VISIBLE_EVENT_NAME,
	PROTOCOL_IDLE_EVENT_NAME,
];

/** Collects a container's conditional sync policies into its table, one row per distinct policy. */
export function createSyncPolicyTable(): {
	readonly policies: ProtocolSyncPolicy[];
	readonly entry: (policy: ProtocolSyncPolicy | undefined) => ProtocolEventHostEntry['policy'];
	readonly policyOf: (entry: ProtocolEventHostEntry['policy']) => ProtocolSyncPolicy | undefined;
} {
	const policies: ProtocolSyncPolicy[] = [];
	const rows = new Map<string, number>();
	return {
		policies,
		entry(policy) {
			if (!policy || syncPolicyNeverActs(policy)) return undefined;
			const constant = constantSyncPolicyCode(policy);
			if (constant) return constant;
			const key = JSON.stringify(policy);
			let row = rows.get(key);
			if (row === undefined) rows.set(key, (row = policies.push(policy) - 1));
			return row;
		},
		policyOf(entry) {
			if (typeof entry === 'number') return policies[entry];
			// An in-place form's check cannot be combined with another policy.
			if (entry !== 'p' && entry !== 's' && entry !== 'ps') return undefined;
			return {
				when: { type: 'constant-truthy', value: true },
				actions: [
					...(entry.includes('p') ? (['preventDefault'] as const) : []),
					...(entry.includes('s') ? (['stopPropagation'] as const) : []),
				],
			};
		},
	};
}

function addEventHostEntry(marks: EventHostMarks, index: number, entry: ProtocolEventHostEntry) {
	const entries = marks.get(index);
	if (!entries) return void marks.set(index, [entry]);
	const same = entries.findIndex((candidate) => candidate.name === entry.name);
	// One entry per event name: the element's own record outranks a scope it also is.
	if (same < 0) return void entries.push(entry);
	const held = entries[same]!;
	entries[same] = {
		...held,
		...(held.ref === undefined && entry.ref !== undefined ? { ref: entry.ref } : {}),
		...(held.policy === undefined && entry.policy !== undefined
			? { policy: entry.policy }
			: {}),
	};
}

type MarkedEvent = Refill & { readonly eventName: string };

function notePutBack(marks: EventHostMarks, index: number, event: MarkedEvent) {
	if (putsRefillBack(event)) addEventHostEntry(marks, index, { name: PUTS_BACK_ATTRIBUTE });
}

function addRecordMarks(
	marks: EventHostMarks,
	index: number,
	event: MarkedEvent,
	policy: ProtocolEventHostEntry['policy'],
) {
	notePutBack(marks, index, event);
	if (policy !== undefined) addEventHostEntry(marks, index, { name: event.eventName, policy });
}

type ServedRepeat = Pick<
	NonNullable<ProtocolViewPayload['keyedRepeats']>[number],
	'id' | 'parentHostNodeId' | 'rowStartOffset' | 'rowEndOffset' | 'rowEvents' | 'rowTemplate'
>;
type ServedAnchors = NonNullable<SsrRenderOutput['structure']>['anchors'];

const childLists = new WeakMap<object, number[][]>();

// A row's submit or keydown is cancelled before any code loads only if every served row host carries its policy.
function addRowPolicyMarks(
	marks: EventHostMarks,
	tree: ReturnType<typeof servedElementTree>,
	parent: number,
	repeat: ServedRepeat,
	policyTable: ReturnType<typeof createSyncPolicyTable>,
	anchors: ServedAnchors,
) {
	const cancelling = repeat.rowEvents.flatMap((event) => {
		const policy = policyTable.entry(event.syncPolicy);
		return policy === undefined && !putsRefillBack(event) ? [] : [{ ...event, policy }];
	});
	for (const event of cancelling) {
		const { arm, hostPath } = event;
		const branch = arm && repeat.rowTemplate?.branchSlots?.[arm.slot];
		if (arm && !branch) notePutBack(marks, parent, event);
		if (!branch) continue;
		// The render left one anchor per row, with the arm that row shows.
		const id = repeat.id.slice(0, repeat.id.lastIndexOf('repeat:')) + branch.branchId;
		for (const anchor of anchors) {
			if (anchor.id !== id || anchor.arm !== arm.arm) continue;
			const painted = servedElementTree(anchor.html);
			const host = servedElementAt(painted, painted.addressSteps[0], hostPath);
			if (host !== undefined) addRecordMarks(marks, anchor.elementStart + host, event, event.policy);
		}
	}
	const events = cancelling.filter((event) => !event.arm);
	// Rows that cannot be told from what stands beside them are marked as one.
	if (repeat.rowEndOffset === undefined) return events.forEach((event) => notePutBack(marks, parent, event));
	if (!events.length) return;
	const rows = servedChildren(tree, parent);
	for (const row of rows.slice(repeat.rowStartOffset ?? 0, rows.length - repeat.rowEndOffset))
		for (const event of events) {
			const host = event.hostPath.length
				? servedElementAt(tree, tree.addressSteps[row], event.hostPath)
				: row;
			if (host !== undefined) addRecordMarks(marks, host, event, event.policy);
		}
}

function servedChildren(tree: ReturnType<typeof servedElementTree>, of: number): number[] {
	let lists = childLists.get(tree);
	if (!lists) {
		lists = tree.elements.map(() => [] as number[]);
		tree.elements.forEach((element, index) => index && lists!.at(element.parent)!.push(index));
		childLists.set(tree, lists);
	}
	return lists[of]!;
}

// The arm a plain @if painted, whose records address hosts from the steps between its anchors.
function addPaintedArmPolicyMarks(
	marks: EventHostMarks,
	tree: ReturnType<typeof servedElementTree>,
	branch: NonNullable<ProtocolViewPayload['branches']>[number],
	policyTable: ReturnType<typeof createSyncPolicyTable>,
) {
	const taken = (branch as { readonly takenArm?: number }).takenArm;
	const set = taken === undefined ? undefined : branch.armRecords?.[taken];
	const steps = tree.blockSteps.get(branch.startAnchor.index);
	if (!set || !steps) return;
	for (const event of set.events) {
		const policy = policyTable.entry(event.syncPolicy);
		const host = servedElementAt(tree, steps, event.hostPath);
		if (host !== undefined) addRecordMarks(marks, host, event, policy);
	}
}

function writeEventHostMarks(
	html: string,
	nameEnds: ReadonlyArray<number>,
	marks: EventHostMarks,
	refills = false,
) {
	const attributes = new Map<number, { readonly names: string; readonly heard: string }>();
	for (const [index, entries] of marks) {
		const heard = formatEventHostEntries(entries.filter((entry) => entry.name !== PUTS_BACK_ATTRIBUTE));
		const names = [
			...(refills && entries.some((entry) => entry.name === PUTS_BACK_ATTRIBUTE) ? [PUTS_BACK_ATTRIBUTE] : []),
			...(heard ? [PROTOCOL_EVENT_HOST_ATTRIBUTE] : []),
		].join(' ');
		if (names) attributes.set(index, { names, heard });
	}
	return withElementAttributes(
		html,
		nameEnds,
		(index) => attributes.get(index)!.names,
		new Map([...attributes].map(([index, { heard }]) => [index, heard])),
	);
}

/**
 * Writes the `m:on` attribute on every served event host: a top-level record by
 * its index in `events`, a keyed repeat parent as the scope of its rows' events,
 * and a host in a served arm by the policy its record carries.
 */
export function withEventHostMarks(
	view: Pick<
		ProtocolViewPayload,
		'locators' | 'events' | 'asyncBoundaries' | 'branches' | 'keyedRepeats'
	>,
	html: string,
	policyTable: ReturnType<typeof createSyncPolicyTable>,
	anchors: ServedAnchors = [],
	refills = true,
): string {
	const { tree, marks } = eventHostMarks(view, html, policyTable, anchors);
	return writeEventHostMarks(html, tree.nameEnds, marks, refills);
}

type HostView = Parameters<typeof withEventHostMarks>[0];

function eventHostMarks(
	view: HostView,
	html: string,
	policyTable: ReturnType<typeof createSyncPolicyTable>,
	anchors: ServedAnchors,
) {
	const tree = servedElementTree(html);
	const marks: EventHostMarks = new Map();
	const indexes = (locators: ReadonlyArray<{ hostNodeId: string; index: number }>) =>
		new Map(locators.map((locator) => [locator.hostNodeId, locator.index]));
	const shell = indexes(view.locators);
	view.events.forEach((event, ref) => {
		const index = shell.get(event.hostNodeId);
		if (index === undefined) return;
		const dispatches = protocolEventDispatchesMarkless(event);
		// A deferred trigger no listener raises is claimed by its ref alone, so a delegated one is not written.
		if (!dispatches && DEFERRED_EVENT_NAMES.includes(event.eventName)) return;
		notePutBack(marks, index, event);
		const policy = policyTable.entry(event.syncPolicy);
		// A GET form's policy follows it as a link and leaves nothing to dispatch, so its submit wakes no runtime.
		addEventHostEntry(marks, index, {
			name: event.eventName,
			ref: dispatches && event.inPlaceSubmit !== 'navigate' ? ref : PROTOCOL_EVENT_HOST_DELEGATED_REF,
			...(policy === undefined ? {} : { policy }),
		});
	});
	for (const repeat of view.keyedRepeats ?? []) {
		const index = shell.get(repeat.parentHostNodeId);
		if (index === undefined) continue;
		for (const event of repeat.rowEvents)
			addEventHostEntry(marks, index, { name: event.eventName });
		addRowPolicyMarks(marks, tree, index, repeat, policyTable, anchors);
	}
	for (const [anchor, records] of [
		...view.asyncBoundaries.map(
			(boundary) => [boundary.startAnchor, boundary.armRecords] as const,
		),
		...(view.branches ?? []).map(
			(branch) => [branch.startAnchor, branch.servedArmRecords] as const,
		),
	]) {
		if (!records || Array.isArray(records)) continue;
		const set = records as ProtocolArmRecordSet;
		const offset = tree.commentElementIndexes[anchor.index];
		if (offset === undefined) continue;
		const arm = indexes(set.locators);
		for (const event of set.events ?? []) {
			const policy = policyTable.entry(event.syncPolicy);
			const index = arm.get(event.hostNodeId);
			if (index !== undefined) addRecordMarks(marks, offset + index, event, policy);
		}
		for (const repeat of set.keyedRepeats ?? []) {
			const index = arm.get(repeat.parentHostNodeId);
			if (index !== undefined)
				addRowPolicyMarks(marks, tree, offset + index, repeat, policyTable, anchors);
		}
	}
	// Placed from where the render put the @if within its arm, counted from the arm's own anchor.
	const placedAt = (kind: string, id: string) =>
		anchors.find((candidate) => candidate.kind === kind && candidate.id === id)?.elementStart;
	for (const boundary of view.asyncBoundaries) {
		const armStart = placedAt('async', boundary.id);
		const offset = tree.commentElementIndexes[boundary.startAnchor.index];
		if (armStart === undefined || offset === undefined) continue;
		for (const branch of boundaryArmBranches([boundary])) {
			const branchStart = placedAt('branch', branch.id);
			if (branchStart === undefined) continue;
			const set = branch.servedArmRecords!;
			const arm = indexes(set.locators);
			for (const event of set.events) {
				const policy = policyTable.entry(event.syncPolicy);
				const index = arm.get(event.hostNodeId);
				if (index !== undefined)
					addRecordMarks(marks, offset + branchStart - armStart + index, event, policy);
			}
		}
		for (const branch of paintedArmBranches(boundary.armRecords)) {
			const anchor = anchors.find(
				(candidate) => candidate.kind === 'arm-branch' && candidate.id === branch.id,
			);
			const set =
				branch.takenArm === undefined ? undefined : branch.armRecords?.[branch.takenArm];
			if (!anchor || !set) continue;
			const painted = servedElementTree(anchor.html);
			for (const event of set.events) {
				const policy = policyTable.entry(event.syncPolicy);
				const host = servedElementAt(painted, painted.addressSteps[0], event.hostPath);
				if (host !== undefined)
					addRecordMarks(marks, offset + anchor.elementStart - armStart + host - 1, event, policy);
			}
		}
	}
	for (const branch of view.branches ?? [])
		if (!branch.servedArmRecords) addPaintedArmPolicyMarks(marks, tree, branch, policyTable);
	addEnclosingPolicies(marks, tree, policyTable);
	return { tree, marks };
}

// In document order, so the host around an entry already says what the hosts around it do.
function addEnclosingPolicies(
	marks: EventHostMarks,
	tree: ReturnType<typeof servedElementTree>,
	policyTable: ReturnType<typeof createSyncPolicyTable>,
) {
	for (const index of [...marks.keys()].sort((a, b) => a - b)) {
		const entries = marks.get(index)!;
		entries.forEach((entry, at) => {
			if (entry.ref === PROTOCOL_EVENT_HOST_DELEGATED_REF) return;
			if (entry.ref === undefined && entry.policy === undefined) return;
			const outer = policyTable.policyOf(
				enclosingHost(tree.elements, marks, index, entry.name)?.entry.policy,
			);
			if (!outer) return;
			const inner = policyTable.policyOf(entry.policy);
			if (entry.policy !== undefined && !inner) return;
			const through = throughPolicies(inner, outer);
			if (through !== inner) entries[at] = { ...entry, policy: policyTable.entry(through) };
		});
	}
}

/**
 * A streamed arm's events with what the hosts around them do to the press, and the marks of its rows' hosts: the
 * stream boot reads only the arm's own records, up to the first policy it finds.
 */
export function withPoliciesAroundArm(
	armRecords: ProtocolArmRecordSet,
	output: Pick<SsrRenderOutput, 'html' | 'structure'>,
	view: ProtocolViewPayload,
	boundaryId: string,
): { readonly armRecords: ProtocolArmRecordSet; readonly rowMarks?: EventHostMarks } {
	if (!hasSyncPolicies(view) && !browserEvents(view).some(putsRefillBack)) return { armRecords };
	const table = createSyncPolicyTable();
	const policies = new Map<ProtocolEventHostEntry['policy'], ProtocolSyncPolicy>();
	const policyTable: typeof table = {
		...table,
		entry(policy) {
			const code = table.entry(policy);
			if (policy && code !== undefined && !policies.has(code)) policies.set(code, policy);
			return code;
		},
	};
	const anchors = output.structure?.anchors ?? [];
	const { tree, marks } = eventHostMarks(view, output.html, policyTable, anchors);
	const boundary = view.asyncBoundaries.find((candidate) => candidate.id === boundaryId);
	const start = boundary && tree.commentElementIndexes[boundary.startAnchor.index];
	const arm = anchors.find((anchor) => anchor.kind === 'async' && anchor.id === boundaryId);
	if (start === undefined || !arm) return { armRecords };
	const end = start + arm.elementEnd - arm.elementStart;
	const placed = new Map(armRecords.locators.map((locator) => [locator.hostNodeId, locator.index]));
	const own = new Set(armRecords.events.map((event) => `${placed.get(event.hostNodeId)} ${event.eventName}`));
	const rowMarks: EventHostMarks = new Map();
	const rowPolicies: Record<string, ProtocolSyncPolicy> = {};
	for (const [index, entries] of marks) {
		if (index < start || index >= end) continue;
		for (const { name, policy: code } of entries) {
			if (name === PUTS_BACK_ATTRIBUTE) addEventHostEntry(rowMarks, index - start + 1, { name });
			const policy = policies.get(code);
			if (!policy || own.has(`${index - start} ${name}`)) continue;
			// Named by its boundary, since an arm streamed into this one later lies between the same anchors.
			const key =
				code === 'p' || code === 's' || code === 'ps'
					? code
					: (`a${boundaryId.replace(/\W+/g, '_')}_${[...policies.keys()].indexOf(code)}` as const);
			rowPolicies[key] = policy;
			addEventHostEntry(rowMarks, index - start + 1, { name, policy: key });
		}
	}
	const withPolicies: ProtocolArmRecordSet = {
		...armRecords,
		...(Object.keys(rowPolicies).length ? { rowPolicies } : {}),
		events: armRecords.events.map((event) => {
			const index = placed.get(event.hostNodeId);
			if (index === undefined || !protocolEventDispatchesMarkless(event)) return event;
			const around = enclosingHost(tree.elements, marks, start + index, event.eventName);
			const inArm = !!around && around.index >= start && around.index < end;
			// The stream boot itself goes on from a host without a policy to the next one in the arm.
			if (!around || (inArm && !event.syncPolicy)) return event;
			const syncPolicy = throughPolicies(
				event.syncPolicy,
				policyTable.policyOf(around.entry.policy),
			);
			return syncPolicy === event.syncPolicy ? event : { ...event, syncPolicy };
		}),
	};
	return { armRecords: withPolicies, rowMarks };
}

/**
 * The same marks for one arm's html streamed on its own: its locators count from
 * the arm's first element and each ref indexes the arm's own events, whose
 * records its executor reads policies from.
 */
export function withArmEventHostMarks(
	armRecords: ProtocolArmRecordSet,
	html: string,
	rowMarks?: EventHostMarks,
	refills = false,
): string {
	const marks: EventHostMarks = new Map(rowMarks);
	const indexes = new Map(
		armRecords.locators.map((locator) => [locator.hostNodeId, locator.index]),
	);
	(armRecords.events ?? []).forEach((event, ref) => {
		const index = indexes.get(event.hostNodeId);
		if (index === undefined) return;
		addEventHostEntry(marks, index + 1, {
			name: event.eventName,
			ref: protocolEventDispatchesMarkless(event) ? ref : PROTOCOL_EVENT_HOST_DELEGATED_REF,
		});
	});
	return writeEventHostMarks(html, servedElementTree(html).nameEnds, marks, refills);
}

// The served encoding with the state's cells left a plain list, which a prerendered page's head script edits.
function encodeWithPlainCells<T extends object>(type: 'markless/state' | 'markless/view', payload: T): T {
	const encoded = encodeProtocolPayloadLists(type, payload);
	const cells = (payload as { readonly cells?: unknown }).cells;
	return type === 'markless/state' && !Array.isArray((encoded as { readonly cells?: unknown }).cells)
		? ({ ...encoded, cells } as T)
		: encoded;
}

// The page answers a guard before any decoder loads, so a list a guard reads a worked-out value from stays plain.
function encodeForGuards(view: ProtocolViewPayload, encode: PayloadListEncoder): PayloadListEncoder {
	const reads = new Set(viewSyncPolicies(view).flatMap(syncPolicyGraphNodeIds));
	if (reads.size === 0) return encode;
	return (type, payload) => {
		const encoded = encode(type, payload);
		const { computed } = payload as { readonly computed?: ProtocolStatePayload['computed'] };
		return type === 'markless/state' && computed?.some((record) => reads.has(record.graphNodeId))
			? { ...encoded, computed }
			: encoded;
	};
}

// What a page's inline scripts are built from; a page rendered for another saved value must agree on it.
function storagePaintWiring(
	state: ProtocolStatePayload,
	view: ProtocolViewPayload,
	sources: InlineResumerSourceVariants | undefined,
): string {
	return JSON.stringify([
		inlineResumerPage(view),
		elementEventNames(view),
		deferredTriggerSource(view),
		inPlaceFormChecksSource(view, sources),
		hasSyncPolicies(view),
		hasGraphSyncPolicies(view),
		servesGuardTable(view),
		sharedWakeSource(state),
		Object.keys(view.asyncRunners ?? {}),
		hasUnsettledAsyncBoundaryRunner(view, state),
	]);
}

function renderSyncPolicyTableScript(policies: ReadonlyArray<ProtocolSyncPolicy>): string {
	// Each row's guard differs only in the row it names; only a page whose guards read the graph has the code to unpack them.
	const served = policies.some(syncPolicyReadsGraph) ? encodeRecordTemplates(policies) : policies;
	return policies.length
		? `<script type="${PROTOCOL_SYNC_POLICY_TABLE_TYPE}">${escapeScriptJson(JSON.stringify(served))}</script>`
		: '';
}

function hasEvent(view: ProtocolViewPayload, eventName: string): boolean {
	return view.events.some((event) => event.eventName === eventName);
}

// Each deferred lane ships only when the page's records name its event; a visible or idle record in an arm or row hands the container to the runtime.
function deferredTriggerSource(view: ProtocolViewPayload): string {
	const nested = deferredEventNames({ ...view, events: [] });
	const lane = (name: 'visible' | 'idle', eventName: string) => {
		const ownsRoot = nested.includes(eventName);
		return hasEvent(view, eventName) || ownsRoot
			? createInlineDeferTriggerSource(name, ownsRoot)
			: '';
	};
	return lane('visible', PROTOCOL_VISIBLE_EVENT_NAME) + lane('idle', PROTOCOL_IDLE_EVENT_NAME);
}

/**
 * What the classic boot needs to know about this page before any event: the event
 * names it listens for, the ones nested records (rows, arms) use, and whether a
 * press no host claims may still need the runtime.
 */
export function inlineResumerPage(view: ProtocolViewPayload): InlineResumerPage {
	const nested = deferredEventNames({ ...view, events: [] });
	const forwardsUnknownElements =
		(view.keyedRepeats ?? []).some((repeat) => repeat.rowComponent !== undefined) ||
		(view.branches ?? []).some((branch) => branch.escalates);
	const scoped = (view.branches ?? []).length > 0 || view.asyncBoundaries.length > 0;
	return [
		browserEventNames(view),
		nested.filter((eventName) => eventName !== PROTOCOL_VISIBLE_EVENT_NAME),
		(forwardsUnknownElements ? INLINE_PAGE_FORWARDS_UNKNOWN : 0) |
			(scoped ? INLINE_PAGE_SCOPED : 0),
	];
}

// The early capture listens on the document for element events; document and window ones have their own.
function elementEventNames(view: ProtocolViewPayload): ReadonlyArray<string> {
	const global = new Set(globalEventNames(browserEventNames(view)));
	return global.size ? browserEventNames(view).filter((eventName) => !global.has(eventName)) : browserEventNames(view);
}

function browserEventNames(view: ProtocolViewPayload): ReadonlyArray<string> {
	return deferredEventNames(view).filter(
		(eventName) => eventName !== PROTOCOL_VISIBLE_EVENT_NAME,
	);
}

function deferredEventNames(view: ProtocolViewPayload): ReadonlyArray<string> {
	return [
		...new Set([
			...view.events.filter(protocolEventDispatchesMarkless).map((event) => event.eventName),
			...(view.keyedRepeats ?? []).flatMap((repeat) =>
				repeat.rowEvents.map((event) => event.eventName),
			),
			...(view.branches ?? []).flatMap(branchEventNames),
			...view.asyncBoundaries.flatMap((boundary) => armEventNames(boundary.armRecords)),
		]),
	];
}

function renderContainer(
	containerId: string | undefined,
	parts: ReadonlyArray<string | undefined>,
	locators: ProtocolViewPayload['locators'],
): string {
	const inner = parts.filter(Boolean).join('');
	const paths = servedLocatorPaths(inner, locators);
	const id = containerId ? `="${escapeAttribute(containerId)}"` : '';
	const located = paths ? ` ${PROTOCOL_LOCATOR_PATHS_ATTRIBUTE}="${paths}"` : '';
	return `${CONTAINER_OPEN}${id}${located}>${inner}${CONTAINER_CLOSE}`;
}

/**
 * Splits the early-event capture script off the front of the html that precedes the container.
 * A document host serves it ahead of its stylesheets: a classic script waits for every stylesheet
 * above it, and the parser waits for the script.
 */
export function splitEarlyEventCapture(head: string): {
	readonly capture: string;
	readonly rest: string;
} {
	const end = head.indexOf('</script>') + '</script>'.length;
	if (!head.startsWith('<script') || !head.slice(0, end).includes(EARLY_CAPTURE_PROPERTY))
		return { capture: '', rest: head };
	return { capture: head.slice(0, end), rest: head.slice(end) };
}

const CONTAINER_OPEN = `<div ${CONTAINER_ATTRIBUTE}`;
const CONTAINER_CLOSE = '</div>';

/**
 * Splits assembled SSR html into what precedes the container, the container's own
 * attributes (` data-async-container ...`, ready to write on another element), and its
 * children, for a host that makes an element of its own the container.
 */
export function splitSsrContainer(
	html: string,
): { readonly before: string; readonly attributes: string; readonly inner: string } | undefined {
	const start = html.indexOf(CONTAINER_OPEN);
	let openEnd = -1;
	for (
		let at = start + CONTAINER_OPEN.length, quoted = false;
		start >= 0 && at < html.length;
		at++
	) {
		if (html[at] === '"') quoted = !quoted;
		else if (html[at] === '>' && !quoted) {
			openEnd = at;
			break;
		}
	}
	if (openEnd < 0 || !html.endsWith(CONTAINER_CLOSE)) return undefined;
	return {
		before: html.slice(0, start),
		attributes: html.slice(start + '<div'.length, openEnd),
		inner: html.slice(openEnd + 1, -CONTAINER_CLOSE.length),
	};
}

/**
 * The DOM spelling the compiler lowers the `overlay` mark to, as it lands in the
 * served html.
 *
 * Read off the html rather than the payload because the payload has no overlay
 * record to read - the mark is a static attribute, so the served markup IS where
 * it is written. Owned here rather than imported from the compiler for the same
 * reason `packages/web/src/fns/overlay.ts` owns its own selector: this module is
 * the SSR path, and a compiler import would drag the compiler into it. A false
 * positive (the text appearing in page content) over-ships the primer to one
 * page; a false negative is impossible, which is the direction that matters.
 */
const OVERLAY_MARK_IN_HTML = ' overlay=""';

function hasOverlayMark(html: string): boolean {
	return html.includes(OVERLAY_MARK_IN_HTML);
}

function renderInlineResumerScript(
	source: string,
	nonce: string | undefined,
	resumeModuleUrl: string | undefined,
	selfWake: boolean,
	settleModuleUrl?: string,
	appendSelfWakeSource = true,
	overlayPrimer = false,
	appendedSource = '',
	deferFactory?: string,
	wakes?: InlineWakeSources,
	inlineScript: (source: string) => InlineScript = (text) => ({ text: escapeInlineScript(text) }),
): string {
	const nonceAttribute = nonce ? ` nonce="${escapeAttribute(nonce)}"` : '';
	const resumeModuleAttribute = resumeModuleUrl
		? ` ${RESUME_MODULE_ATTRIBUTE}="${escapeAttribute(resumeModuleUrl)}"`
		: '';
	const settleModuleAttribute = settleModuleUrl
		? ` data-markless-settle-module="${escapeAttribute(settleModuleUrl)}"`
		: '';
	const selfWakeAttribute = selfWake ? ' data-markless-self-wake' : '';
	const selfWakeSource =
		selfWake && appendSelfWakeSource ? createInlineResumerSelfWakeSource(resumeModuleUrl, wakes) : '';
	const overlayPrimerSource = overlayPrimer
		? createInlineResumerOverlayPrimerSource(resumeModuleUrl)
		: '';
	// Every deferred lane names the helper; the first one installs it (minified when the build supplied it), the rest reference it.
	const [first, ...rest] = (source + selfWakeSource + overlayPrimerSource + appendedSource).split(
		inlineDeferSource(),
	);
	const body = rest.length
		? `${first}${inlineDeferSource(deferFactory)}${rest.join('globalThis.__mDefer')}`
		: first!;
	const script = inlineScript(body);
	return `<script ${INLINE_RESUMER_ATTRIBUTE}${nonceAttribute}${resumeModuleAttribute}${settleModuleAttribute}${selfWakeAttribute}${scriptAttribute(script)}>${script.text}</script>`;
}

const scriptAttribute = ({ attribute }: InlineScript) =>
	attribute ? ` ${attribute[0]}="${escapeAttribute(attribute[1])}"` : '';

/**
 * Every sync policy the page ships, wherever it was recorded.
 *
 * A repeat row's handler carries its policy on the row record rather than on
 * `events`, so scanning only `events` picks the policy-free resumer for a page
 * whose policies all sit on rows - the policy data is served and nothing on the
 * page can apply it.
 */
function viewSyncPolicies(view: ProtocolViewPayload): ReadonlyArray<ProtocolSyncPolicy> {
	const found: ArmEvents = { events: [...view.events], rowEvents: [] };
	for (const repeat of view.keyedRepeats ?? []) found.rowEvents.push(...repeat.rowEvents);
	for (const boundary of view.asyncBoundaries) armEvents(boundary.armRecords, found);
	for (const branch of view.branches ?? []) branchEvents(branch, found);
	return [...found.events, ...found.rowEvents].flatMap((event) =>
		event.syncPolicy ? [event.syncPolicy] : [],
	);
}

function hasSyncPolicies(view: ProtocolViewPayload): boolean {
	return viewSyncPolicies(view).length > 0;
}

// A policy its mark cannot state is a row of the guard table. An arm still to come may bring one.
function servesGuardTable(view: ProtocolViewPayload): boolean {
	return (
		view.asyncBoundaries.length > 0 ||
		viewSyncPolicies(view).some(
			(policy) => !constantSyncPolicyCode(policy) && !syncPolicyNeverActs(policy),
		)
	);
}

// An in-place form's submit stays the browser's until the boot is there to send it.
function cancelsAtPress(view: ProtocolViewPayload): boolean {
	return viewSyncPolicies(view).some((policy) => !isInPlaceSubmitPolicy(policy));
}

function hasGraphSyncPolicies(view: ProtocolViewPayload): boolean {
	return viewSyncPolicies(view).some(syncPolicyReadsGraph);
}

const syncPolicyReadsGraph = (policy: ProtocolSyncPolicy) => syncPolicyGraphNodeIds(policy).length > 0;

function syncPolicyGraphNodeIds(policy: ProtocolSyncPolicy): ReadonlyArray<string> {
	return syncPolicyBranches(policy).flatMap((branch) => syncPolicyConditionGraphNodeIds(branch.when));
}

function syncPolicyBranches(
	policy: ProtocolSyncPolicy,
): ReadonlyArray<Extract<ProtocolSyncPolicy, { readonly when: ProtocolSyncPolicyCondition }>> {
	if ('branches' in policy) return policy.branches;
	return [policy];
}

function syncPolicyConditionGraphNodeIds(condition: ProtocolSyncPolicyCondition): ReadonlyArray<string> {
	if (condition.type === 'graph-truthy') return [condition.graphNodeId];
	if (condition.type === 'and' || condition.type === 'or')
		return condition.conditions.flatMap(syncPolicyConditionGraphNodeIds);
	if (condition.type === 'not') return syncPolicyConditionGraphNodeIds(condition.condition);
	return [];
}

function shouldEmitInlineRuntime(registry: Set<string> | undefined, key: string): boolean {
	if (!registry) return true;
	if (registry.has(key)) return false;
	registry.add(key);
	return true;
}

function defaultInlineResumerSource(options: {
	readonly executionLog: MarklessExecutionLogMode;
	readonly graphSyncPolicy: boolean;
	readonly resumeModuleUrl: string | undefined;
	readonly sharedGraphPolicy: boolean;
	readonly syncPolicy: boolean;
	readonly guardTable: boolean;
}): string {
	const debug = typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__;
	return createInlineResumerSource({
		debug,
		...(debug
			? {
					debugBootstrapSource: __marklessDebugBootstrapSource(),
					debugRegistrationSource: createInlineResumerDebugRegistrationSource(),
				}
			: {}),
		...options,
	});
}

function escapeAttribute(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// `</style` can only sit in a CSS string or comment, where `\/` reads as `/`.
function escapeInlineStyle(value: string): string {
	return value.replace(/<\/style/gi, '<\\/style');
}
