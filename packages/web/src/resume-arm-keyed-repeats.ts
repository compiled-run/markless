import type {
	ElementHandleRegistry,
	ResumeDomElement,
	ResumeKeyedRepeatRecord,
	ResumeRuntimeInput,
	PaintSnapshot,
} from './resume-types.ts';
import type { ResumeEventWiring } from './resume-events.ts';
import type { BuiltRowRepeats, RowBehaviorsRoot } from './fns/row-behaviors.ts';

declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
declare const __MARKLESS_ROW_HANDLES__: boolean;

// An arm's rows adopt the served ones only once the computed they read from holds the served value.
export async function wireArmKeyedRepeats(
	runtime: ResumeRuntimeInput,
	records: ReadonlyArray<ResumeKeyedRepeatRecord>,
	host: {
		readonly elementsByHostId: Map<string, ResumeDomElement>;
		readonly events: ResumeEventWiring;
		readonly elementHandles: ElementHandleRegistry;
		readonly storeHostSubscription: (hostNodeId: string, release: () => void) => void;
	},
	rowComponentHost?: import('./fns/row-component-mint.ts').RowComponentMintHost,
	painted?: PaintSnapshot,
	// The arm's own records: a computed a component in the arm declares is not in the page's.
	armComputed?: NonNullable<ResumeRuntimeInput['state']>['computed'],
	// The records of the arm a branch shows: they derive a collection only where its node holds no value.
	shownArmComputed?: NonNullable<ResumeRuntimeInput['state']>['computed'],
): Promise<void> {
	const { primeKeyedRepeatCollections, wireKeyedRepeats, readKeyedRepeatCollection } =
		await import('./resume-keyed-repeats-lazy.ts');
	painted ??= records[0]?.drawn?.(runtime.graph, records);
	await primeKeyedRepeatCollections({
		graph: runtime.graph,
		repeats: records,
		computed: [...(runtime.state?.computed ?? []), ...(armComputed ?? []), ...(shownArmComputed ?? [])],
		root: runtime.root,
		loadSymbol: runtime.loadSymbol,
		elementHandles: host.elementHandles,
		arm: new Set((armComputed ?? []).map((record) => record.graphNodeId)),
	});
	// Rows drawn from what the collection still holds adopt it as it is, so no reconcile runs over them.
	for (const record of shownArmComputed ? records : [])
		try {
			const items = painted?.collections?.get(record.id);
			if (items && JSON.stringify(items) === JSON.stringify(readKeyedRepeatCollection(runtime.graph, record)))
				painted!.collections!.delete(record.id);
		} catch {}
	if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) {
		for (const record of records) ((globalThis as BuiltRowRepeats).__marklessBuiltRowRepeats ??= new WeakSet()).add(record);
		// A page whose only rows are in an arm has no page-level repeat to have put this on its root.
		(runtime.root as RowBehaviorsRoot).__marklessRowBehaviorsHost ??= {
			loadSymbol: runtime.loadSymbol,
			getElementHandle: host.elementHandles.get,
		};
	}
	if (typeof __MARKLESS_ROW_HANDLES__ === 'undefined' || __MARKLESS_ROW_HANDLES__)
		host.elementHandles.registerRows?.(records);
	for (const record of records)
		await wireKeyedRepeats(
			{
				graph: runtime.graph,
				view: {
					...runtime.view,
					keyedRepeats: [record, ...records.filter((each) => each.enclosingRow)],
				},
				elementsByHostId: host.elementsByHostId,
				events: host.events,
				storeContainerSubscription: (release) =>
					host.storeHostSubscription(record.parentHostNodeId, release),
				renderData: runtime.renderData,
				pageRepeats: runtime.view.keyedRepeats,
				painted,
			},
			rowComponentHost,
		);
}
