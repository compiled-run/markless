import type { DomJournalEntry, DomJournalResult, RuntimeGraph } from '@markless/runtime';
import { loadRangeJournal } from './dom-journal-load.ts';
import { marklessElementAt, pageCommentCensus } from './resume-anchor-census.ts';
import { composedArmRecordQualifier } from './resume-handle-qualifier.ts';
import type { ArmCommitUpdate, ArmRegistrationDeps, ArmRegistrationRecords } from './resume-commit-arm.ts';
import type {
	PaintSnapshot,
	ResumeArmRecordSet,
	ResumeBehaviorRecord,
	ResumeBranchRecord,
	ResumeBranchUpdate,
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumePreparedCore,
	ResumeRuntimeInput,
	ResumeViewRecord,
} from './resume-types.ts';

// False when no @if the browser renders in this app holds a component with shared() state, so the page link folds away.
declare const __MARKLESS_ARM_WIDGETS__: boolean;

type Hosted<T> = T & { readonly hostPath: ReadonlyArray<number> };
type HostedDomUpdate = Hosted<ResumeViewRecord['domUpdates'][number]>;
type RegisteredResumeBranch = ResumeBranchRecord & {
	readonly armBoundaryId?: string;
	readonly armLists?: ReadonlyArray<ResumeKeyedRepeatRecord>;
	readonly armComputed?: ArmCommitUpdate['computed'];
};

/** What the runtime hands the branches it wires. */
export type BranchWiring = Pick<
	ResumeRuntimeInput,
	'root' | 'graph' | 'loadSymbol' | 'renderBranchHtml'
> &
	Pick<ResumePreparedCore, 'elementsByHostId' | 'elementHandles'> & {
		readonly view: ResumeViewRecord & {
			readonly branches?: ReadonlyArray<
				NonNullable<ResumeViewRecord['branches']>[number] & { readonly armBoundaryId?: string }
			>;
		};
		readonly events: Pick<
			ReturnType<(typeof import('./resume-events.ts'))['createEventWiring']>,
			'addEventRecord'
		>;
		readonly eventTypes: Set<string>;
		readonly fileHost: (hostNodeId: string, element: ResumeDomElement) => void;
		readonly disposeHost: (hostNodeId: string) => void;
		readonly storeContainerSubscription: (release: () => void) => void;
		readonly storeHostSubscription: (hostNodeId: string, release: () => void) => void;
		readonly addBehaviorRecords: ReturnType<
			(typeof import('./resume-behaviors.ts'))['createBehaviorRuntime']
		>['addBehaviorRecords'];
		readonly activateBehaviors: (hostNodeId: string) => Promise<unknown> | undefined;
		readonly armRegistrationDeps: (records: ArmRegistrationRecords) => Promise<ArmRegistrationDeps>;
		readonly prepareArmCommit: (
			branch: ResumeBranchRecord,
			update: ArmCommitUpdate,
		) => Promise<() => Promise<void>>;
		readonly registerServedArmRecords?: (
			branch: ResumeBranchRecord,
			armRecords: ResumeArmRecordSet,
		) => Promise<void>;
		readonly resettleBoundary?: (boundaryId: string) => Promise<DomJournalResult | void>;
		readonly holdPendingFlip?: (graphNodeId: string) => boolean;
	};

