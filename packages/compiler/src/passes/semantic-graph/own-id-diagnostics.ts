import type {
	ElementOwnId,
	SemanticGraphArtifact,
	SemanticGraphDiagnostic,
} from '../../artifacts.ts';
import {
	elementOwnIdChangesDiagnostic,
	elementOwnIdHiddenDiagnostic,
	elementOwnIdPerArmDiagnostic,
	elementOwnIdRedrawnDiagnostic,
} from './diagnostics.ts';
import type { OwnIdFacts } from './own-ids.ts';

type Graph = Pick<SemanticGraphArtifact, 'markup' | 'componentEdges' | 'elementHandleIdrefs'>;

/** The warnings about an id that what names the element cannot follow. */
export function ownIdDiagnostics(graph: Graph, ownIds: OwnIdFacts): SemanticGraphDiagnostic[] {
	return [
		...elementDiagnostics(graph),
		...graph.componentEdges.flatMap((edge) =>
			ownIds.hidesOwnId(edge)
				? [
						elementOwnIdHiddenDiagnostic({
							part: `<${edge.childComponentName}>`,
							componentName: edge.parentComponentName,
							...(edge.sourceSpan ? { span: edge.sourceSpan } : {}),
						}),
					]
				: [],
		),
		...graph.componentEdges.flatMap((edge) => {
			const source = ownIds.changingId(edge);
			return source === undefined || ownIds.hidesOwnId(edge)
				? []
				: [
						elementOwnIdRedrawnDiagnostic({
							part: `<${edge.childComponentName}>`,
							source,
							...(edge.sourceSpan ? { span: edge.sourceSpan } : {}),
						}),
					];
		}),
		...partDiagnostics(ownIds),
	];
}

function elementDiagnostics(graph: Graph): SemanticGraphDiagnostic[] {
	const found = new Map<string, { readonly componentName: string; readonly ids: ElementOwnId[] }>();
	for (const chunk of graph.markup.chunks)
		for (const slot of chunk.slots) {
			if (slot.kind !== 'attribute' || slot.residue.kind !== 'element-handle-id') continue;
			const { ownId, handleGraphNodeId } = slot.residue;
			if (!ownId) continue;
			const key = `${chunk.componentName}\0${handleGraphNodeId}`;
			const known = found.get(key) ?? { componentName: chunk.componentName, ids: [] };
			if (!known.ids.some((id) => idText(id) === idText(ownId))) known.ids.push(ownId);
			found.set(key, known);
		}
	return [...found].flatMap(([key, { componentName, ids }]) => {
		const handle = key.slice(key.indexOf('\0') + 1);
		const idref = graph.elementHandleIdrefs.find((candidate) => candidate.handleGraphNodeId === handle);
		const handleName = idref?.handleName ?? handle.slice(handle.lastIndexOf(':') + 1);
		const span = idref?.sourceSpan ? { span: idref.sourceSpan } : {};
		return ids.flatMap((id) => {
			const prop = 'value' in id ? undefined : propName(id);
			return prop ? [elementOwnIdChangesDiagnostic({ handleName, componentName, prop, ...span })] : [];
		});
	});
}

function partDiagnostics({ disagreements }: OwnIdFacts): SemanticGraphDiagnostic[] {
	const reported = new Set<string>();
	return disagreements.flatMap(({ edges: [one, other], handle, ids }) => {
		const branch = one.branchArms!.find((arm) => other.branchArms!.some((held) => held.branchSiteId === arm.branchSiteId));
		const key = `${branch!.branchSiteId}\0${handle}`;
		if (reported.has(key)) return [];
		reported.add(key);
		const giver = ids[0] === undefined ? other : one;
		return [
			elementOwnIdPerArmDiagnostic({
				part: `<${giver.childComponentName}>`,
				ids: ids[0] === undefined ? [ids[1]!] : ids[1] === undefined ? [ids[0]] : [ids[0], ids[1]],
				...(giver.sourceSpan ? { span: giver.sourceSpan } : {}),
			}),
		];
	});
}

function idText(id: ElementOwnId): string {
	return 'value' in id ? JSON.stringify(id.value) : (propName(id) ?? '');
}

function propName(id: Extract<ElementOwnId, { readonly path: unknown }>): string | undefined {
	return id.graphNodeId === 'prop:props' ? id.path[0] : id.graphNodeId.slice('prop:'.length);
}
