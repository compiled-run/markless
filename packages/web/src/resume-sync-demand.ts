import { asyncPlanes } from './reconcile-plane-slot.ts';
import type { ResumePreparedCore, ResumeRuntimeInput } from './resume-types.ts';

// Held once loaded: every import() of an evaluated module still resolves a task later.
let syncComputedModule: typeof import('./resume-sync-computed.ts') | undefined;

// Both record kinds answer the same two questions: which node to write, and
// which symbol derives it. A sync computed derives its own value; a shared seed
// re-runs the component's own seed expression over the props it reads.
type DemandRecord = {
	readonly graphNodeId: string;
	readonly deriveSymbolId: string;
	readonly deriveOnRead?: true;
	readonly dependencies?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

type DemandInput = Parameters<typeof wireSyncComputedDemandRecordsWithoutLoadingCapability>[0];

// Spec 03: the records a value derives from when read, with what runs each derive, by page root: an arm's graph is a copy (fns/unsent-props.ts).
export const syncComputedDemands = new WeakMap<DemandInput['root'], DemandInput[]>();

export function wireSyncComputedDemandTriggersWithoutLoadingCapability(input: {
	readonly graph: ResumeRuntimeInput['graph'];
	readonly state: ResumeRuntimeInput['state'];
	readonly root: ResumeRuntimeInput['root'];
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly elementHandles: ResumePreparedCore['elementHandles'];
	readonly storeContainerSubscription: (release: () => void) => void;
}): Promise<void> {
	return wireSyncComputedDemandRecordsWithoutLoadingCapability({
		...input,
		computed: input.state?.computed ?? [],
		sharedSeeds: input.state?.sharedSeeds,
	});
}

export function wireSyncComputedDemandRecordsWithoutLoadingCapability(input: {
	readonly graph: ResumeRuntimeInput['graph'];
	readonly computed: NonNullable<ResumeRuntimeInput['state']>['computed'];
	readonly allComputed?: NonNullable<ResumeRuntimeInput['state']>['computed'];
	readonly sharedSeeds?: NonNullable<ResumeRuntimeInput['state']>['sharedSeeds'];
	readonly root: ResumeRuntimeInput['root'];
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly elementHandles: ResumePreparedCore['elementHandles'];
	readonly storeContainerSubscription: (release: () => void) => void;
	/** The records belong to markup the browser just built (an arm a press showed), not to the page it resumed. */
	readonly built?: true;
}): Promise<void> {
	const records = [
		...input.computed.filter(
			(record) => record.async === false && typeof record.deriveSymbolId === 'string',
		),
		...(input.sharedSeeds ?? []),
	] as ReadonlyArray<DemandRecord>;
	const graph = input.graph;
	const all = input.allComputed ?? input.computed;
	syncComputedDemands.set(input.root, [...(syncComputedDemands.get(input.root) ?? []).filter((demand) => demand.graph === graph), { ...input, computed: all }]);
	let byNode: import('./resume-sync-computed.ts').RecordsByNode | undefined;
	const at = (module: NonNullable<typeof syncComputedModule>, computed: DemandRecord) => ({
		computed,
		byNode: (byNode ??= module.indexRecordsByNode(all)),
		graph,
		root: input.root,
		loadSymbol: input.loadSymbol,
		elementHandles: input.elementHandles,
	});
	for (const computed of records) {
		for (const dependency of computed.dependencies ?? []) {
			input.storeContainerSubscription(
				input.graph.subscribe({
					id: `sync-computed-demand:${computed.graphNodeId}:${computed.deriveSymbolId}:${dependency.graphNodeId}:${dependency.path.join('.')}`,
					graphNodeId: dependency.graphNodeId,
					path: dependency.path,
					async run() {
						const done = graph.asyncPlane?.()?.startDerive(computed.graphNodeId);
						const module = (syncComputedModule ??=
							await import('./resume-sync-computed.ts'));
						await (graph.pullBeforeRead && computed.deriveOnRead
							? module.refreshWhenShown(at(module, computed), syncComputedDemands.get(input.root)!)
							: module.refreshSyncComputed(at(module, computed))
						).finally(done);
					},
				}),
			);
		}
	}
	// A value the page does not carry (a module constant, or a computed of a component the browser built) waits for no write: its first read derives it.
	const constant =
		graph.pullBeforeRead &&
		records.find(
			(record) => record.deriveOnRead && graph.read(record.graphNodeId, []) === undefined,
		);
	// An async value's key may read a sync computed nothing derived yet: the async plane derives it now.
	const keys =
		asyncPlanes.deriveAsyncKeys?.(
			{ graph, root: input.root, loadSymbol: input.loadSymbol, elementHandles: input.elementHandles },
			records as never,
			all,
		) ?? Promise.resolve();
	return constant
		? import('./resume-sync-computed.ts')
				.then((module) =>
					(syncComputedModule ??= module).refreshWhenShown(
						at(module, constant),
						syncComputedDemands.get(input.root)!,
						true,
						input.built,
					),
				)
				.then(() => keys)
		: keys;
}