export function wireBranches(input: BranchWiring) {
	const branchesById = new Map<string, ResumeBranchRecord>(),
		currentArmByBranchId = new Map<string, number>(),
		startupArmBehaviorHostIds: string[] = [],
		startupArmLists: Array<Promise<void> | undefined> = [];
	// Arm-scoped flips rewire per commit (fresh anchors); escalated records wire once per site.
	const armFlipReleasesByBoundary = new Map<string, Array<() => void>>(),
		wiredEscalationIds = new Set<string>(),
		drawnByBranchId = new Map<string, PaintSnapshot | undefined>();
	const { registerArmBranches, wireBranchRecord, wireEscalatedRecord } = createBranchRegistration(
		input,
		{
			branchesById,
			currentArmByBranchId,
			armFlipReleasesByBoundary,
			wiredEscalationIds,
			drawnByBranchId,
		},
	);
	for (const branch of materializeBranchLocators(input.root, input.view.branches ?? []))
		wireBranchRecord(branch);
	for (const record of input.view.branches ?? [])
		if (record.armBoundaryId && !record.symbolId) wireEscalatedRecord(record);
	for (const branch of branchesById.values()) {
		const arm = currentArmByBranchId.get(branch.id);
		if (arm === undefined || !branch.armRecords?.[arm]) continue;
		startupArmBehaviorHostIds.push(...materializeBranchArmRecords(input, branch, arm));
		startupArmLists.push(wireArmLists(input, branch, arm));
	}
	async function materializeFlippedBranchArms(
		entries: ReadonlyArray<DomJournalEntry>,
		activate: (hostNodeId: string) => Promise<void>,
	): Promise<void> {
		for (const entry of entries) {
			if (
				entry.type !== 'insertRange' ||
				!entry.locator.startsWith('branch:') ||
				!entry.locator.endsWith(':start')
			)
				continue;
			const branchId = entry.locator.slice('branch:'.length, -':start'.length),
				branch = branchesById.get(branchId),
				arm = currentArmByBranchId.get(branchId);
			if (branch && arm !== undefined) announceArm(input.root, branch, arm);
			if (!branch || arm === undefined || !branch.armRecords?.[arm]) continue;
			// Preloaded by the flip; evaluate now so the arm's next update needs no import task.
			for (const { symbolId } of branch.armRecords[arm].domUpdates as ReadonlyArray<HostedDomUpdate>)
				if (symbolId) void Promise.resolve(input.loadSymbol(symbolId)).catch(() => {});
			for (const hostNodeId of materializeBranchArmRecords(input, branch, arm))
				await activate(hostNodeId);
			await wireArmLists(input, branch, arm, undefined, drawnByBranchId.get(branchId));
			if (branch.takenArm === arm && branch.servedArmRecords)
				await input.registerServedArmRecords?.(branch, branch.servedArmRecords);
		}
	}
	async function disposeRemovedRangeHosts(
		entries: ReadonlyArray<DomJournalEntry>,
		disposeHost: (hostNodeId: string) => void,
		asyncBoundaries: Map<
			string,
			{
				readonly startAnchor: ResumeDomComment;
				readonly endAnchor: ResumeDomComment;
			}
		>,
	): Promise<void> {
		if (!entries.some((entry) => entry.type === 'removeRange')) return;
		const { hostIdsInsideRange } = await loadRangeJournal();
		for (const entry of entries) {
			if (entry.type !== 'removeRange') continue;
			const branch = entry.locator.startsWith('branch:')
				? branchesById.get(entry.locator.slice('branch:'.length))
				: undefined;
			const range =
				branch ??
				(entry.locator.startsWith('async-boundary:')
					? asyncBoundaries.get(entry.locator.slice('async-boundary:'.length))
					: undefined);
			if (!range) continue;
			for (const id of hostIdsInsideRange(
				input.root,
				range.startAnchor,
				range.endAnchor,
				input.elementsByHostId,
			))
				disposeHost(id);
		}
	}
	return {
		branchesById,
		startupArmBehaviorHostIds: Promise.all(startupArmLists).then(() => startupArmBehaviorHostIds),
		materializeFlippedBranchArms,
		disposeRemovedRangeHosts,
		registerArmBranches,
		armFlipReleasesByBoundary,
	};
}

