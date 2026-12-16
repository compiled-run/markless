import { PROTOCOL_VISIBLE_EVENT_NAME } from '../../../serializer/src/protocol-event-names.ts';
import type { RuntimeGraph, RuntimeGraphUpdate } from '@markless/runtime';
import type { ArmCommitUpdate } from '../resume-commit-arm.ts';
import type { DecodedPayloadScripts } from '../../../serializer/src/protocol-client-storage.ts';
import { decodePayloadScripts } from '../../../serializer/src/protocol-client-storage.ts';
import {
	mergeResumeRecordDelta,
	type ResumeRecordSet,
} from '@markless/serializer/resume-record-merge';
import {
	createResumeRuntime,
	type ResumeDomElement,
	type ResumeDomEvent,
	type ResumeRuntime,
} from '../resume.ts';
import type { ProtocolStatePayload } from '@markless/serializer/protocol';
import type {
	ResumeAsyncBoundaryPayload,
	ResumeDomNode,
	ResumeRemovalObserver,
	ResumeRemovalObserverFactory,
} from '../resume-types.ts';
import type { ResumePayloadScriptsInput, ResumePayloadScriptsResult } from '../payload-full.ts';
import { createRuntimeGraphFromResumePayload } from '../payload-graph-construct.ts';
import {
	documentTemplateBranchHtml,
	readPayloadScriptsFromDocument,
	type PayloadScriptDocument,
} from '../payload-document-common.ts';
import { adoptFilledArms } from '../prerender/adopt-filled-arms.ts';
import {
	attachPrerenderStagedGraphRegistration,
	registerPrerenderStagedComputeds,
	type PrerenderStagedComputedRegistration,
} from '../prerender/staged-graph.ts';
import {
	attachPrerenderBoundaryAuthority,
	beginPrerenderBoundaryArmCommit,
	claimPrerenderBoundaryArmRegistration,
	completePrerenderBoundaryArmRegistration,
	resolvePrerenderBoundaryAuthority,
	type PrerenderBoundaryArmRegistration,
} from '../prerender/staged-boundary-authority.ts';
import { marklessInstanceScopedLoadSymbol } from './instance-scope.ts';
import { pageCommentCensus } from '../resume-anchor-census.ts';

let journal: typeof import('../dom-journal.ts') | undefined;

type TriggerGroupInput = Omit<ResumePayloadScriptsInput, 'stateScript' | 'viewScript'> &
	DecodedPayloadScripts & {
		readonly groupId: string;
		readonly graphNodeIds: ReadonlyArray<string>;
		readonly renderBoundaryArm?: (
			boundaryId: string,
			status: 'fulfilled' | 'rejected',
			graph: RuntimeGraph,
		) => ArmCommitUpdate & {
			readonly nodes: ReadonlyArray<import('../resume-types.ts').ResumeDomNode>;
		};
		readonly prepareBoundaryArm?: (
			boundaryId: string,
			status: 'fulfilled' | 'rejected',
			graph: RuntimeGraph,
		) => Promise<void>;
	};

type GraphSegment = {
	readonly graph: RuntimeGraph;

	readonly graphNodeIds: Set<string>;
	readonly sharedDefinitionIds: ReadonlySet<string>;
};

type StagedContainer = {
	activation: Promise<void>;
	readonly scalarValues: Map<string, unknown>;
	readonly groups: Map<string, Promise<ResumePayloadScriptsResult>>;
	readonly segments: GraphSegment[];
	readonly runtimes: Array<{
		readonly segment: GraphSegment;
		readonly runtime: ResumeRuntime;
		readonly registerComputedRefreshes: (
			records: ReadonlyArray<PrerenderStagedComputedRegistration>,
		) => Promise<void> | undefined;
	}>;
	readonly computed: Map<
		string,
		{
			readonly owner: GraphSegment;
			readonly record: PrerenderStagedComputedRegistration;
		}
	>;
	readonly bornLate: Set<string>;
	dispatchRegistered: boolean;
};

// Keyed by the container's page lifetime: a navigation that keeps the container in place starts a new one.
const stagedContainers = new WeakMap<object, StagedContainer>();

