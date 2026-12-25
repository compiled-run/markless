import { readsProjectedChildren } from './shared-seed-pass.ts';
import { isEventAttribute, normalizeEventName } from '../../ast/events.ts';
import { asNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import {
	getElementAttributes,
	getElementTagName,
	isHostTagName,
	isIgnorableJsxTextNode as isIgnorableTextNode,
	isSpreadAttribute,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import { browserReadPath } from '../../artifact-helpers/graph-paths.ts';
import { emitHtmlChildren } from './html.ts';
import { componentEdgeInstanceSegment, objectPropertyName } from './shared.ts';
import type { ComponentEdge, CsrRenderContext, SsrRenderContext } from './types.ts';

export function emitSsrComponent(
	node: AnyNode,
	componentName: string,
	context: SsrRenderContext,
): string {
	const localName = context.componentImports.get(componentName);
	if (!localName) return '""';
	const edge = context.componentEdges[context.nextComponentEdgeIndex++];
	const childIndex = context.nextChildIndex++;
	const props = ssrComponentPropsSource(node, context, edge, context.callbackSymbols);
	const placement = {
		hostPrefix: `c${childIndex}:`,
		symbolPrefix: componentEdgeInstanceSegment(edge, context.componentEdges),
		graphProps: componentEdgeGraphRoutes(edge, hasChildrenProjection(node), undefined, context.callbackSymbols),
		boundSymbols: boundSymbolsForEdge(edge, context.callbackSymbols),
	};

	return `(await marklessSsrRenderChild(marklessSsrChildren, ${localName}, { ${props.join(', ')} }, { hostPrefix: ${JSON.stringify(placement.hostPrefix)}, symbolPrefix: ${JSON.stringify(placement.symbolPrefix)}, localIndex: marklessSsrHostLocators.length, graphProps: ${JSON.stringify(placement.graphProps)}, boundSymbols: ${JSON.stringify(placement.boundSymbols)} }, marklessSsrRenderContext))`;
}

// Component invocation inside a keyed repeat row (SSR): the row mapper
// executes the component per row with the item in scope and splices the html.
// No child composition record exists (rows repeat; composed records cannot),
// so the row-child helper fail-closes on interactive child output. The
// component edge is still consumed to keep later edges document-aligned.
export function emitSsrRowComponent(
	node: AnyNode,
	componentName: string,
	context: SsrRenderContext,
): string {
	const localName = context.componentImports.get(componentName);
	if (!localName) return '""';
	const edge = context.componentEdges[context.nextComponentEdgeIndex++];
	const props = ssrComponentPropsSource(node, context, edge, context.callbackSymbols);
	return `(await marklessSsrRowChild(${localName}, { ${props.join(', ')} }, ${JSON.stringify(componentName)}))`;
}

// CSR mirror of emitSsrRowComponent: renders the child synchronously and
// splices its markup into the row html string.
export function emitCsrRowComponent(
	node: AnyNode,
	componentName: string,
	context: CsrRenderContext,
): string {
	const localName = context.componentImports.get(componentName);
	if (!localName) return '""';
	const edge = context.componentEdges[context.nextComponentEdgeIndex++];
	const props = componentPropsSource(node, context, edge, context.callbackSymbols);
	return `marklessCsrRowChild(${localName}, { ${props.join(', ')} }, ${JSON.stringify(componentName)})`;
}

// Component invocation projected through another component's children prop
// (CSR string emission): placeholder replacement cannot reach projected
// content, so the child renders markup-only via a synchronous splice — SSR
// already composes these children, and silently dropping them lost router
// <Link> anchors on client-side route swaps. Interactive child output refuses
// loudly at render (the projected-child helper fail-closes).
export function emitCsrProjectedComponent(
	node: AnyNode,
	componentName: string,
	context: CsrRenderContext,
): string {
	const localName = context.componentImports.get(componentName);
	if (!localName) return '""';
	const edge = context.componentEdges[context.nextComponentEdgeIndex++];
	const props = componentPropsSource(node, context, edge, context.callbackSymbols);
	return `marklessCsrProjectedChild(${localName}, { ${props.join(', ')} }, ${JSON.stringify(componentName)})`;
}

function componentPropsSource(
	node: AnyNode,
	context: CsrRenderContext,
	edge: ComponentEdge | undefined,
	callbackSymbols: ReadonlyMap<string, string>,
): string[] {
	const source = context.source;
	const props = getElementAttributes(node).flatMap((attribute) => {
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
		// A spread carries the part's own rest props across the edge, the way SSR
		// already emits it; dropping it here lost every forwarded attribute.
		if (!name) return componentAttributePropSource(attribute, source);
		const callbackSymbolId = edge ? callbackSymbols.get(`${edge.id}:${name}`) : undefined;
		if (callbackSymbolId) {
			return `${objectPropertyName(name)}: marklessCsrCallback(${JSON.stringify(callbackSymbolId)})`;
		}
		return componentAttributePropSource(attribute, source);
	});
	// Children render in the PARENT's template space: branch sites and keyed
	// repeats authored inside them belong to the parent's semantic streams, so
	// their gates/plans (and index consumption) must flow through — otherwise
	// an arm-scoped flip site inside projected children loses its anchors.
	// Component invocations inside projected children render markup-only
	// through the projected-child/row-child splice (childReplacements cannot
	// reach placeholders that live inside another child's rendered output).
	const childrenContext: CsrRenderContext = {
		mode: 'csr',
		source,
		componentEdges: context.componentEdges,
		componentImports: context.componentImports,
		callbackSymbols: context.callbackSymbols,
		nextComponentEdgeIndex: context.nextComponentEdgeIndex,
		childrenMarkupOnly: true,
		branchSites: context.branchSites,
		branchReactivityGates: context.branchReactivityGates,
		nextBranchSiteIndex: context.nextBranchSiteIndex,
		keyedRepeats: context.keyedRepeats,
		repeatGates: context.repeatGates,
		nextRepeatIndex: context.nextRepeatIndex,
		styleScopeClass: context.styleScopeClass,
		armHostIdByNode: context.armHostIdByNode,
	};
	const children = emitHtmlChildren(node, childrenContext);
	context.nextComponentEdgeIndex = childrenContext.nextComponentEdgeIndex;
	context.nextBranchSiteIndex = childrenContext.nextBranchSiteIndex;
	context.nextRepeatIndex = childrenContext.nextRepeatIndex;
	if (children !== '""') {
		props.push(`children: ${children}`);
	}
	return props;
}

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

function ssrComponentPropsSource(
	node: AnyNode,
	context: SsrRenderContext,
	edge: ComponentEdge | undefined,
	callbackSymbols: ReadonlyMap<string, string>,
): string[] {
	const props = getElementAttributes(node).flatMap((attribute) =>
		componentAttributePropSource(attribute, context.source),
	);
	const children = emitHtmlChildren(node, context);
	if (children !== '""') {
		props.push(`children: ${children}`);
	}
	const callbackEntries = (edge?.props ?? []).flatMap((prop) => {
		const callbackSymbolId = edge ? callbackSymbols.get(`${edge.id}:${prop.name}`) : undefined;
		if (callbackSymbolId) {
			return `${JSON.stringify(prop.name)}: ${JSON.stringify(callbackSymbolId)}`;
		}
		if (prop.kind !== 'graph-reference') return [];
		if (prop.graphNodeId === 'prop:props') {
			return `${JSON.stringify(prop.name)}: marklessSsrCallbackSymbol(marklessSsrProps, ${JSON.stringify(prop.path)})`;
		}
		if (prop.graphNodeId.startsWith('prop:')) {
			return `${JSON.stringify(prop.name)}: marklessSsrCallbackSymbol(marklessSsrProps, ${JSON.stringify([prop.graphNodeId.slice(5), ...prop.path])})`;
		}
		return [];
	});

	if (callbackEntries.length > 0) {
		props.push(
			`__marklessSsrCallbacks: marklessSsrCallbacks({ ${callbackEntries.join(', ')} })`,
		);
	}
	return props;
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

function hasChildrenProjection(node: AnyNode): boolean {
	if (
		getElementAttributes(node).some(
			(attribute) => getIdentifierName(attribute.name as AnyNode | undefined) === 'children',
		)
	)
		return true;
	return asNodes(node.children).some((child) => !isIgnorableTextNode(child));
}

function componentAttributePropSource(attribute: AnyNode, source: string): string[] {
	if (isSpreadAttribute(attribute)) {
		const argument = attribute.argument as AnyNode | undefined;
		return argument ? [`...(${expressionSource(argument, source)})`] : [];
	}
	const name = getIdentifierName(attribute.name as AnyNode | undefined);
	if (!name) return [];
	const propertyName = objectPropertyName(name);
	const value = attribute.value as AnyNode | undefined;
	const expression = unwrapExpressionContainer(value);
	if (!value) return [`${propertyName}: true`];
	if (expression) return [`${propertyName}: ${expressionSource(expression, source)}`];
	if (value.type === 'Literal') return [`${propertyName}: ${JSON.stringify(value.value)}`];
	return [];
}

export function collectSsrPropEvents(
	root: AnyNode,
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
	}> = collectCsrPropEvents(root, propNames, source).flatMap((event) => {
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
		const invokedProps = [...handlerSource.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)]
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

export function collectCsrPropEvents(
	root: AnyNode,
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

	const visit = (node: AnyNode, path: ReadonlyArray<number>): void => {
		if (
			node.type !== 'Element' &&
			node.type !== 'JSXElement' &&
			node.type !== 'Fragment' &&
			node.type !== 'JSXFragment'
		) {
			return;
		}

		const tagName = getElementTagName(node);
		if (tagName && isHostTagName(tagName)) {
			for (const attribute of getElementAttributes(node)) {
				const name = getIdentifierName(attribute.name as AnyNode | undefined);
				if (!name || !isEventAttribute(name)) continue;

				const expression = unwrapExpressionContainer(
					attribute.value as AnyNode | undefined,
				);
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
		for (const child of asNodes(node.children)) {
			if (isIgnorableTextNode(child)) continue;
			if (child.type === 'Element' || child.type === 'JSXElement') {
				visit(child, [...path, childDomIndex]);
			}
			childDomIndex++;
		}
	};

	visit(root, []);
	return events;
}
export { objectPropertyName } from './shared.ts';
