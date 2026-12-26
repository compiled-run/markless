import type { RuntimeGraph } from '@markless/runtime';
import { readKeyedRepeatCollection, type wireKeyedRepeats } from '../resume-keyed-repeats.ts';
import type { ResumeKeyedRepeatRecord } from '../resume-types.ts';

type Scoped = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string> };
type RowCollectionReader = (source: string, item: unknown, index: number) => unknown;
type RowMintHost = {
	readonly __marklessRowMint: (
		...load: unknown[]
	) => Promise<{
		readonly slotReader?: (repeat: ResumeKeyedRepeatRecord, graph: RuntimeGraph) => unknown;
	}>;
};

/**
 * Nested lists written as an expression over their enclosing rows
 * (`cards.filter((card) => card.lane === lane.key)`). Each instance reads its list
 * at the address its record names (the enclosing item, a `'*'` path no other read
 * spells) through the owning component's render-data reader, in the enclosing
 * row's scope, and moves when the enclosing rows' collection or any node the
 * expression reads is written. The reader loads once, so a row wires at once.
 */
export async function nestedRowCollections(
	wire: Parameters<typeof wireKeyedRepeats>[0],
	rowComponentHost?: Parameters<typeof wireKeyedRepeats>[1],
): Promise<(enclosing: ResumeKeyedRepeatRecord, record: ResumeKeyedRepeatRecord, item: () => unknown) => RuntimeGraph> {
	const graph = wire.graph;
	const surface = await wire.renderData?.();
	const { slotReader } = await (globalThis as typeof globalThis & RowMintHost).__marklessRowMint(
		() => surface,
		graph,
		rowComponentHost,
	);
	let instances = 0;
	return (enclosing, record, item) => {
		const collection = record.enclosingRow!.collection!;
		if (!slotReader) throw new Error(`MARKLESS_REPEAT_ROW_SLOT_READER_MISSING: ${enclosing.id}`);
		const read = slotReader(
			{ ...enclosing, rowTemplate: { html: '', componentName: collection.componentName } },
			graph,
		) as RowCollectionReader;
		const id = `@row:${++instances}`;
		const at = { graphNodeId: record.collectionGraphNodeId ?? '', path: record.collectionPath };
		const gone = () => item() === undefined;
		const value = () =>
			read(collection.source, item(), readKeyedRepeatCollection(graph, enclosing).indexOf(item()));
		// The enclosing rows' own collection, where an instance over a path on the enclosing item subscribes too.
		const sources: ReadonlyArray<Scoped> = [
			{ graphNodeId: at.graphNodeId, path: at.path.slice(0, at.path.indexOf('*')) },
			...(collection.reads ?? []),
		];
		const mine = (entry: Scoped) =>
			entry.graphNodeId === at.graphNodeId && `${entry.path}` === `${at.path}`;
		const eachSource = (subscribe: (source: Scoped, index: number) => () => void) => {
			const releases = sources.map(subscribe);
			return () => {
				for (const release of releases) release();
			};
		};
		const plane = graph.asyncPlane;
		return {
			...graph,
			read: (graphNodeId, path = []) =>
				mine({ graphNodeId, path }) ? value() : graph.read(graphNodeId, path),
			// While an async input refreshes, rows read through the plane's shown reader, which knows only the page's own nodes.
			...(plane
				? {
						asyncPlane: () => {
							const own = plane();
							return (
								own && {
									...own,
									shownRead: (dependencies) => {
										const shown = own.shownRead(dependencies);
										return (
											shown &&
											((graphNodeId, path = []) =>
												mine({ graphNodeId, path }) ? value() : shown(graphNodeId, path))
										);
									},
								}
							);
						},
					}
				: {}),
			subscribe: (subscription) =>
				mine(subscription)
					? eachSource((source, index) =>
							graph.subscribe({
								...subscription,
								id: `${subscription.id}${id}:${index}`,
								graphNodeId: source.graphNodeId,
								...(source.path ? { path: source.path } : {}),
								run: () => (gone() ? undefined : subscription.run(value())),
							}),
						)
					: graph.subscribe({ ...subscription, id: `${subscription.id}${id}` }),
			...(graph.subscribeWrite
				? {
						subscribeWrite: (observer) =>
							mine(observer)
								? eachSource((source) =>
										graph.subscribeWrite!({
											...observer,
											graphNodeId: source.graphNodeId,
											...(source.path ? { path: source.path } : {}),
											run: () => gone() || observer.run(),
										}),
									)
								: graph.subscribeWrite!(observer),
					}
				: {}),
		};
	};
}