export function mergePrerenderPayloadRecords(
	derived: ResumeRecordSet,
	document: PayloadScriptDocument,
): ResumeRecordSet {
	const stateScript = document.querySelector('script[type="markless/state"]');
	const viewScript = document.querySelector('script[type="markless/view"]');
	if (!stateScript && !viewScript) return derived;
	const payload = decodePayloadScripts(readPayloadScriptsFromDocument(document));
	return mergeResumeRecordDelta(derived, payload);
}

export function resumePrerenderTriggerGroup(
	input: TriggerGroupInput,
): Promise<ResumePayloadScriptsResult> {
	const page = (input.root as { __mL?: object }).__mL ?? input.root;
	let container = stagedContainers.get(page);
	if (!container) {
		container = {
			activation: Promise.resolve(),
			scalarValues: input.root.__marklessEventOnlyGraph ?? new Map(),
			groups: new Map(),
			segments: [],
			runtimes: [],
			computed: new Map(),
			bornLate: new Set(),
			dispatchRegistered: false,
		};
		stagedContainers.set(page, container);
		// Records index the served page's comments; a settled arm holding a @try adds more.
		input.root.__marklessComments ??= pageCommentCensus(input.root, true);
		attachPrerenderBoundaryAuthority(input.root);
		releaseRemovedHosts(input, container);
	}
	const existing = container.groups.get(input.groupId);
	if (existing) return existing;
	const owner = container;
	const started = owner.activation
		.then(() => startTriggerGroup(input, owner))
		.catch((error) => {
			owner.groups.delete(input.groupId);
			throw error;
		});
	owner.activation = started.then(
		() => undefined,
		() => undefined,
	);
	owner.groups.set(input.groupId, started);
	return started;
}

