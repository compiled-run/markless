import type { ProtocolRowTemplateSlotValue, ProtocolViewPayload } from '@markless/serializer';
import { asNodes, walkNode, type AnyNode } from '../../ast/nodes.ts';
import {
	isStaticTextNode,
	literalContainerText,
	markupInterpolationExpression,
	staticTextValue,
} from '../../ast/tsrx.ts';
import { expressionSource } from '../../ast/source.ts';
import type {
	CompilerDiagnostic,
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticMarkupArtifact,
	SemanticMarkupSlot,
} from '../../artifacts.ts';
import {
	constantInBrowser,
	expressionSlotValue,
	enclosingRowCollection,
	isLoweredStyleObject,
	mintableSlotValue,
	resolveRowComponentMint,
	rowBranchMints,
	rowValueDecidedBy,
	readsChangingItem,
	stepsAfterNestedRows,
	textRunIsPlaced,
	textRunOf,
	textRunValue,
} from '../row-mint.ts';
import { unplacedRowValue } from '../row-chunk-plan.ts';
import { repeatRowsUnplaceable } from '../render-data/row-position.ts';
import { rowRangeRefusal } from '../row-range.ts';
import { staticTemplateReadDiagnostic } from '../state-lowering.ts';
import {
	joinDeciders,
	propsDeciding,
	rowsDecidedBy,
} from '../../artifact-helpers/prop-deciders.ts';
import {
	keyedRepeatRowCanBeEmptyDiagnostic,
	keyedRepeatRowMintUnsupportedDiagnostic,
	keyedRepeatRowNotOneElementDiagnostic,
	keyedRepeatRowsUnplacedDiagnostic,
	keyedRepeatRowValueUnpaintedDiagnostic,
	rowBranchFlipUnsupportedDiagnostic,
	rowBranchRebuildsRowDiagnostic,
	type KeyedRepeatRowMintRefusal,
	type KeyedRepeatRowValueUnpaintedCause,
} from './diagnostics.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { componentsWithOwnState } from '../semantic-graph/idle-records.ts';
import { childRootBoundary, type ConstructReachInput } from '../construct-reach.ts';
import {
	repeatItemBinding,
	rowBoundNames,
	rowItemLabel,
} from '../semantic-graph/repeat-item-binding.ts';

/**
 * A keyed @for whose rows cannot be built in the browser says so.
 *
 * The payload ships one row of finished markup, or the identity of the
 * component a row roots, so an item appended after the page loads can still
 * become a row. A row shape that gets neither still renders and reorders what
 * the server sent, and silently drops every new item - the one outcome no
 * channel otherwise mentions.
 */