function createBranchRegistration(
	input: BranchWiring,
	state: {
		readonly branchesById: Map<string, ResumeBranchRecord>;
		readonly currentArmByBranchId: Map<string, number>;
		readonly armFlipReleasesByBoundary: Map<string, Array<() => void>>;
		readonly wiredEscalationIds: Set<string>;
		readonly drawnByBranchId: Map<string, PaintSnapshot | undefined>;
	},
) {
	const { branchesById, currentArmByBranchId, armFlipReleasesByBoundary, wiredEscalationIds, drawnByBranchId } =
		state;
	let containerGone = false;
	input.storeContainerSubscription(() => {
		containerGone = true;
		for (const releases of armFlipReleasesByBoundary.values()) for (const release of releases) release();
		armFlipReleasesByBoundary.clear();
	});
	function wireBranchRecord(branch: RegisteredResumeBranch): void {
		branchesById.set(branch.id, branch);
		for (const armRecordSet of branch.armRecords ?? [])
			for (const armEvent of armRecordSet.events) input.eventTypes.add(armEvent.eventName);
		// IDREFs outside the arms follow the PAINTED arm; the served arm never materializes.
		const paintArm = (arm: number) => {
			const left = currentArmByBranchId.get(branch.id);
			currentArmByBranchId.set(branch.id, arm);
			// The components an arm holds run their values only while it shows.
			if (branch.armComponents)
				void import('./fns/arm-gate.ts').then((gate) =>
					gate.gateBranchArms(input.graph, branch, left, currentArmByBranchId, wired, readBranchArm, releasedWithArm),
				);
			if (branch.idrefSites?.length)
				void import('./resume-arm-records-lazy.ts').then((records) =>
					records.syncBranchIdrefSites(input.elementsByHostId, branch, arm),
				);
		};
		let currentArm = wiredBranchArm(input.graph, branch);
		paintArm(currentArm);
		announceArm(input.root, branch, currentArm);
		async function replaceArmRange(arm: number) {
			const painted = currentArm;
			const symbol = await input.loadSymbol(branch.symbolId);
			let graph = composedBranchGraph(input.graph, branch);
			if (branch.elementHandleIds)
				graph = (await import('./resume-arm-records-lazy.ts')).armElementHandleIdGraph(
					graph,
					branch,
				);
			const context = {
				graph,
				arm,
				branchId: branch.sourceId ?? branch.id,
				composedBranchId: branch.id,
				element: input.root,
				getElementHandle: input.elementHandles.get,
			};
			// A state the incoming arm declares starts fresh: its starting value is written before the arm reads it.
			if (arm !== painted)
				for (const seed of branch.armSeeds ?? [])
					if (seed.arm === arm)
						input.graph.write({ graphNodeId: seed.graphNodeId, value: structuredClone(seed.value) });
			// A computed only the incoming arm reads derives as the arm reads it.
			await input.graph.settleWriteObservers?.();
			let update = (await symbol(context)) as ResumeBranchUpdate | undefined;
			// One that derives through a promise lands after this read, so the arm reads again.
			const derived = !update?.armRecords && input.graph.settleWriteObservers?.();
			if (derived) {
				await derived;
				update = (await symbol(context)) as ResumeBranchUpdate | undefined;
			}
			if (!isResumeBranchUpdate(update)) return;
			const lists = branch.armRecords?.[update.arm]?.repeatParents;
			const drawn = lists && (await (await import('./resume-arm-lists.ts')).drawnLists(input, branch, lists));
			drawnByBranchId.set(branch.id, drawn);
			currentArm = update.arm;
			paintArm(update.arm);
			const html = branchHtmlToString(update.html);
			const fragment = input.renderBranchHtml
				? input.renderBranchHtml(
						html,
						branch.startAnchor.parentNode,
					)
				: html;
			// `resolved` means the module found this arm's parts, so empty text is a value.
			if (
				!update.armRecords &&
				branchFragmentEmpty(fragment) &&
				update.resolved !== true &&
				!branch.declaredEmptyArms?.includes(update.arm)
			)
				throw branchArmEmptyError(branch, update.arm);
			// Replaying the arm already in place splices and announces nothing.
			if (update.arm === painted) {
				const commit = (await loadRangeJournal()).rangeTextCommit(branch.startAnchor, branch.endAnchor, fragment);
				if (commit) return commit;
			}
			// Escalated arms are arm-relative against DOM that does not exist yet.
			// A composed child's escalated render spells its ids in the child's own space.
			// The pass's commit: the range lands in the task its text does.
			if (update.armRecords) {
				const armUpdate = {
					...(composedArmRecordQualifier()?.branchUpdate?.(branch, update as never, input.graph) ?? update),
					html,
				} as ArmCommitUpdate;
				const commit = await input.prepareArmCommit(branch, armUpdate);
				// The @if around this one may have closed while this arm was drawn; a fragment is content still to join the page.
				return async () => {
					if (detached(input.root, branch.startAnchor) && branch.startAnchor.getRootNode().nodeType !== 11) return;
					return commit().then(async () => {
						// A @try arm's own markup records ride the branch, not the re-render.
						if (branch.armBoundaryId)
							for (const id of materializeBranchArmRecords(input, branch, update.arm)) await input.activateBehaviors(id);
						return wireArmLists(input, branch, update.arm, armUpdate.armRecords?.keyedRepeats, drawn);
					});
				};
			}
			return [
				{ type: 'removeRange', locator: `branch:${branch.id}` },
				{ type: 'insertRange', locator: `branch:${branch.id}:start`, fragment },
			] as DomJournalResult;
		}
		// A row built again or a range another commit replaced took this branch's wiring with it.
		const wired = () =>
			branchesById.get(branch.id) === branch && !(branch.armBoundaryId && detached(input.root, branch.startAnchor));
		const releasedWithArm = (release: () => void, at = branch.armBoundaryId) => {
			// The container's list outlives the arm, and a release may keep its arm's elements.
			if (!at) return input.storeContainerSubscription(release);
			if (containerGone) return release();
			armFlipReleasesByBoundary.set(at, [...(armFlipReleasesByBoundary.get(at) ?? []), release]);
		};
		function wireRead(kind: 'test' | 'content', read: ResumeBranchRecord['testReads'][number]) {
			const release = onceRelease(
				input.graph.subscribe({
					// A nested branch its outer flip rewires must not share its stale wiring's id.
					id: `branch-${kind}:${branch.armBoundaryId ? `${branch.armBoundaryId}>` : ''}${branch.id}:${read.graphNodeId}:${read.path.join('.')}`,
					graphNodeId: read.graphNodeId,
					path: read.path,
					async run() {
						if (!wired()) return release();
						// Hold the prior arm while the deciding async computed re-runs (the branch's only test read).
						if (kind === 'test' && input.holdPendingFlip?.(read.graphNodeId)) return;
						// For text, a condition nothing has worked out yet still stands as it was painted.
						const arm = kind === 'test' || input.graph.holds!(branch.testReads[0]?.graphNodeId)
							? readBranchArm(input.graph, branch)
							: currentArm;
						if (kind === 'test' ? arm === currentArm : arm !== currentArm) return;
						return replaceArmRange(arm);
					},
				}),
			);
			releasedWithArm(release);
		}
		for (const testRead of branch.testReads) wireRead('test', testRead);
		for (const contentRead of branch.contentReads ?? []) wireRead('content', contentRead);
	}

	// Escalated toggles need component execution, so the test read re-renders the
	// arm through the boundary's update module.
	function wireEscalatedRecord(record: {
		readonly id: string;
		readonly testReads?: ResumeBranchRecord['testReads'];
		readonly armBoundaryId?: string;
	}): void {
		if (!record.armBoundaryId || !record.testReads?.length || wiredEscalationIds.has(record.id))
			return;
		wiredEscalationIds.add(record.id);
		// No hold needed: resettleBoundary ignores non-settled snapshots.
		for (const testRead of record.testReads)
			input.storeContainerSubscription(
				input.graph.subscribe({
					id: `arm-branch-escalation:${record.id}:${testRead.graphNodeId}:${testRead.path.join('.')}`,
					graphNodeId: testRead.graphNodeId,
					path: testRead.path,
					run: () => input.resettleBoundary?.(record.armBoundaryId!),
				}),
			);
	}

	// Release prior flip subscriptions first: a fresh arm brings fresh anchors.
	async function registerArmBranches(
		boundaryId: string,
		records: ReadonlyArray<RegisteredResumeBranch>,
		// The lists the arm's record set carries: a streamed arm brings them with it.
		armLists?: ReadonlyArray<ResumeKeyedRepeatRecord>,
		// The arm's computed records, which those lists' collections may derive from.
		armComputed?: ArmCommitUpdate['computed'],
		// What the commit that brought them drew their lists from.
		painted?: PaintSnapshot,
	): Promise<string[]> {
		for (const release of armFlipReleasesByBoundary.get(boundaryId) ?? []) release();
		armFlipReleasesByBoundary.delete(boundaryId);
		const behaviorHostIds: string[] = [],
			lists: Array<Promise<void> | undefined> = [];
		for (const record of records) {
			// A decided branch wires with no test; unwirable is a record with neither
			// a test to read nor an arm the render painted.
			const flips = Boolean(record.testReads?.length);
			if (!flips && typeof record.takenArm !== 'number') continue;
			const live = isLiveComment(record.startAnchor) && isLiveComment(record.endAnchor);
			if (flips && (!record.symbolId || !live)) {
				wireEscalatedRecord({ ...record, armBoundaryId: boundaryId });
				continue;
			}
			if (!live) continue;
			const branch = {
				...record,
				armBoundaryId: boundaryId,
				...(armLists?.length && { armLists }),
				...(armLists?.length && armComputed?.length && { armComputed }),
			};
			wireBranchRecord(branch);
			const arm = currentArmByBranchId.get(branch.id);
			if (arm === undefined || !branch.armRecords?.[arm]) continue;
			behaviorHostIds.push(...materializeBranchArmRecords(input, branch, arm));
			lists.push(wireArmLists(input, branch, arm, undefined, painted));
		}
		await Promise.all(lists);
		return behaviorHostIds;
	}

	return { registerArmBranches, wireBranchRecord, wireEscalatedRecord };
}