async function startTriggerGroup(
	input: TriggerGroupInput,
	container: StagedContainer,
): Promise<ResumePayloadScriptsResult> {
	const adopted = await adoptFilledArms(
		await adoptStreamedForWake({
			...input,
			renderBranchHtml: input.renderBranchHtml ?? documentTemplateBranchHtml(input.root),
		}),
		input.root as never,
		input.renderBoundaryArm &&
			(async (boundaryId, status, graph) => {
				await input.prepareBoundaryArm?.(boundaryId, status, graph);
				return input.renderBoundaryArm!(boundaryId, status, graph);
			}),
	);
	// An arm rendered after resume names its components' symbols by instance path.
	const loadSymbol = marklessInstanceScopedLoadSymbol(adopted.loadSymbol);
	const prior = container.segments[0] && createStagedGraph(container, container.segments[0]);
	const state = prior
		? {
				...adopted.state,
				cells: adopted.state.cells.map((cell) =>
					container.segments.some((segment) => segment.graphNodeIds.has(cell.graphNodeId))
						? { ...cell, value: undefined, directValue: prior.read(cell.graphNodeId) }
						: cell,
				),
				computed: adopted.state.computed.map((computed) =>
					container.segments.some((segment) =>
						segment.graphNodeIds.has(computed.graphNodeId),
					)
						? {
								...computed,
								value: undefined,
								directValue: prior.read(computed.graphNodeId),
							}
						: computed,
				),
			}
		: adopted.state;
	const segmentGraph = await createRuntimeGraphFromResumePayload({
		state,
		view: adopted.view,
		root: adopted.root,
		loadSymbol,
	});
	const segment: GraphSegment = {
		graph: segmentGraph,
		graphNodeIds: new Set(adopted.graphNodeIds),
		sharedDefinitionIds: new Set(
			(adopted.state.sharedDefinitions ?? []).map((definition) => definition.id),
		),
	};
	const previousComputed = new Map(container.computed);
	const boundaryClaims: PrerenderBoundaryArmRegistration[] = [];
	let runtime: ResumeRuntime | undefined;
	let started = false;
	container.segments.push(segment);
	try {
		const graph = createStagedGraph(container, segment);
		await registerPrerenderStagedComputeds(
			graph,
			(state.computed ?? [])
				.filter(
					(record) => record.async === false && typeof record.deriveSymbolId === 'string',
				)
				.map((record) => ({
					...record,
					value: graph.read(record.graphNodeId),
				})),
		);

		const asyncBoundaries = adopted.view.asyncBoundaries as ResumeAsyncBoundaryPayload[];
		for (const [index, boundary] of asyncBoundaries.entries()) {
			const canonical = resolvePrerenderBoundaryAuthority(adopted.root, boundary);
			const claim = await claimPrerenderBoundaryArmRegistration(adopted.root, canonical);
			if (claim) boundaryClaims.push(claim);
			asyncBoundaries[index] = claim ? canonical : { ...canonical, armRecords: [] };
		}
		const renderAsyncBoundary = adopted.renderBoundaryArm
			? async (
					boundaryId: string,
					status: 'fulfilled' | 'rejected',
					renderGraph: RuntimeGraph,
				) => {
					await adopted.prepareBoundaryArm?.(boundaryId, status, renderGraph);
					const rendered = adopted.renderBoundaryArm!(boundaryId, status, renderGraph);
					const boundary = adopted.view.asyncBoundaries.find(
						(candidate) => candidate.id === boundaryId,
					);
					if (boundary) {
						const claim = beginPrerenderBoundaryArmCommit(
							adopted.root,
							boundary,
							rendered.armRecords,
						);
						if (claim)
							completePrerenderBoundaryArmRegistration(adopted.root, claim, true);
					}
					return rendered;
				}
			: adopted.renderAsyncBoundary;
		const applyDomJournal =
			adopted.applyDomJournal ??
			(async (entries) => {
				const { applyDomJournalEntries } = (journal ??= await import('../dom-journal.ts'));
				applyDomJournalEntries(entries, {
					resolveTarget(locator) {
						const rangeAnchor = /^(branch|async-boundary):(.+?):(start|end)$/.exec(
							String(locator),
						);
						if (rangeAnchor) {
							const record =
								rangeAnchor[1] === 'branch'
									? runtime?.getBranch(rangeAnchor[2]!)
									: runtime?.getAsyncBoundary(rangeAnchor[2]!);
							return rangeAnchor[3] === 'end'
								? record?.endAnchor
								: record?.startAnchor;
						}
						return runtime?.getElement(String(locator));
					},
				});
			});
		let registerComputedRefreshes:
			| ((records: ProtocolStatePayload['computed']) => Promise<void>)
			| undefined;
		runtime = createResumeRuntime(
			{
				root: adopted.root,
				graph,
				state: adopted.state,
				view: adopted.view,
				loadSymbol,
				createVisibilityObserver: adopted.createVisibilityObserver,
				createRemovalObserver: adopted.createRemovalObserver,
				applyDomJournal,
				renderBranchHtml: adopted.renderBranchHtml,
				renderAsyncBoundary,
				renderData: adopted.renderData,
				rowParts: adopted.rowParts,
			},
			(register) => {
				registerComputedRefreshes = register;
			},
		);
		const eventTypes = new Set(
			adopted.view.events
				.filter((event) => event.eventName !== PROTOCOL_VISIBLE_EVENT_NAME)
				.map((event) => event.eventName),
		);
		await withoutCaptureListeners(adopted.root, eventTypes, () => runtime!.start());

		await registerComputedRefreshes?.(
			[...container.computed.values()]
				.filter((computed) => computed.owner === segment)
				.map((computed) => computed.record),
		);

		const stagedRuntime: ResumeRuntime = {
			...runtime,
			dispatch: (event, options) =>
				withoutCaptureListeners(adopted.root, eventTypes, () =>
					runtime!.dispatch(event, options),
				),
		};
		container.runtimes.push({
			segment,
			runtime: stagedRuntime,
			registerComputedRefreshes: (records) => registerComputedRefreshes?.(records),
		});
		if (!container.dispatchRegistered) {
			type Handoff = {
				readonly event: ResumeDomEvent;
				readonly syncPolicyAlreadyApplied?: boolean;
				readonly propagationStopped?: boolean;
			};
			(
				adopted.root as typeof adopted.root & {
					__marklessRegisterDispatch?: (
						dispatch: (
							handoff: Handoff,
							fallback: (handoff: Handoff) => Promise<void> | void,
						) => Promise<void> | void,
					) => void;
				}
			).__marklessRegisterDispatch?.(async (handoff, fallback) => {
				let matched = false;
				for (const candidate of container.runtimes) {
					try {
						await candidate.runtime.dispatch(handoff.event, {
							syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true,
							propagationStopped: handoff.propagationStopped === true,
						});
						matched = true;
					} catch (error) {
						if (!isUnmatchedDispatchError(error)) throw error;
					}
				}
				if (!matched) await fallback(handoff);
			});
			container.dispatchRegistered = true;
		}
		(
			adopted.root as typeof adopted.root & { __asyncResumeRuntimeStarted?: boolean }
		).__asyncResumeRuntimeStarted = true;
		const cells = container.scalarValues;
		Object.defineProperties(cells, {
			get: {
				configurable: true,
				writable: true,
				value: (id: string) => {
					const owner = container.segments.find((candidate) =>
						candidate.graphNodeIds.has(id),
					);
					return owner ? owner.graph.read(id) : Map.prototype.get.call(cells, id);
				},
			},
			has: {
				configurable: true,
				writable: true,
				value: (id: string) =>
					container.segments.some((candidate) => candidate.graphNodeIds.has(id)) ||
					Map.prototype.has.call(cells, id),
			},
		});
		adopted.root.__marklessEventOnlyGraph = cells;
		started = true;
		return { decoded: adopted, graph, runtime: stagedRuntime };
	} finally {
		for (const claim of boundaryClaims)
			completePrerenderBoundaryArmRegistration(adopted.root, claim, started);
		if (!started) {
			runtime?.dispose();
			container.segments.splice(container.segments.indexOf(segment), 1);
			const registration = container.runtimes.findIndex(
				(candidate) => candidate.segment === segment,
			);
			if (registration !== -1) container.runtimes.splice(registration, 1);
			for (const [id, computed] of container.computed) {
				if (computed.owner !== segment) continue;
				const previous = previousComputed.get(id);
				if (previous) container.computed.set(id, previous);
				else container.computed.delete(id);
			}
		}
	}
}