export function collectKeyedRepeatRowMintDiagnostics(input: {
	readonly root: AnyNode;
	readonly semanticGraph: SemanticGraphArtifact;
	readonly filename: string;
	readonly source: string;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly recordHostIds?: ReadonlySet<string>;
	readonly liveHostIds?: ReadonlySet<string>;
	readonly unregistrableHostIds?: ReadonlySet<string>;
	/** The records the page ships: what each list builds its rows from, if anything. */
	readonly records?: NonNullable<ProtocolViewPayload['keyedRepeats']>;
}): ReadonlyArray<CompilerDiagnostic> {
	if (input.semanticGraph.keyedRepeats.length === 0) return [];
	const componentNames = input.semanticGraph.components.map((component) => component.name);
	const paired = new Set<string>();
	const diagnostics: CompilerDiagnostic[] = [];
	const statefulComponents = componentsWithOwnState(input.semanticGraph, input.importedModuleInterfaces);
	const statefulEdge = (edge: SemanticComponentEdge) =>
		edge.importSource
			? importedEdgeComponent(edge, input.importedModuleInterfaces?.[edge.importSource])?.ownState === true
			: statefulComponents.has(edge.childComponentName);
	walkNode(input.root, (node) => {
		if (node.type !== 'JSXForExpression') return;
		const repeat = pairedRepeat(node, input.semanticGraph, input.source, paired);
		if (!repeat) return;
		paired.add(repeat.id);
		// A list nothing can change never builds or moves a row; one decided by props is checked against every caller.
		const shapeDecidedBy = rowsDecidedBy(repeat, input.semanticGraph);
		if (
			repeat.collectionGraphNodeId &&
			!repeat.enclosingRepeatId &&
			!(shapeDecidedBy?.length === 0 && rowsStandAsServed(repeat, input)) &&
			repeatRowsUnplaceable(input.semanticGraph.markup.chunks, repeat)
		)
			diagnostics.push(
				keyedRepeatRowsUnplacedDiagnostic({
					itemName: rowItemLabel(repeat),
					node,
					filename: input.filename,
				}),
			);
		const shapeChecked =
			shapeDecidedBy === null
				? {}
				: {
						severity: 'warning' as const,
						decidedByProps: {
							componentName: componentOf(input.semanticGraph, repeat.id),
							props: shapeDecidedBy,
						},
					};
		const rowNodes = asNodes((node.body as AnyNode | undefined)?.body);
		const emptyBranch = shapeDecidedBy?.length === 0 ? null : rowBranchWithEmptyArm(rowNodes);
		if (emptyBranch) {
			diagnostics.push({
				...keyedRepeatRowCanBeEmptyDiagnostic({
					itemName: rowItemLabel(repeat),
					collectionSource: repeat.collectionSource,
					branchLabel: emptyBranch.type === 'JSXSwitchExpression' ? '@switch' : '@if',
					testSource: expressionSource(
						(emptyBranch.type === 'JSXSwitchExpression'
							? emptyBranch.discriminant
							: emptyBranch.test) as AnyNode,
						input.source,
					),
					node,
					filename: input.filename,
				}),
				...shapeChecked,
			});
			return;
		}
		const rangeRefusal =
			shapeDecidedBy?.length === 0 || !repeat.rowRange
				? null
				: rowRangeRefusal(input.semanticGraph, repeat.id);
		if (rangeRefusal) {
			const rowShape = rowShapeBesidesOneElement(rowNodes);
			const innerFor = rowShape
				? undefined
				: input.semanticGraph.keyedRepeats.find(
						(candidate) => candidate.enclosingRepeatId === repeat.id,
					);
			diagnostics.push({
				...keyedRepeatRowNotOneElementDiagnostic({
					itemName: rowItemLabel(repeat),
					rowShape: rowShape ?? 'no single element at its top level',
					reason: rangeRefusal,
					...(innerFor
						? {
								innerFor: {
									itemName: innerFor.itemName,
									collectionSource: innerFor.collectionSource,
								},
							}
						: {}),
					node,
					filename: input.filename,
				}),
				...shapeChecked,
			});
			return;
		}
		const record = input.records?.find((candidate) => candidate.id === repeat.id);
		// A row drawn whole from its markup patches every page value in it, or it would not have been planned.
		const unpainted = record?.rowComponent?.rowChunkId ? [] : unpaintedRowValues(repeat, input.semanticGraph);
		for (const { decidedByProps, ...value } of unpainted)
			diagnostics.push({
				...keyedRepeatRowValueUnpaintedDiagnostic({
					itemName: rowItemLabel(repeat),
					...value,
					node,
					filename: input.filename,
				}),
				...(decidedByProps ? { decidedByProps } : {}),
			});
		const warnTextBesideNodes = () => {
			for (const { decidedByProps, ...value } of textBesideNodes(repeat, input.semanticGraph, input.importedModuleInterfaces))
				diagnostics.push({
					...keyedRepeatRowValueUnpaintedDiagnostic({
						itemName: rowItemLabel(repeat),
						...value,
						node,
						filename: input.filename,
					}),
					...(decidedByProps ? { decidedByProps: { ...decidedByProps, warns: true as const } } : {}),
				});
		};
		if (record?.rowTemplate ?? record?.rowComponent ?? record?.fixed) {
			if (!record?.rowComponent?.rowChunkId) warnTextBesideNodes();
			else if (shapeDecidedBy?.length !== 0)
				for (const { site, stateful } of rowRebuildingBranches(repeat, input.semanticGraph, statefulEdge))
					diagnostics.push({
						...rowBranchRebuildsRowDiagnostic({
							itemName: rowItemLabel(repeat),
							branchLabel: site.kind === 'switch' ? '@switch' : '@if',
							testSource: site.testSource,
							stateful,
							node,
							filename: input.filename,
						}),
						...(shapeChecked.decidedByProps
							? { decidedByProps: { ...shapeChecked.decidedByProps, warns: true as const } }
							: {}),
					});
			return;
		}
		const refusal = rowMintRefusal({
			chunks: input.semanticGraph.markup.chunks,
			componentEdges: input.semanticGraph.componentEdges,
			componentNames,
			branchSites: input.semanticGraph.branchSites,
			...(input.importedModuleInterfaces
				? { importedModuleInterfaces: input.importedModuleInterfaces }
				: {}),
			...(input.recordHostIds ? { recordHostIds: input.recordHostIds } : {}),
			...(input.liveHostIds ? { liveHostIds: input.liveHostIds } : {}),
			...(input.unregistrableHostIds
				? { unregistrableHostIds: input.unregistrableHostIds }
				: {}),
			repeatId: repeat.id,
			itemName: repeat.itemName,
			graph: input.semanticGraph,
			rowNames: new Set(rowBoundNames(repeat)),
		});
		if (!refusal) {
			warnTextBesideNodes();
			return;
		}
		const rowChunk = input.semanticGraph.markup.chunks.find(
			(chunk) => chunk.id === `repeat:${repeat.id}:row`,
		);
		// A row only refuses what it would have to build after load; a list nothing can change needs none of it.
		const deciding = rowsDecidedBy(repeat, input.semanticGraph);
		const decidedByProps =
			deciding && rowChunk?.componentName
				? { decidedByProps: { componentName: rowChunk.componentName, props: deciding } }
				: {};
		if (deciding?.length !== 0)
			diagnostics.push({
				...keyedRepeatRowMintUnsupportedDiagnostic({
					itemName: rowItemLabel(repeat),
					refusal,
					node,
					filename: input.filename,
				}),
				...decidedByProps,
			});
		const constant =
			deciding?.length === 0 && unpainted.length === 0
				? constantListValues(repeat, input.semanticGraph, input.importedModuleInterfaces)
				: [];
		for (const { decidedByProps, ...value } of constant)
			diagnostics.push({
				...keyedRepeatRowValueUnpaintedDiagnostic({
					itemName: rowItemLabel(repeat),
					...value,
					node,
					filename: input.filename,
				}),
				...(decidedByProps ? { decidedByProps: { ...decidedByProps, warns: true as const } } : {}),
			});
		for (const read of input.semanticGraph.templateReads) {
			if (read.keyedRepeatId !== repeat.id) continue;
			if ([...unpainted, ...constant].some((value) => value.source === read.source)) continue;
			const stale = staticTemplateReadDiagnostic(input.semanticGraph, read);
			if (stale) diagnostics.push(stale);
		}
		for (const slot of rowChunk?.slots ?? []) {
			if (slot.kind !== 'branch') continue;
			const site = input.semanticGraph.branchSites.find(
				(candidate) => candidate.id === slot.branchSiteId,
			);
			if (!site) continue;
			const flippedBy = joinDeciders(
				deciding,
				testDecidedBy(site.testSource, repeat, input.semanticGraph),
			);
			if (flippedBy?.length === 0) continue;
			diagnostics.push({
				...rowBranchFlipUnsupportedDiagnostic({
					itemName: rowItemLabel(repeat),
					branchLabel: site.kind === 'switch' ? '@switch' : '@if',
					testSource: site.testSource,
					refusal,
					node,
					filename: input.filename,
				}),
				...(flippedBy && rowChunk?.componentName
					? {
							decidedByProps: {
								componentName: rowChunk.componentName,
								props: flippedBy,
							},
						}
					: {}),
			});
		}
	});
	return diagnostics;
}

