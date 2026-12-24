import { marklessSsrSpreadProps } from './ssr.ts';

type EdgeProp = {
	readonly name: string;
	readonly kind?: string;
	readonly graphNodeId?: string;
	readonly path?: ReadonlyArray<string>;
	readonly excludeNames?: ReadonlyArray<string>;
};

/** A placed child's props with each spread replaced by the names it carried, each routed to where its value lives; the last to name a prop wins, as on the tag. */
export function marklessSpreadRoutes<P extends EdgeProp>(
	props: ReadonlyArray<P>,
	read: (graphNodeId: string, path: ReadonlyArray<string>) => unknown,
): ReadonlyArray<P> {
	const routes = new Map<string, P>();
	const add = (prop: P) => {
		routes.delete(prop.name);
		routes.set(prop.name, prop);
	};
	for (const prop of props) {
		if (prop.kind !== 'spread' || !prop.graphNodeId) {
			add(prop);
			continue;
		}
		const { graphNodeId, path = [], excludeNames } = prop;
		for (const name of Object.keys(marklessSsrSpreadProps(read(graphNodeId, path), excludeNames)))
			add({ ...prop, name, kind: 'graph-reference', path: [...path, name] });
	}
	return [...routes.values()];
}