export type ComposedBranchGraph = RuntimeGraph & {
	readonly marklessPageGraph?: RuntimeGraph;
	readonly composedGraphProps?: ResumeBranchRecord['composedGraphProps'];
};

// Read local prop IDs without importing the composition runtime into resume.
export function composedBranchGraph(graph: RuntimeGraph, branch: ResumeBranchRecord): ComposedBranchGraph {
	const routes = branch.composedGraphProps;
	if (!routes?.length) return graph;
	const scope = branch.composedInstancePath ?? '';
	return {
		...graph,
		// Widgets the arm roots are filed against the page's graph, where its handlers look them up.
		...((typeof __MARKLESS_ARM_WIDGETS__ === 'undefined' || __MARKLESS_ARM_WIDGETS__) && {
			marklessPageGraph: (graph as ComposedBranchGraph).marklessPageGraph ?? graph,
		}),
		composedGraphProps: routes,
		read(id: string, path: ReadonlyArray<string> = []) {
			// Resume scoped this symbol, so the id arrives carrying the instance
			// path; `prop:` is not page space, so taking it back off is exact.
			const local = id.startsWith(scope) ? id.slice(scope.length) : id;
			const spread = local === 'prop:props';
			const prop = local.startsWith('prop:') && local.slice('prop:'.length);
			const route = routes.find((one) => one.name === (spread ? path[0] : prop));
			return route
				? graph.read(route.graphNodeId, [...(route.path ?? []), ...path.slice(+spread)])
				: graph.read(id, path);
		},
	};
}