type Repeat = SemanticGraphArtifact['keyedRepeats'][number];

// The @ifs in a row's own markup that its item decides, each with a component beside it whose state building the row again loses.
function rowRebuildingBranches(
	repeat: Repeat,
	graph: SemanticGraphArtifact,
	statefulEdge: (edge: SemanticComponentEdge) => boolean,
): Array<{ readonly site: SemanticGraphArtifact['branchSites'][number]; readonly stateful: string }> {
	const chunkOf = (id: string) => graph.markup.chunks.find((candidate) => candidate.id === id);
	const statefulIn = (slots: ReadonlyArray<SemanticMarkupSlot>): string | undefined => {
		for (const slot of slots) {
			const edge =
				slot.kind === 'child-component'
					? graph.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId)
					: undefined;
			if (edge && statefulEdge(edge)) return edge.childComponentName;
			const inside =
				slot.kind === 'child-component'
					? [slot.projectionChunkId]
					: slot.kind === 'branch'
						? slot.armTemplateIds
						: slot.kind === 'repeat'
							? [slot.rowTemplateId]
							: [];
			for (const id of inside) {
				const found = statefulIn((id && chunkOf(id)?.slots) || []);
				if (found) return found;
			}
		}
		return undefined;
	};
	const within = (slots: ReadonlyArray<SemanticMarkupSlot>, around?: string): ReturnType<typeof rowRebuildingBranches> =>
		slots.flatMap((slot) => {
			if (slot.kind !== 'branch') return [];
			const stateful = around ?? statefulIn(slots.filter((other) => other !== slot));
			const site = graph.branchSites.find((candidate) => candidate.id === slot.branchSiteId);
			return [
				...(site && stateful && readsChangingItem(site.armIndexSource ?? site.testSource, repeat)
					? [{ site, stateful }]
					: []),
				...slot.armTemplateIds.flatMap((id) => within(chunkOf(id)?.slots ?? [], stateful)),
			];
		});
	return within(chunkOf(`repeat:${repeat.id}:row`)?.slots ?? []);
}

