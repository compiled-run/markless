import type { ProtocolRowTemplateSlotValue, ProtocolViewPayload } from '@markless/serializer';
import type { JSXForExpression, JSXIfExpression, JSXSwitchExpression } from '@markless/yuku';
import type { Node, Program } from '@markless/yuku/yuku';
import { rootNamesIn } from '../../artifact-helpers/names.ts';
import { walkNode } from '../../ast/nodes.ts';
import {
	isStaticTextNode,
	literalContainerText,
	markupInterpolationExpression,
	staticTextValue,
	tsrxNode,
} from '../../ast/tsrx.ts';
import { expressionSource } from '../../ast/source.ts';
import type {
	CompilerDiagnostic,
	ModuleGraphInterfaceArtifact,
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
	rowFollowedProps,
	rowValueDecidedBy,
	staleChildrenBranch,
	staleChildrenValue,
	stepsAfterNestedRows,
	textRunIsPlaced,
	textRunOf,
	textRunValue,
} from '../row-mint.ts';
import { unplacedRowValue } from '../row-chunk-plan.ts';
import { repeatRowsUnplaceable } from '../render-data/row-position.ts';
import { rowRangeRefusal } from '../row-range.ts';
import { componentPropExpressionUnsupportedDiagnostic } from '../semantic-graph/diagnostics.ts';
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
	type KeyedRepeatRowMintRefusal,
	type KeyedRepeatRowValueUnpaintedCause,
} from './diagnostics.ts';
import { childRootBoundary, type ConstructReachInput } from '../construct-reach.ts';
import {
	repeatItemBinding,
	rowBoundNames,
	rowItemLabel,
	writtenCollection,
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
	readonly root: Program;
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
	walkNode(input.root, (node) => {
		if (node.type !== 'JSXForExpression') return;
		const repeat = pairedRepeat(node, input.semanticGraph, input.source, paired);
		if (!repeat) return;
		paired.add(repeat.id);
		const followed = input.records?.find((candidate) => candidate.id === repeat.id)?.rowTemplate?.propSlots;
		const unfollowed = rowFollowedProps(input.semanticGraph, repeat.id).filter(
			({ prop }) => prop.rowFollows!.readsState && !followed?.some((slot) => slot.source === prop.source),
		);
		const passed = unfollowed.length > 0 ? staleChildren(repeat, input) : null;
		if (passed)
			diagnostics.push(
				keyedRepeatRowValueUnpaintedDiagnostic({
					itemName: rowItemLabel(repeat),
					source: passed.source,
					...(passed.attributeName ? { attributeName: passed.attributeName } : {}),
					cause: { kind: 'children', componentName: passed.componentName },
					node,
					filename: input.filename,
				}),
			);
		else
			for (const { edge, prop } of unfollowed)
				diagnostics.push(
					componentPropExpressionUnsupportedDiagnostic({
						propName: prop.name,
						source: prop.sourceSpan ? input.source.slice(prop.sourceSpan.start, prop.sourceSpan.end) : prop.source,
						childComponentName: edge.childComponentName,
						node: prop.sourceSpan ?? node,
						filename: input.filename,
					}),
				);
		// A list nothing can change never builds or moves a row; one decided by props is checked against every caller.
		const shapeDecidedBy = rowsDecidedBy(repeat, input.semanticGraph);
		if (
			(repeat.collectionGraphNodeId ?? repeat.enclosingItemPath) &&
			!(shapeDecidedBy?.length === 0 && (repeat.enclosingRepeatId || rowsStandAsServed(repeat, input))) &&
			repeatRowsUnplaceable(input.semanticGraph.markup.chunks, repeat)
		)
			diagnostics.push({
				...keyedRepeatRowsUnplacedDiagnostic({
					itemName: rowItemLabel(repeat),
					node,
					filename: input.filename,
				}),
				...(repeat.enclosingRepeatId ? { severity: 'warning' as const } : {}),
			});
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
		const rowNodes = node.body.body;
		const emptyBranch = shapeDecidedBy?.length === 0 ? null : rowBranchWithEmptyArm(rowNodes);
		if (emptyBranch) {
			diagnostics.push({
				...keyedRepeatRowCanBeEmptyDiagnostic({
					itemName: rowItemLabel(repeat),
					collectionSource: writtenCollection(repeat),
					branchLabel: emptyBranch.type === 'JSXSwitchExpression' ? '@switch' : '@if',
					testSource: expressionSource(
						emptyBranch.type === 'JSXSwitchExpression'
							? emptyBranch.discriminant
							: emptyBranch.test,
						input.source,
					),
					node,
					filename: input.filename,
				}),
				...shapeChecked,
			});
			return;
		}
		const constantShape = shapeDecidedBy?.length === 0;
		const rangeRefusal =
			!repeat.rowRange || (constantShape && !nestedRowsHandleEvents(repeat, input.semanticGraph))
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
									collectionSource: writtenCollection(innerFor),
								},
							}
						: {}),
					node,
					filename: input.filename,
				}),
				...(constantShape ? {} : shapeChecked),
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
		if (record?.fixed && record.rowRange)
			for (const { decidedByProps, ...value } of constantListValues(
				repeat,
				input.semanticGraph,
				input.importedModuleInterfaces,
			))
				diagnostics.push({
					...keyedRepeatRowValueUnpaintedDiagnostic({
						itemName: rowItemLabel(repeat),
						...value,
						node,
						filename: input.filename,
					}),
					...(decidedByProps ? { decidedByProps: { ...decidedByProps, warns: true as const } } : {}),
				});
		if (record?.rowTemplate ?? record?.rowComponent ?? record?.fixed) {
			if (!record?.rowComponent?.rowChunkId) warnTextBesideNodes();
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

// Whether a list nested with another handles an event in its rows or theirs.
function nestedRowsHandleEvents(
	repeat: Repeat,
	graph: SemanticGraphArtifact,
	within = repeat.enclosingRepeatId !== undefined,
): boolean {
	const inner = graph.keyedRepeats.filter((each) => each.enclosingRepeatId === repeat.id);
	if (!within && inner.length === 0) return false;
	const chunk = graph.markup.chunks.find((each) => each.id === `repeat:${repeat.id}:row`);
	const hosts = new Set(chunk?.hosts.map((host) => host.hostNodeId));
	return (
		graph.events.some((event) => hosts.has(event.hostNodeId)) ||
		inner.some((each) => nestedRowsHandleEvents(each, graph, true))
	);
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

// Children the page cannot keep current hold back the whole row, so its props are not what to change.
function staleChildren(repeat: Repeat, input: Parameters<typeof collectKeyedRepeatRowMintDiagnostics>[0]) {
	const { chunks } = input.semanticGraph.markup;
	const chunk = chunks.find((candidate) => candidate.id === `repeat:${repeat.id}:row`);
	return (
		chunk &&
		staleChildrenValue(
			{
				chunks,
				componentEdges: input.semanticGraph.componentEdges,
				componentNames: input.semanticGraph.components.map(({ name }) => name),
				semanticGraph: input.semanticGraph,
				...(input.liveHostIds ? { liveHostIds: input.liveHostIds } : {}),
			},
			chunk,
			rowBoundNames(repeat),
		)
	);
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
			? { kind: 'served-only-list', listSource: writtenCollection(servedOnly[0]!) }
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
		if (slot.kind === 'attribute' && (slot.selectedOption || slot.optionValue)) continue;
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
	for (const name of rootNamesIn(testSource)) {
		if (rowNames.has(name)) continue;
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
function rowShapeBesidesOneElement(nodes: ReadonlyArray<Node>): string | null {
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

type RowBranch = JSXIfExpression | JSXSwitchExpression;
type TopLevelNode = 'text' | 'node' | RowBranch;

function nodesShape(top: ReadonlyArray<TopLevelNode>): string | null {
	if (top.length === 1) return top[0] === 'text' ? 'only text' : null;
	if (top.length < 2) return null;
	const texts = top.filter((kind) => kind === 'text').length;
	return texts > 0
		? `${top.length} nodes side by side, ${texts} of them text`
		: `${top.length} nodes side by side`;
}

function topLevelNodes(nodes: ReadonlyArray<Node>): TopLevelNode[] {
	const top: TopLevelNode[] = [];
	const visit = (node: Node): void => {
		if (node.type === 'ExpressionStatement') {
			if (node.expression.type.startsWith('JSX')) visit(node.expression);
			return;
		}
		if (node.type === 'JSXCodeBlock') {
			if (node.render) visit(node.render);
			return;
		}
		if (node.type === 'JSXFragment') {
			for (const child of node.children) visit(child);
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
			if (node.expression.type !== 'JSXEmptyExpression') top.push('text');
			return;
		}
		if (markupInterpolationExpression(node)) {
			top.push('text');
			return;
		}
		if (node.type === 'JSXIfExpression' || node.type === 'JSXSwitchExpression') top.push(node);
		else if (node.type.startsWith('JSX')) top.push('node');
	};
	for (const node of nodes) visit(node);
	return top;
}

// A row that is one @if with no @else, or one @switch with no default, renders no element when its test fails.
function rowBranchWithEmptyArm(nodes: ReadonlyArray<Node>): RowBranch | null {
	const top = topLevelNodes(nodes);
	const [only] = top;
	if (top.length !== 1 || !only || typeof only === 'string') return null;
	if (only.type === 'JSXSwitchExpression')
		return only.cases.some((switchCase) => !switchCase.test) ? null : only;
	let branch: Node = only;
	while (branch.type === 'JSXIfExpression') {
		if (!branch.alternate) return only;
		branch = branch.alternate;
	}
	return null;
}

function branchArmNodes(node: RowBranch): ReadonlyArray<ReadonlyArray<Node>> {
	if (node.type === 'JSXSwitchExpression')
		return node.cases.map((switchCase) => switchCase.consequent);
	return [node.consequent, node.alternate].flatMap((arm) => {
		if (!arm) return [];
		const armNode = tsrxNode(arm);
		if (armNode.type === 'JSXIfExpression') return branchArmNodes(armNode);
		return [armNode.type === 'BlockStatement' ? armNode.body : [armNode]];
	});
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
	node: JSXForExpression,
	semanticGraph: SemanticGraphArtifact,
	source: string,
	paired: ReadonlySet<string>,
): SemanticGraphArtifact['keyedRepeats'][number] | undefined {
	const itemName = repeatItemBinding(node)?.itemName ?? 'item';
	const collectionSource = expressionSource(node.right, source);
	const keySource = node.key ? expressionSource(node.key, source) : '';
	return semanticGraph.keyedRepeats.find(
		(candidate) =>
			!paired.has(candidate.id) &&
			candidate.itemName === itemName &&
			writtenCollection(candidate) === collectionSource &&
			candidate.keySource === keySource,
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
	const stale = staleChildrenBranch(
		{ ...input, semanticGraph: input.graph },
		chunk,
		[...input.rowNames],
	);
	if (stale) return { kind: 'children-branch', ...stale };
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
