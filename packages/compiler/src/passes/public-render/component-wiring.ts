import type { Node } from '@markless/yuku/yuku';
import { readsProjectedChildren } from './shared-seed-pass.ts';
import { isEventAttribute, normalizeEventName } from '../../ast/events.ts';
import { getIdentifierName } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import {
	getElementTagName,
	isHostTagName,
	isIgnorableJsxTextNode as isIgnorableTextNode,
	isSpreadAttribute,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import { browserReadPath } from '../../artifact-helpers/graph-paths.ts';
import { NAME } from '../../artifact-helpers/names.ts';
import { composesItself } from '../../component-edge-instance.ts';
import type { ComponentEdge } from './types.ts';

const CALLED_NAME = new RegExp(`(${NAME})\\s*\\(`, 'gu');

export function boundSymbolsForEdge(
	edge: ComponentEdge | undefined,
	symbols: ReadonlyMap<string, string>,
): Readonly<Record<string, string>> {
	if (!edge) return {};
	const prefix = `bound:${edge.id}:`;
	return Object.fromEntries(
		[...symbols].flatMap(([key, value]) =>
			key.startsWith(prefix) ? [[key.slice(prefix.length), value]] : [],
		),
	);
}

export function componentEdgeGraphRoutes(
	edge: ComponentEdge | undefined,
	hasProjection = false,
	asyncGraphNodeIds?: ReadonlySet<string>,
	symbols?: ReadonlyMap<string, string>,
) {
	const routes = (edge?.props ?? []).map((prop) =>
		prop.kind === 'graph-reference'
			? {
					name: prop.name,
					graphNodeId: prop.graphNodeId,
					// The runtime reads an async value whole through its snapshot's value.
					path: asyncGraphNodeIds ? browserReadPath(prop.graphNodeId, prop.path, asyncGraphNodeIds) : prop.path,
				}
			: {
					name: prop.name,
					kind: neverMoves(prop) ? 'compiler-known-constant' : prop.kind,
					// A child that hands this prop to an event as is cancels with it during the dispatch.
					...(prop.kind === 'callback' && prop.syncPolicy ? { syncPolicy: prop.syncPolicy } : {}),
					...(rowItemProp(prop) ? { rowItem: true as const } : {}),
					...(prop.kind === 'spread'
						? { graphNodeId: prop.graphNodeId, path: prop.path, excludeNames: prop.excludeNames }
						: {}),
				},
	);
	if (!hasProjection || routes.some((route) => route.name === 'children')) return routes;
	return [...routes, childrenRoute(edge, symbols)];
}

export function neverMoves(prop: ComponentEdge['props'][number]): boolean {
	return (
		prop.kind === 'serializable' ||
		(prop.kind === 'opaque' && !prop.rowRead && Boolean(prop.fixedValue || prop.buildTimeValue))
	);
}

/** A row's item or index under its key, or a value worked out from one: it can change, and the child's own prop cell follows it there. */
export function rowItemProp(prop: ComponentEdge['props'][number]): boolean {
	return prop.kind === 'opaque' && (!!prop.rowRead || !!prop.readsRow) && !prop.fixedValue;
}

/** Children this component was given and passes on: the child keeps its served copy, and its text follows this component's. */
export function passedOnTexts(edge: ComponentEdge | undefined) {
	const text = edge?.children.text;
	return text && readsProjectedChildren(text) ? [{ graphNodeId: text.graphNodeId, path: text.path }] : undefined;
}

// Text-only children are one text node the child follows like any prop; marked and passed-on texts ride the projection.
function childrenRoute(edge: ComponentEdge | undefined, symbols?: ReadonlyMap<string, string>) {
	const text = edge?.children.text;
	const texts = passedOnTexts(edge) ?? (edge && markedTextRoutes(edge, symbols));
	return text && !passedOnTexts(edge)
		? { name: 'children', graphNodeId: text.graphNodeId, path: text.path, projected: true }
		: {
				name: 'children',
				kind: 'projection',
				...(texts ? { texts } : {}),
			};
}

/** Each marked text's value, the comment that finds it in the child's element, and this module's own write of it. */
export function markedTextRoutes(edge: ComponentEdge, symbols?: ReadonlyMap<string, string>) {
	return edge.children.markedTexts?.map(({ graphNodeId, path, mark }) => ({
		graphNodeId,
		path,
		target: { kind: 'text', mark },
		writer: symbols?.get(`${edge.id}:text:${mark}`),
	}));
}

/** The props whose callback a component's composer may stand in for: a level of one that renders itself finds its own. */
export function composerCallbackNames(
	propNames: ReadonlyArray<string>,
	componentName: string,
	edges: ReadonlyArray<ComponentEdge>,
): ReadonlyArray<string> {
	return composesItself(componentName, edges) ? [] : propNames;
}

export function collectSsrPropEvents(
	root: Node,
	propNames: ReadonlyArray<string>,
	source: string,
	hostLocators: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly hostPath: ReadonlyArray<number>;
	}>,
	semanticEvents: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly handlerSource?: string;
	}> = [],
) {
	const hostNodeIdByPath = new Map(
		hostLocators.map((locator) => [JSON.stringify(locator.hostPath), locator.hostNodeId]),
	);
	const events: Array<{
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly propName: string;
		readonly wraps?: true;
	}> = authoredPropEvents(root, propNames, source).flatMap((event) => {
		const hostNodeId = hostNodeIdByPath.get(JSON.stringify(event.hostPath));
		if (!hostNodeId) return [];
		// The semantic graph relays `onClick={onPress}` as `(event) => onPress?.(event)`, which hands the callback its event.
		const relayed = semanticEvents.some(
			(candidate) =>
				candidate.hostNodeId === hostNodeId &&
				candidate.eventName === event.eventName &&
				candidate.handlerSource !== undefined &&
				candidate.handlerSource.trim() !== event.propName,
		);
		return [
			{
				hostNodeId,
				eventName: event.eventName,
				propName: event.propName,
				...(relayed ? { wraps: true as const } : {}),
			},
		];
	});
	const propNameSet = new Set(propNames);
	for (const event of semanticEvents) {
		const handlerSource = event.handlerSource;
		if (handlerSource === undefined) continue;
		const invokedProps = [...handlerSource.matchAll(CALLED_NAME)]
			.map((match) => match[1]!)
			.filter((name) => propNameSet.has(name));
		if (invokedProps.length !== 1) continue;
		const propName = invokedProps[0]!;
		if (
			!events.some(
				(candidate) =>
					candidate.hostNodeId === event.hostNodeId &&
					candidate.eventName === event.eventName &&
					candidate.propName === propName,
			)
		)
			events.push({
				hostNodeId: event.hostNodeId,
				eventName: event.eventName,
				propName,
				// A handler around the call, not the prop itself: its own arguments and statements matter.
				wraps: true,
			});
	}
	return events;
}