// Rows of a fixed list that the browser never has to find: nothing in them is wired, picked or kept current.
function rowsStandAsServed(
	repeat: Repeat,
	input: { readonly semanticGraph: SemanticGraphArtifact; readonly recordHostIds?: ReadonlySet<string> },
): boolean {
	const graph = input.semanticGraph;
	const chunk = graph.markup.chunks.find((candidate) => candidate.id === `repeat:${repeat.id}:row`);
	return (
		!!chunk?.componentName &&
		!chunk.hosts.some((host) => input.recordHostIds?.has(host.hostNodeId) ?? true) &&
		chunk.slots.every((slot) => slot.kind === 'text' || slot.kind === 'attribute' || slot.kind === 'child-component') &&
		livePageValues(chunk, graph, chunk.componentName, new Set(rowBoundNames(repeat))).length === 0
	);
}

type UnpaintedRowValue = {
	readonly source: string;
	readonly attributeName?: string;
	readonly cause: KeyedRepeatRowValueUnpaintedCause;
	readonly decidedByProps?: {
		readonly componentName: string;
		readonly props: ReadonlyArray<string>;
	};
};

// The page values a constant list's row shows itself, once the row has shipped nothing to patch them with.
function constantListValues(
	repeat: Repeat,
	graph: SemanticGraphArtifact,
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): UnpaintedRowValue[] {
	const chunk = graph.markup.chunks.find(
		(candidate) => candidate.id === `repeat:${repeat.id}:row`,
	);
	if (!chunk?.componentName) return [];
	const rowNames = new Set(rowBoundNames(repeat));
	const unplaced = unplacedRowValue(
		{
			chunks: graph.markup.chunks,
			semanticGraph: graph,
			componentEdges: graph.componentEdges,
			...(importedModuleInterfaces ? { importedModuleInterfaces } : {}),
			rowNames,
		},
		chunk.id,
	);
	return livePageValues(chunk, graph, chunk.componentName, rowNames).map((value) => ({
		...value,
		cause: { kind: 'constant-list' as const, unplaced },
	}));
}

// A row that wraps a component is patched one run of text at a time, so text that runs into other nodes keeps its old value.
function textBesideNodes(
	repeat: Repeat,
	graph: SemanticGraphArtifact,
	importedModuleInterfaces: ConstructReachInput['importedModuleInterfaces'],
): UnpaintedRowValue[] {
	const chunk = graph.markup.chunks.find(
		(candidate) => candidate.id === `repeat:${repeat.id}:row`,
	);
	if (!chunk?.componentName || !chunk.slots.some((slot) => slot.kind === 'child-component'))
		return [];
	const rowNames = new Set(rowBoundNames(repeat));
	const reach = {
		chunks: graph.markup.chunks,
		componentEdges: graph.componentEdges,
		importedModuleInterfaces,
	};
	return chunk.slots.flatMap((slot): UnpaintedRowValue[] => {
		if (slot.kind !== 'text') return [];
		const value =
			mintableSlotValue(slot) ??
			expressionSlotValue(slot, graph, chunk.componentName, rowNames);
		if (!value) return [];
		const run = textRunOf(graph, chunk, slot);
		if (
			run &&
			textRunIsPlaced(reach, run) &&
			(run.nodes === 1 || textRunValue(graph, chunk, repeat, run))
		)
			return [];
		const props = rowValueDecidedBy(graph, repeat, value);
		if (props?.length === 0) return [];
		return [
			{
				source: rowValueLabel(repeat, graph, value),
				cause: { kind: 'beside-nodes' },
				...(props ? { decidedByProps: { componentName: chunk.componentName, props } } : {}),
			},
		];
	});
}