const removalObservers = new WeakMap<object, ResumeRemovalObserver>();

// A commit in one runtime replaces elements the others bound, so each lets go of what left the page.
function releaseRemovedHosts(input: TriggerGroupInput, container: StagedContainer): void {
	const create = input.createRemovalObserver ?? defaultRemovalObserver();
	if (!create) return;
	removalObservers.get(input.root)?.disconnect?.();
	const observer = create((records) => {
		const removed = new Set<ResumeDomNode>();
		for (const record of records) for (const node of record.removedNodes) removed.add(node);
		if (removed.size > 0)
			for (const { runtime } of container.runtimes) releaseRemoved(input.root, runtime, removed);
	});
	observer.observe(input.root, { childList: true, subtree: true });
	removalObservers.set(input.root, observer);
}

// A removed element outside the page goes with its host; an arm's flips go once none of its branches is left.
function releaseRemoved(
	root: ResumeDomElement,
	runtime: ResumeRuntime,
	removed: ReadonlySet<ResumeDomNode>,
): void {
	const gone = (node: ResumeDomNode) =>
		!root.contains?.(node as ResumeDomElement) &&
		[...removed].some(
			(candidate) =>
				candidate === node || (candidate as ResumeDomElement).contains?.(node as ResumeDomElement),
		);
	for (const [hostNodeId, element] of runtime.hostElements ?? [])
		if (gone(element)) runtime.disposeHost(hostNodeId);
	const branches = runtime.armBranches?.();
	if (!branches) return;
	const live = new Set<string>(),
		left = new Set<string>();
	for (const [id, branch] of branches.branchesById) {
		const owner = (branch as { readonly armBoundaryId?: string }).armBoundaryId;
		if (!owner) continue;
		if (root.contains?.(branch.startAnchor as unknown as ResumeDomElement)) live.add(owner);
		else {
			left.add(owner);
			(branches.branchesById as Map<string, unknown>).delete(id);
		}
	}
	for (const owner of left) {
		if (live.has(owner)) continue;
		for (const release of branches.armFlipReleasesByBoundary.get(owner) ?? []) release();
		branches.armFlipReleasesByBoundary.delete(owner);
	}
}

function defaultRemovalObserver(): ResumeRemovalObserverFactory | undefined {
	const Observer = (
		globalThis as unknown as { readonly MutationObserver?: new (callback: never) => never }
	).MutationObserver;
	return Observer && ((callback) => new Observer(callback as never));
}

function isUnmatchedDispatchError(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		(error as { readonly code?: unknown }).code === 'MARKLESS_EVENT_DISPATCH_UNMATCHED'
	);
}