function authoredPropEvents(
	root: Node,
	propNames: ReadonlyArray<string>,
	source: string,
): ReadonlyArray<{
	readonly eventName: string;
	readonly hostPath: ReadonlyArray<number>;
	readonly propName: string;
}> {
	const propNameSet = new Set(propNames);
	const events: Array<{
		readonly eventName: string;
		readonly hostPath: ReadonlyArray<number>;
		readonly propName: string;
	}> = [];

	const visit = (node: Node, path: ReadonlyArray<number>): void => {
		if (node.type !== 'JSXElement' && node.type !== 'JSXFragment') return;

		const tagName = node.type === 'JSXElement' ? getElementTagName(node) : null;
		if (node.type === 'JSXElement' && tagName && isHostTagName(tagName)) {
			for (const attribute of node.openingElement.attributes) {
				if (isSpreadAttribute(attribute)) continue;
				const name = getIdentifierName(attribute.name);
				if (!name || !isEventAttribute(name)) continue;

				const expression = unwrapExpressionContainer(attribute.value);
				const propName = expression ? expressionSource(expression, source) : '';
				if (!propNameSet.has(propName)) continue;

				events.push({
					eventName: normalizeEventName(name),
					hostPath: path,
					propName,
				});
			}
		}

		let childDomIndex = 0;
		for (const child of node.children) {
			if (isIgnorableTextNode(child)) continue;
			if (child.type === 'JSXElement') visit(child, [...path, childDomIndex]);
			childDomIndex++;
		}
	};

	visit(root, []);
	return events;
}