// Rows written straight into an arm follow the arm painted, once it is in the DOM.
function announceArm(root: ResumeDomElement, branch: ResumeBranchRecord, arm: number): void {
	const arms = (root.__marklessBranchArms ??= new Map()),
		shown = arms.get(branch.id) ?? { listeners: new Set() };
	arms.set(
		branch.id,
		Object.assign(shown, { arm, start: branch.startAnchor, end: branch.endAnchor }),
	);
	for (const paint of shown.listeners) paint();
}

// A removed ancestor ends the parent chain short of the root; a host without parent links counts as attached.
function detached(root: unknown, node: unknown): boolean {
	type Linked = { readonly parentNode?: Linked | null };
	for (let at = node as Linked | null | undefined; at; at = at.parentNode)
		if (at === root || at.parentNode === undefined) return false;
	return !!node;
}

function onceRelease(release: () => void): () => void {
	let released = false;
	return () => {
		if (released) return;
		released = true;
		if (typeof release === 'function') release();
	};
}

// The PAINTED arm wins: a minted condition is empty until its first refresh, so the graph would answer else.
function wiredBranchArm(graph: RuntimeGraph, branch: ResumeBranchRecord): number {
	return typeof branch.takenArm === 'number' ? branch.takenArm : readBranchArm(graph, branch);
}

function readBranchArm(graph: RuntimeGraph, branch: ResumeBranchRecord): number {
	const read = branch.testReads[0]!,
		value = graph.read(read.graphNodeId, read.path);
	if (branch.armTests) {
		for (let i = 0; i < branch.armTests.length; i++)
			if (branch.armTests[i] !== null && value === branch.armTests[i]) return i;
		return branch.armTests.indexOf(null);
	}
	return value ? 0 : 1;
}

function isResumeBranchUpdate(value: unknown): value is ResumeBranchUpdate {
	const update = value as { readonly arm?: unknown; readonly html?: unknown } | null;
	return typeof update?.arm === 'number' && isBranchHtml(update.html);
}