function createStagedGraph(container: StagedContainer, local: GraphSegment): RuntimeGraph {
	const matching = (graphNodeId: string) =>
		container.segments.filter((segment) => segment.graphNodeIds.has(graphNodeId));
	// A node born after resume belongs to every segment that writes it, so each committed arm hears it.
	const owners = (graphNodeId: string) => {
		const found = matching(graphNodeId);
		if (found.length > 0 && !container.bornLate.has(graphNodeId)) return found;
		container.bornLate.add(graphNodeId);
		if (!local.graphNodeIds.has(graphNodeId)) {
			local.graphNodeIds.add(graphNodeId);
			found.push(local);
		}
		return found;
	};
	const graphFor = (graphNodeId: string) =>
		(local.graphNodeIds.has(graphNodeId) ? local : matching(graphNodeId)[0])?.graph ??
		local.graph;
	const staged: RuntimeGraph = {
		read: (graphNodeId, path) => graphFor(graphNodeId).read(graphNodeId, path),
		...(local.graph.peekAsyncSnapshot
			? {
					peekAsyncSnapshot: (graphNodeId: string) =>
						graphFor(graphNodeId).peekAsyncSnapshot?.(graphNodeId),
				}
			: {}),
		readShared: (definitionId, propertyName, path) =>
			(
				container.segments.find((segment) => segment.sharedDefinitionIds.has(definitionId))
					?.graph ?? local.graph
			).readShared(definitionId, propertyName, path),
		writeShared: (write) => {
			let wrote = false;
			for (const segment of container.segments)
				if (segment.sharedDefinitionIds.has(write.definitionId))
					wrote = segment.graph.writeShared(write) || wrote;
			return wrote;
		},
		getSharedDefinition: (definitionId) =>
			container.segments
				.find((segment) => segment.sharedDefinitionIds.has(definitionId))
				?.graph.getSharedDefinition(definitionId),
		listSharedDefinitions: () => [
			...new Map(
				container.segments
					.flatMap((segment) => segment.graph.listSharedDefinitions())
					.map((definition) => [definition.id, definition] as const),
			).values(),
		],
		takeSharedPatches: () =>
			container.segments.flatMap((segment) => segment.graph.takeSharedPatches()),
		applySharedPatch: (patch) => {
			let applied = false;
			for (const segment of container.segments)
				if (segment.sharedDefinitionIds.has(patch.id))
					applied = segment.graph.applySharedPatch(patch) || applied;
			return applied;
		},
		write: (write) => {
			for (const segment of owners(write.graphNodeId)) segment.graph.write(write);
			return write.value;
		},
		update: (update) => broadcastUpdate(staged, () => owners(update.graphNodeId), update),
		call: (call) => {
			const { graphNodeId } = call;
			const path = call.path ?? [];
			const joining = !local.graphNodeIds.has(graphNodeId);
			const held = staged.read(graphNodeId);
			const segments = owners(graphNodeId);
			// The page's own segment, joining a node born after resume, holds what the node's segment holds.
			if (joining && local.graphNodeIds.has(graphNodeId) && held !== undefined)
				local.graph.write({ graphNodeId, value: held });
			// Segments holding the same object take the call once; the others hear it changed.
			const called = new Set<unknown>();
			let result: unknown;
			for (const [index, segment] of segments.entries()) {
				if (called.has(segment.graph.read(graphNodeId, path))) {
					segment.graph.changed({ graphNodeId, path });
					continue;
				}
				const next = segment.graph.call(call);
				called.add(segment.graph.read(graphNodeId, path));
				if (index === 0) result = next;
			}
			return result;
		},
		delete: (deletion) => {
			let deleted = false;
			for (const segment of matching(deletion.graphNodeId))
				deleted = segment.graph.delete(deletion) || deleted;
			return deleted;
		},
		changed: (change) => {
			for (const segment of owners(change.graphNodeId)) segment.graph.changed(change);
		},
		...(local.graph.defineAsyncComputed
			? {
					// An async value a row or arm brings after resume runs in this group's own segment.
					defineAsyncComputed: (asyncComputed, factory, held) => {
						local.graphNodeIds.add(asyncComputed.graphNodeId);
						return local.graph.defineAsyncComputed!(asyncComputed, factory, held);
					},
				}
			: {}),
		subscribe: (subscription) => local.graph.subscribe(subscription),
		subscribeJournal: (listener) => local.graph.subscribeJournal(listener),
		flush: async () => {
			await Promise.all(container.segments.map((segment) => segment.graph.flush()));
		},
		takeJournal: () => local.graph.takeJournal(),
	};
	attachPrerenderStagedGraphRegistration(staged, async (records) => {
		registerStagedComputedClosure(container, local, records);
		await Promise.all(
			container.runtimes
				.filter((runtime) => runtime.segment === local)
				.map((runtime) => runtime.registerComputedRefreshes(records)),
		);
	});
	return staged;
}

