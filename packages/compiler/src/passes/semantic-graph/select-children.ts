import type { Node } from '@markless/yuku/yuku';
import type {
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
} from '../../artifacts.ts';
import { forEachChildNode, getIdentifierName, propertyKey } from '../../ast/nodes.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import { PROJECTION_PROP_NAME } from '../public-render/shared-seed-pass.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { isProjectedChildren } from './attach-start.ts';
import { slotChunkIds } from './slot-chunks.ts';

type SelectGraph = Pick<SemanticGraphArtifact, 'markup' | 'componentEdges'>;

/** Which components put their `{children}` in a select with a value, themselves or through one they hand them to. */
export function selectChildrenFacts(
	{ markup: { chunks }, componentEdges }: SelectGraph,
	interfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
	statements: () => ReadonlyArray<Node>,
) {
	const inside = new Map<string, { readonly chunk: SemanticMarkupChunk; readonly slot: SemanticMarkupSlot }>(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) =>
				slotChunkIds(slot).map((id) => [id, { chunk, slot }] as const),
			),
		),
	);
	const edges = new Map(componentEdges.map((edge) => [edge.id, edge]));
	const filling = new Set<string>();
	const fills = (edge: SemanticComponentEdge | undefined): boolean =>
		!!edge &&
		(edge.importSource
			? importedEdgeComponent(edge, interfaces?.[edge.importSource])?.childrenInSelect === true
			: filling.has(edge.childComponentName));
	const handedOn = (chunkId: string): boolean => {
		const around = inside.get(chunkId);
		return (
			!!around &&
			((around.slot.kind === 'child-component' && fills(edges.get(around.slot.componentEdgeId))) ||
				handedOn(around.chunk.id))
		);
	};
	const armsAround = (chunkId: string): ReadonlyMap<SemanticMarkupSlot, string> => {
		const around = inside.get(chunkId);
		if (!around) return new Map();
		const arms = new Map(armsAround(around.chunk.id));
		return around.slot.kind === 'branch' ? arms.set(around.slot, chunkId) : arms;
	};
	// Children are drawn once, for one select, so two places may share them only where never both are on the page.
	const shownOnce = (places: ReadonlyArray<string>): boolean =>
		places.every((place, index) =>
			places.slice(index + 1).every((other) => {
				const others = armsAround(other);
				return [...armsAround(place)].some(([slot, arm]) => others.has(slot) && others.get(slot) !== arm);
			}),
		);
	const placed = chunks.flatMap(({ id, componentName, slots }) =>
		slots.flatMap((slot) => (slot.kind === 'text' && slot.raw ? [{ id, componentName, inSelect: !!slot.selectValue }] : [])),
	);
	const undecided = new Set(placed.map(({ componentName }) => componentName));
	for (let grew = true; grew; ) {
		grew = false;
		for (const name of undecided) {
			const places = placed.filter(({ componentName }) => componentName === name);
			if (!places.some(({ id, inSelect }) => inSelect || handedOn(id))) continue;
			undecided.delete(name);
			if (!shownOnce(places.map(({ id }) => id)) || readsChildrenElsewhere(name, statements())) continue;
			filling.add(name);
			grew = true;
		}
	}
	return {
		ofComponent: (name: string): boolean => filling.has(name),
		/** The markup with each component marked whose children are drawn where it places them. */
		placed: (): SemanticMarkupChunk[] =>
			chunks.map((chunk) =>
				chunk.slots.some((slot) => slot.kind === 'child-component' && slot.projectionChunkId && fills(edges.get(slot.componentEdgeId)))
					? {
							...chunk,
							slots: chunk.slots.map((slot) =>
								slot.kind === 'child-component' && slot.projectionChunkId && fills(edges.get(slot.componentEdgeId))
									? { ...slot, drawnInPlace: true as const }
									: slot,
							),
						}
					: chunk,
			),
	};
}

/** Whether the component reads its `children` as a value, which needs their markup before they are placed. */
function readsChildrenElsewhere(name: string, statements: ReadonlyArray<Node>): boolean {
	const component = statements.map(getComponentFunction).find((candidate) => candidate?.name === name)?.node;
	if (!component) return true;
	const [parameter] = component.params;
	if (
		parameter?.type === 'ObjectPattern' &&
		parameter.properties.some(
			(property) =>
				property.type === 'Property' &&
				propertyKey(property) === PROJECTION_PROP_NAME &&
				getIdentifierName(property.value) !== PROJECTION_PROP_NAME,
		)
	)
		return true;
	return !!component.body && readsChildren(component.body);
}

function readsChildren(node: Node): boolean {
	if (isProjectedChildren(node)) return true;
	const shown =
		node.type === 'JSXExpressionContainer' ? node.expression : node.type === 'JSXIfExpression' ? node.test : undefined;
	let reads =
		node.type === 'JSXElement' &&
		node.openingElement.attributes.some((attribute) =>
			attribute.type === 'JSXAttribute'
				? attribute.value?.type === 'JSXExpressionContainer' && readsChildren(attribute.value.expression)
				: readsChildren(attribute),
		);
	forEachChildNode(node, (child) => {
		reads ||= !(child === shown && isProjectedChildren(child)) && readsChildren(child);
	});
	return reads;
}