function isBranchHtml(value: unknown): value is ResumeBranchUpdate['html'] {
	if (typeof value === 'string') return true;
	return (
		Array.isArray(value) &&
		value.every(
			(record) =>
				typeof record === 'string' ||
				(typeof record === 'object' &&
					record !== null &&
					typeof (record as { readonly text?: unknown }).text === 'string'),
		)
	);
}

function branchHtmlToString(html: ResumeBranchUpdate['html']): string {
	return typeof html === 'string'
		? html
		: html.map((record) => (typeof record === 'string' ? record : record.text)).join('');
}

function materializeBranchArmRecords(
	input: BranchWiring,
	branch: ResumeBranchRecord,
	armIndex: number,
): string[] {
	const set = branch.armRecords?.[armIndex];
	if (!set) return [];
	const { elementHandles, graph } = input;
	const armNodes = nodesBetweenAnchors(branch.startAnchor, branch.endAnchor);
	const claim = (hostPath: ReadonlyArray<number>) => {
		const element = marklessElementAt({ childNodes: armNodes }, hostPath);
		if (!element) return;
		const hostNodeId = armHostId(branch, armIndex, hostPath);
		input.fileHost(hostNodeId, element);
		return { hostNodeId, element };
	};
	for (const { hostPath, ...armEvent } of set.events) {
		const host = claim(hostPath);
		if (host) input.events.addEventRecord(host.element, { ...armEvent, hostNodeId: host.hostNodeId });
	}
	for (const update of set.domUpdates as ReadonlyArray<HostedDomUpdate>) {
		if (!update.symbolId) continue;
		const host = claim(update.hostPath);
		if (!host) continue;
		input.storeHostSubscription(
			host.hostNodeId,
			graph.subscribe({
				// Target in the id: one graph node can drive two attributes on a host.
				id: `arm-dom-update:${host.hostNodeId}:${update.target?.kind ?? ''}:${update.target && 'name' in update.target ? update.target.name : ''}:${update.graphNodeId}:${update.path.join('.')}`,
				graphNodeId: update.graphNodeId,
				path: update.path,
				async run(value: unknown) {
					const symbol = await input.loadSymbol(update.symbolId!);
					return (await symbol({
						graph,
						element: host.element,
						getElementHandle: elementHandles.get,
						// The page id the record carries names nothing while the arm is live.
						domUpdate: { ...update, hostNodeId: host.hostNodeId },
						value,
					})) as DomJournalResult | void;
				},
			}),
		);
	}
	const byHost = new Map<string, ResumeBehaviorRecord[]>();
	for (const behavior of set.behaviors as ReadonlyArray<Hosted<ResumeBehaviorRecord>>) {
		const host = claim(behavior.hostPath);
		if (!host) continue;
		const records = byHost.get(host.hostNodeId) ?? [];
		records.push({ ...behavior, hostNodeId: host.hostNodeId });
		byHost.set(host.hostNodeId, records);
	}
	for (const [hostNodeId, records] of byHost) input.addBehaviorRecords(hostNodeId, records);
	for (const handle of set.elementHandles as ReadonlyArray<
		Hosted<ResumeViewRecord['elementHandles'][number]>
	>) {
		const host = claim(handle.hostPath);
		// The branch id names the instance the arm rendered in.
		if (host) elementHandles.register(host.hostNodeId, handle, host.element, branch.id, graph);
	}
	return [...byHost.keys()];
}

// Loaded only by a page whose arms hold a list, which its records demand, so a flip fetches nothing.
function wireArmLists(
	input: BranchWiring,
	branch: ResumeBranchRecord,
	armIndex: number,
	// The lists an arm's own commit wired.
	committed?: ReadonlyArray<{ readonly id: string }>,
	// What the flip drew these rows from.
	drawn?: PaintSnapshot,
): Promise<void> | undefined {
	const lists = branch.armRecords?.[armIndex]?.repeatParents;
	if (lists)
		return import('./resume-arm-lists.ts').then((module) =>
			module.wireArmLists(input, branch, armIndex, lists, nodesBetweenAnchors(branch.startAnchor, branch.endAnchor), committed, drawn),
		);
}

export function armHostId(branch: ResumeBranchRecord, armIndex: number, hostPath: ReadonlyArray<number>): string {
	return `branch:${branch.id}:arm:${String(armIndex)}:${hostPath.join('.')}`;
}