function rowValueLabel(
	repeat: Repeat,
	graph: SemanticGraphArtifact,
	value: ProtocolRowTemplateSlotValue,
): string {
	if ('source' in value) return value.source;
	if ('itemPath' in value) return [rowItemLabel(repeat), ...value.itemPath].join('.');
	const binding = graph.graphBindings.find((candidate) => candidate.id === value.graphNodeId);
	return [binding?.name ?? value.graphNodeId, ...value.graphPath].join('.');
}

// Mirrors the protocol view's two row-template refusals that leave a page-state read with nothing to repaint it.
function unpaintedRowValues(repeat: Repeat, graph: SemanticGraphArtifact): UnpaintedRowValue[] {
	const chunk = graph.markup.chunks.find(
		(candidate) => candidate.id === `repeat:${repeat.id}:row`,
	);
	const component = chunk?.componentName;
	if (!chunk || !component) return [];
	const rowNames = new Set(rowBoundNames(repeat));
	const servedOnly = chunk.slots.flatMap((slot) => {
		if (slot.kind !== 'repeat') return [];
		const nested = graph.keyedRepeats.find((candidate) => candidate.id === slot.repeatId);
		return nested &&
			!nested.collectionGraphNodeId &&
			!nested.enclosingItemPath &&
			!enclosingRowCollection(graph, nested.id)
			? [nested]
			: [];
	});
	const servedOnlyRefused =
		servedOnly.length > 0 &&
		!!repeat.collectionGraphNodeId &&
		(!constantInBrowser(graph, component, repeat.collectionGraphNodeId) ||
			chunk.slots.some(
				(slot) =>
					slot.kind === 'branch' ||
					(slot.kind === 'text' && slot.residue.kind !== 'repeat-item'),
			));
	// One value no count reaches withholds the whole row's template.
	const betweenLists = chunk.slots.some(
		(slot) =>
			(slot.kind === 'text' || slot.kind === 'attribute') &&
			stepsAfterNestedRows(chunk, slot.coordinate.path, slot.kind === 'text') === null,
	);
	const cause: KeyedRepeatRowValueUnpaintedCause | null = betweenLists
		? { kind: 'between-lists' }
		: servedOnlyRefused
			? { kind: 'served-only-list', listSource: servedOnly[0]!.collectionSource }
			: null;
	return cause
		? livePageValues(chunk, graph, component, rowNames).map((value) => ({ ...value, cause }))
		: [];
}

function livePageValues(
	chunk: SemanticMarkupArtifact['chunks'][number],
	graph: SemanticGraphArtifact,
	component: string,
	rowNames: ReadonlySet<string>,
): Array<Omit<UnpaintedRowValue, 'cause'>> {
	const values = [];
	for (const slot of chunk.slots) {
		if (slot.kind !== 'text' && slot.kind !== 'attribute') continue;
		if (slot.kind === 'attribute' && slot.selectedOption) continue;
		const value =
			mintableSlotValue(slot) ?? expressionSlotValue(slot, graph, component, rowNames);
		if (!value || 'itemPath' in value) continue;
		const reads =
			'graphNodeId' in value
				? [{ graphNodeId: value.graphNodeId, path: value.graphPath }]
				: (value.reads ?? []);
		if (reads.every((read) => constantInBrowser(graph, component, read.graphNodeId))) continue;
		// A value read only off props is stale only if some caller passes one that changes; the build checks each.
		const deciding = reads.reduce<ReadonlyArray<string> | null>(
			(props, read) => joinDeciders(props, propsDeciding(read.graphNodeId, read.path, graph)),
			[],
		);
		if (deciding?.length === 0) continue;
		values.push({
			source:
				'source' in value
					? value.source
					: (graph.graphBindings.find((binding) => binding.id === value.graphNodeId)
							?.name ?? value.graphNodeId),
			...(slot.kind === 'attribute' ? { attributeName: slot.name } : {}),
			...(deciding ? { decidedByProps: { componentName: component, props: deciding } } : {}),
		});
	}
	return values;
}