function registerStagedComputedClosure(
	container: StagedContainer,
	local: GraphSegment,
	records: ReadonlyArray<PrerenderStagedComputedRegistration>,
): void {
	const discovered = new Map(records.map((record) => [record.graphNodeId, record]));
	const graphNodeIds = new Set(records.map((record) => record.graphNodeId));
	let changed = true;
	while (changed) {
		changed = false;
		for (const graphNodeId of graphNodeIds) {
			for (const dependency of discovered.get(graphNodeId)?.dependencies ?? []) {
				if (graphNodeIds.has(dependency.graphNodeId)) continue;
				graphNodeIds.add(dependency.graphNodeId);
				changed = true;
			}
		}
	}
	for (const graphNodeId of graphNodeIds) {
		if (discovered.has(graphNodeId)) continue;
		if (!container.segments.some((segment) => segment.graphNodeIds.has(graphNodeId))) {
			throw new Error(
				`Markless staged computed dependency ${graphNodeId} was not registered before settle render.`,
			);
		}
	}
	for (const record of records) {
		container.computed.set(record.graphNodeId, { owner: local, record });
		local.graphNodeIds.add(record.graphNodeId);
		local.graph.write({ graphNodeId: record.graphNodeId, value: record.value });
	}

	for (const graphNodeId of graphNodeIds) local.graphNodeIds.add(graphNodeId);
}

// Read before the owners are named: naming a node born after resume adds a segment that does not hold it yet.
function broadcastUpdate(
	graph: RuntimeGraph,
	segments: () => ReadonlyArray<GraphSegment>,
	update: RuntimeGraphUpdate,
): unknown {
	const previous = graph.read(update.graphNodeId, update.path);
	const next = update.update(previous);
	for (const segment of segments())
		segment.graph.write({ graphNodeId: update.graphNodeId, path: update.path, value: next });
	if (update.returnValue === 'previous') return previous;
	if (update.returnValue === 'next') return next;
}

async function withoutCaptureListeners<T>(
	root: ResumeDomElement,
	eventTypes: ReadonlySet<string>,
	run: () => Promise<T> | T,
): Promise<T> {
	const target = root as ResumeDomElement & {
		addEventListener?: ResumeDomElement['addEventListener'];
		removeEventListener?: ResumeDomElement['removeEventListener'];
	};
	const addDescriptor = Object.getOwnPropertyDescriptor(root, 'addEventListener');
	const removeDescriptor = Object.getOwnPropertyDescriptor(root, 'removeEventListener');
	const add = root.addEventListener;
	const remove = root.removeEventListener;
	Object.defineProperty(target, 'addEventListener', {
		configurable: true,
		value(type: string, listener: never, options?: { readonly capture?: boolean }) {
			if (eventTypes.has(type) && options?.capture) return;
			return add?.call(root, type, listener, options);
		},
	});
	Object.defineProperty(target, 'removeEventListener', {
		configurable: true,
		value(type: string, listener: never, options?: { readonly capture?: boolean }) {
			if (eventTypes.has(type) && options?.capture) return;
			return remove?.call(root, type, listener, options);
		},
	});
	try {
		return await run();
	} finally {
		if (addDescriptor) Object.defineProperty(target, 'addEventListener', addDescriptor);
		else delete target.addEventListener;
		if (removeDescriptor)
			Object.defineProperty(target, 'removeEventListener', removeDescriptor);
		else delete target.removeEventListener;
	}
}

async function adoptStreamedForWake<T extends TriggerGroupInput>(input: T): Promise<T> {
	const documentHost = (
		input.root as {
			readonly ownerDocument?: { readonly querySelector?: (selector: string) => unknown };
		}
	).ownerDocument;
	if (
		!documentHost?.querySelector?.(
			'script[type="markless/arm"],script[type="markless/state-patch"]',
		)
	) {
		(input.root as { __mAdopted?: boolean }).__mAdopted = true;
		return input;
	}
	const { adoptStreamedArmPatches } = await import('../resume-stream-patches.ts');
	return { ...input, ...(await adoptStreamedArmPatches(input, input.root)) };
}