function isLiveComment(value: unknown): value is ResumeDomComment {
	return (
		!!value &&
		typeof value === 'object' &&
		(value as { readonly nodeType?: number }).nodeType === 8
	);
}

// Composition strips the flip machinery off a branch whose test is a constant
// or absent prop; the arm it painted keeps its records and still has to wire.
function isDecidedBranch(branch: {
	readonly testReads?: ReadonlyArray<unknown>;
	readonly takenArm?: number;
	readonly armRecords?: ReadonlyArray<unknown>;
}): boolean {
	return (
		!branch.testReads?.length &&
		typeof branch.takenArm === 'number' &&
		Boolean(branch.armRecords?.[branch.takenArm])
	);
}

function materializeBranchLocators(
	root: ResumeDomElement,
	branches: NonNullable<ResumeViewRecord['branches']>,
): Array<RegisteredResumeBranch> {
	const records: RegisteredResumeBranch[] = [],
		comments = pageCommentCensus(root);
	for (const branch of branches) {
		if (!branch.symbolId || !branch.testReads?.length) {
			if (!isDecidedBranch(branch)) continue;
		}
		// Arm-scoped records arrive with LIVE anchors, resolved by
		// expandBoundaryArmRecords in the owning boundary's own census.
		const live = isLiveComment(branch.startAnchor) && isLiveComment(branch.endAnchor);
		const startAnchor = live
				? branch.startAnchor
				: comments[branch.startAnchor.index],
			endAnchor = live
				? branch.endAnchor
				: comments[branch.endAnchor.index];
		if (!startAnchor)
			throw missingCommentAnchorError(branch.id, 'startAnchor', branch.startAnchor.index);
		if (!endAnchor)
			throw missingCommentAnchorError(branch.id, 'endAnchor', branch.endAnchor.index);
		records.push({ ...branch, startAnchor, endAnchor } as RegisteredResumeBranch);
	}
	return records;
}

// The arm is its anchors' siblings between them; walking from the root per branch made resume quadratic.
function nodesBetweenAnchors(startAnchor: ResumeDomNode, endAnchor: ResumeDomNode): ResumeDomNode[] {
	type Sibling = ResumeDomNode & { readonly nextSibling?: Sibling | null };
	const nodes: ResumeDomNode[] = [];
	for (let node = (startAnchor as Sibling).nextSibling; node && node !== endAnchor; node = node.nextSibling)
		nodes.push(node);
	return nodes;
}

function missingCommentAnchorError(
	id: string,
	name: 'startAnchor' | 'endAnchor',
	index: number,
): Error {
	return branchRuntimeError(
		`Resume locator ${id} ${name} expected a comment at DOM order index ${String(index)}.`,
		'MARKLESS_RESUME_LOCATOR_MISSING',
		{},
	);
}

function branchRuntimeError(message: string, code: string, fields: Record<string, unknown>): Error {
	const error = new Error(message) as Error & Record<string, unknown>;
	error.name = 'RuntimeResumeError';
	error.code = code;
	Object.assign(error, fields);
	error.docsUrl = `https://markless.dev/errors/${code}`;
	return error;
}

function branchFragmentEmpty(fragment: unknown): boolean {
	if (typeof fragment === 'string') return fragment.length === 0;
	if (fragment && typeof fragment === 'object' && 'childNodes' in fragment)
		return branchFragmentEmpty(
			Array.from((fragment as { readonly childNodes?: ArrayLike<unknown> }).childNodes ?? []),
		);
	if (!Array.isArray(fragment)) return false;
	return (
		fragment.length === 0 ||
		!fragment.some((node) => node && typeof node === 'object' && 'nodeType' in node)
	);
}

function branchArmEmptyError(branch: ResumeBranchRecord, arm: number): Error {
	return branchRuntimeError(
		`MARKLESS_BRANCH_ARM_EMPTY: Branch ${branch.id} resolved arm ${String(arm)} to an empty fragment.`,
		'MARKLESS_BRANCH_ARM_EMPTY',
		{
			phase: 'runtime',
			branchId: branch.id,
			sourceBranchId: branch.sourceId,
			branchSiteId: branch.sourceId ?? branch.id,
			arm,
			symbolId: branch.symbolId,
		},
	);
}