// A row's @if test that reads only its row items, module values and props.
function testDecidedBy(
	testSource: string,
	repeat: Repeat,
	graph: SemanticGraphArtifact,
): ReadonlyArray<string> | null {
	const rowNames = new Set<string>();
	for (
		let at: Repeat | undefined = repeat;
		at;
		at = graph.keyedRepeats.find((candidate) => candidate.id === at!.enclosingRepeatId)
	) {
		for (const name of rowBoundNames(at)) rowNames.add(name);
	}
	const props = new Set<string>();
	for (const [, name] of testSource.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)/g)) {
		if (rowNames.has(name!)) continue;
		const prop = graph.componentPropBindings.find((candidate) => candidate.localName === name);
		if (prop?.propPath[0] !== undefined) {
			props.add(prop.propPath[0]);
			continue;
		}
		const binding = graph.graphBindings.find((candidate) => candidate.name === name);
		if (!binding) continue;
		const deciding = propsDeciding(binding.id, [], graph);
		if (!deciding) return null;
		for (const prop of deciding) props.add(prop);
	}
	return [...props];
}

// Mirrors how the markup collector counts a row's top-level nodes; null when the row is one element, or one @if or @switch whose every arm is.
function rowShapeBesidesOneElement(nodes: ReadonlyArray<AnyNode>): string | null {
	const top = topLevelNodes(nodes);
	if (top.length === 1) {
		const [only] = top;
		if (only === 'text') return 'only text';
		if (only === 'node' || !only) return null;
		const label = only.type === 'JSXSwitchExpression' ? '@switch' : '@if';
		for (const arm of branchArmNodes(only)) {
			const shape = nodesShape(topLevelNodes(arm));
			if (shape) return `one ${label} with an arm of ${shape}`;
		}
		return null;
	}
	return nodesShape(top);
}

function nodesShape(top: ReadonlyArray<'text' | 'node' | AnyNode>): string | null {
	if (top.length === 1) return top[0] === 'text' ? 'only text' : null;
	if (top.length < 2) return null;
	const texts = top.filter((kind) => kind === 'text').length;
	return texts > 0
		? `${top.length} nodes side by side, ${texts} of them text`
		: `${top.length} nodes side by side`;
}

function topLevelNodes(nodes: ReadonlyArray<AnyNode>): Array<'text' | 'node' | AnyNode> {
	const top: Array<'text' | 'node' | AnyNode> = [];
	const visit = (node: AnyNode | undefined): void => {
		if (!node) return;
		if (node.type === 'ExpressionStatement') {
			const expression = node.expression as AnyNode | undefined;
			if (expression?.type?.startsWith('JSX')) visit(expression);
			return;
		}
		if (node.type === 'JSXCodeBlock') return visit(node.render as AnyNode | undefined);
		if (node.type === 'Fragment' || node.type === 'JSXFragment') {
			for (const child of asNodes(node.children)) visit(child);
			return;
		}
		if (isStaticTextNode(node)) {
			if (staticTextValue(node)) top.push('text');
			return;
		}
		const literal = literalContainerText(node);
		if (literal !== null) {
			if (literal) top.push('text');
			return;
		}
		if (node.type === 'JSXExpressionContainer') {
			if ((node.expression as AnyNode | undefined)?.type !== 'JSXEmptyExpression')
				top.push('text');
			return;
		}
		if (markupInterpolationExpression(node)) {
			top.push('text');
			return;
		}
		if (node.type === 'JSXIfExpression' || node.type === 'JSXSwitchExpression') top.push(node);
		else if (node.type?.startsWith('JSX') || node.type === 'Element') top.push('node');
	};
	for (const node of nodes) visit(node);
	return top;
}

// A row that is one @if with no @else, or one @switch with no default, renders no element when its test fails.
function rowBranchWithEmptyArm(nodes: ReadonlyArray<AnyNode>): AnyNode | null {
	const top = topLevelNodes(nodes);
	const [only] = top;
	if (top.length !== 1 || !only || typeof only === 'string') return null;
	if (only.type === 'JSXSwitchExpression')
		return asNodes(only.cases).some((switchCase) => !switchCase.test) ? null : only;
	let branch: AnyNode | undefined = only;
	while (branch?.type === 'JSXIfExpression') {
		const alternate = branch.alternate as AnyNode | undefined;
		if (!alternate) return only;
		branch = alternate;
	}
	return null;
}

function branchArmNodes(node: AnyNode): AnyNode[][] {
	if (node.type === 'JSXIfExpression')
		return [node.consequent, node.alternate].flatMap((arm) => {
			const candidate = arm as AnyNode | undefined;
			if (!candidate) return [];
			if (candidate.type === 'JSXIfExpression') return branchArmNodes(candidate);
			return [candidate.type === 'BlockStatement' ? asNodes(candidate.body) : [candidate]];
		});
	return asNodes(node.cases).map((switchCase) => asNodes(switchCase.consequent));
}

