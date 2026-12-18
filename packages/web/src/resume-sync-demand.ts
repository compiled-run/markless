import type { RuntimeGraph } from '@markless/runtime';
import { asyncPlanes } from './reconcile-plane-slot.ts';
import type { ResumePreparedCore, ResumeRuntimeInput } from './resume-types.ts';

type Records = NonNullable<ResumeRuntimeInput['state']>['computed'];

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

// Spec 03: the record lists a computed that only markup reads re-derives from when read.
const onReadBatches = new WeakMap<RuntimeGraph, Records[]>();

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
	const batches = graph.pullBeforeRead && (onReadBatches.get(graph) ?? []);
	if (batches) onReadBatches.set(graph, [...batches, all]);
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
						await (batches && computed.deriveOnRead
							? module.refreshWhenShown(at(module, computed), onReadBatches.get(graph)!)
							: module.refreshSyncComputed(at(module, computed))
						).finally(done);
					},
				}),
			);
		}
	}
	// A sync computed the page does not carry, which a browser render can read before any write derives it, derives at that first read.
	const unserved = graph.pullBeforeRead
		? input.computed.filter(
				(record) =>
					record.async === false &&
					typeof record.deriveSymbolId === 'string' &&
					!record.deriveOnRead &&
					graph.read(record.graphNodeId, []) === undefined,
			)
		: [];
	if (unserved.length > 0) {
		// Started since the last settle, so a render that read one, even one that has since landed, renders again.
		const started: Promise<void>[] = [];
		for (const computed of unserved as ReadonlyArray<DemandRecord>)
			graph.pullBeforeRead!(computed.graphNodeId, () => {
				// A write derived it since: nothing to pull.
				if (graph.read(computed.graphNodeId, []) !== undefined) return;
				started.push(
					import('./resume-sync-computed.ts')
						.then((module) => (syncComputedModule ??= module).refreshSyncComputed(at(module, computed)))
						.catch(() => undefined),
				);
			});
		input.storeContainerSubscription(
			graph.subscribeWrite?.({
				graphNodeId: unserved[0]!.graphNodeId,
				settle: () => (started.length ? Promise.all(started.splice(0)).then(() => undefined) : undefined),
				run() {},
			}) ?? (() => {}),
		);
	}
	// A value the page does not carry (a module constant, or a computed of a component the browser built) waits for no write: its first read derives it.
	const constant =
		batches &&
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
						onReadBatches.get(graph)!,
						true,
						input.built,
					),
				)
				.then(() => keys)
		: keys;
}