function componentOf(graph: SemanticGraphArtifact, repeatId: string): string {
	return (
		graph.markup.chunks.find((chunk) => chunk.id === `repeat:${repeatId}:row`)?.componentName ??
		''
	);
}

// The same identity the markup collector paired chunks by, so the node this
// reports on is the node whose row chunk was measured.
function pairedRepeat(
	node: AnyNode,
	semanticGraph: SemanticGraphArtifact,
	source: string,
	paired: ReadonlySet<string>,
): SemanticGraphArtifact['keyedRepeats'][number] | undefined {
	const itemName = repeatItemBinding(node)?.itemName ?? 'item';
	const collection = node.right as AnyNode | undefined;
	const key = node.key as AnyNode | undefined;
	return semanticGraph.keyedRepeats.find(
		(candidate) =>
			!paired.has(candidate.id) &&
			candidate.itemName === itemName &&
			candidate.collectionSource ===
				(collection ? expressionSource(collection, source) : '') &&
			candidate.keySource === (key ? expressionSource(key, source) : ''),
	);
}

function rowMintRefusal(input: {
	readonly chunks: SemanticMarkupArtifact['chunks'];
	readonly componentEdges: SemanticGraphArtifact['componentEdges'];
	readonly componentNames: ReadonlyArray<string>;
	readonly branchSites: SemanticGraphArtifact['branchSites'];
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly recordHostIds?: ReadonlySet<string>;
	readonly liveHostIds?: ReadonlySet<string>;
	readonly unregistrableHostIds?: ReadonlySet<string>;
	readonly repeatId: string;
	readonly itemName: string;
	readonly graph: SemanticGraphArtifact;
	readonly rowNames: ReadonlySet<string>;
}): KeyedRepeatRowMintRefusal | null {
	const rowChunkId = `repeat:${input.repeatId}:row`;
	const chunk = input.chunks.find((candidate) => candidate.id === rowChunkId);
	if (!chunk) return null;
	const componentSlots = chunk.slots.filter((slot) => slot.kind === 'child-component');
	const componentSlot = componentSlots[0];
	if (componentSlots.length === 1 && componentSlot?.kind === 'child-component') {
		const mint = resolveRowComponentMint({
			...(input.recordHostIds ? { recordHostIds: input.recordHostIds } : {}),
			...(input.liveHostIds ? { liveHostIds: input.liveHostIds } : {}),
			semanticGraph: input.graph,
			chunks: input.chunks,
			componentEdges: input.componentEdges,
			componentNames: input.componentNames,
			...(input.importedModuleInterfaces
				? { importedModuleInterfaces: input.importedModuleInterfaces }
				: {}),
			rowChunkId,
			rowElementCount: chunk.hosts.length,
			itemName: input.itemName,
		});
		if (mint) return null;
		const edge = input.componentEdges.find(
			(candidate) => candidate.id === componentSlot.componentEdgeId,
		);
		const reachInput = {
			chunks: input.chunks,
			componentEdges: input.componentEdges,
			componentNames: input.componentNames,
			...(input.importedModuleInterfaces
				? { importedModuleInterfaces: input.importedModuleInterfaces }
				: {}),
		};
		if (
			chunk.hosts.length === 0 &&
			edge &&
			childRootBoundary(reachInput, edge, componentSlot.childTemplateId, new Set())
		)
			return { kind: 'component-root-boundary', componentName: componentSlot.childComponentName };
	}
	const composes = chunk.slots.some(
		(slot) =>
			slot.kind === 'child-component' ||
			(slot.kind === 'branch' &&
				slot.armTemplateIds.some((id) =>
					input.chunks
						.find((candidate) => candidate.id === id)
						?.slots.some((armSlot) => armSlot.kind === 'child-component'),
				)),
	);
	const unseen = componentSlots.find(
		(slot) =>
			slot.kind === 'child-component' && !componentSeen(input, slot.componentEdgeId),
	);
	if (unseen?.kind === 'child-component')
		return { kind: 'component', componentName: unseen.childComponentName };
	const unplaced =
		composes && unplacedRowValue({ ...input, semanticGraph: input.graph }, rowChunkId);
	if (unplaced) return { kind: 'unplaced-value', ...unplaced };
	if (composes && chunk.slots.some((slot) => slot.kind === 'repeat' && slot.emptyTemplateId))
		return { kind: 'nested-construct', label: 'a nested @for with an @empty block' };
	for (const slot of chunk.slots) {
		if (slot.kind === 'attribute' && slot.selectedOption) continue;
		if (slot.kind === 'text' || slot.kind === 'attribute') {
			if (stepsAfterNestedRows(chunk, slot.coordinate.path, slot.kind === 'text') === null)
				return { kind: 'between-lists' };
			// The mint fills a text or attribute slot from the item or from the page's
			// graph, so what is left is a value only the render can produce.
			if (mintableSlotValue(slot)) continue;
			if (isLoweredStyleObject(slot)) return { kind: 'style-object' };
			if (
				chunk.componentName &&
				expressionSlotValue(slot, input.graph, chunk.componentName, input.rowNames)
			)
				continue;
			return {
				kind: 'unfillable-read',
				read: unfillableReadLabel(slot),
				...(slot.kind === 'attribute' ? { attributeName: slot.name } : {}),
			};
		}
		if (slot.kind === 'repeat' && nestedRepeatMints(input, slot.repeatId)) continue;
		if (
			slot.kind === 'branch' &&
			!componentSlot &&
			chunk.componentName &&
			rowBranchMints(
				{ ...input, semanticGraph: input.graph },
				chunk.componentName,
				slot,
				input.rowNames,
				(repeatId) => nestedRepeatMints(input, repeatId),
			)
		)
			continue;
		if (slot.kind === 'child-component') continue;
		return { kind: 'nested-construct', label: nestedConstructLabel(slot, input.branchSites) };
	}
	return componentSlot?.kind === 'child-component'
		? { kind: 'component-content', componentName: componentSlot.childComponentName }
		: null;
}

// A child from another module is seen when the build compiled that module's interface.
function componentSeen(input: Parameters<typeof rowMintRefusal>[0], componentEdgeId: string): boolean {
	const edge = input.componentEdges.find((candidate) => candidate.id === componentEdgeId);
	if (!edge?.importSource) return true;
	return (
		input.importedModuleInterfaces?.[edge.importSource]?.render.components.some(
			(candidate) => candidate.componentName === edge.childComponentName,
		) ?? false
	);
}

// A nested @for builds its own rows inside a minted row when it could build them anywhere.
function nestedRepeatMints(input: Parameters<typeof rowMintRefusal>[0], repeatId: string): boolean {
	const nested = input.graph.keyedRepeats.find(
		(candidate) => candidate.id === repeatId && candidate.enclosingRepeatId === input.repeatId,
	);
	if (!nested) return false;
	if (
		!nested.collectionGraphNodeId &&
		!nested.enclosingItemPath &&
		!enclosingRowCollection(input.graph, repeatId)
	)
		return false;
	const chunk = input.chunks.find((candidate) => candidate.id === `repeat:${repeatId}:row`);
	if (!chunk || chunk.slots.some((slot) => slot.kind === 'child-component')) return false;
	return (
		rowMintRefusal({
			...input,
			repeatId,
			itemName: nested.itemName,
			rowNames: new Set(rowBoundNames(nested)),
		}) === null
	);
}

// The author's own words for the value the mint cannot carry, so the diagnostic
// names the read rather than its category.
function unfillableReadLabel(slot: SemanticMarkupSlot): string {
	const residue = slot.kind === 'text' || slot.kind === 'attribute' ? slot.residue : undefined;
	if (residue?.kind === 'authored-expression') return residue.source;
	if (residue?.kind === 'element-handle-id')
		return `the id of the ${handleName(residue.handleGraphNodeId)} element handle`;
	if (residue?.kind === 'element-handle-id-list')
		return `the ids of the ${residue.handleGraphNodeIds.map(handleName).join(' and ')} element handles`;
	return 'a value the browser has no record for';
}

function handleName(handleGraphNodeId: string): string {
	return handleGraphNodeId.split(/[:/]/).pop() ?? handleGraphNodeId;
}

function nestedConstructLabel(
	slot: SemanticMarkupSlot,
	branchSites: SemanticGraphArtifact['branchSites'],
): string {
	switch (slot.kind) {
		case 'branch': {
			const site = branchSites.find((candidate) => candidate.id === slot.branchSiteId);
			return site?.kind === 'switch' ? '@switch' : '@if';
		}
		case 'async':
			return '@try';
		case 'repeat':
			return 'a nested @for';
		case 'dynamic-host':
			return 'an element whose tag is chosen while rendering';
		default:
			return 'a spread of attributes';
	}
}
