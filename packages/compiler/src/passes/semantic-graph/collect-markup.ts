import { isProjectedChildren } from './attach-start.ts';
import { PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE } from '@markless/serializer/protocol-global-events';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX, PROTOCOL_ROWS_START_COMMENT, protocolTextMark } from '@markless/serializer';
import {
	ENUMERATED_BOOLEAN_ATTRIBUTE,
	marklessAttributeValue as attributeText,
} from '@markless/web/dom-attribute';
import type {
	JSXCodeBlock,
	JSXIfExpression,
	JSXStyleElement,
	JSXSwitchExpression,
} from '@markless/yuku';
import type {
	JSXAttribute,
	JSXAttributeItem,
	JSXElement,
	JSXSpreadAttribute,
	Node,
	NodeType,
	Program,
} from '@markless/yuku/yuku';
import { is, isIdentifierName } from '@markless/yuku/yuku/utils';
import { mentionsName } from '../../artifact-helpers/names.ts';
import { rowsDecidedBy } from '../../artifact-helpers/prop-deciders.ts';
import { repeatRowsUnplaceable } from '../render-data/row-position.ts';
import { globalEventAttribute, isEventAttribute, normalizeEventName } from '../../ast/events.ts';
import { getIdentifierName, ownReturns, type FunctionNode } from '../../ast/nodes.ts';
import { componentExportNames } from '../../ast/component-exports.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { markAuthored, rememberAuthored } from '../../authored-positions.ts';
import {
	escapeAttribute,
	escapeHtml,
	getDynamicTagExpression,
	attributeName,
	getElementAttributes,
	limitsBeforeValue,
	getElementTagName,
	isHostTagName,
	isConstantTextNode,
	isIgnorableStaticTextNode,
	isSpreadAttribute,
	isStaticTextNode,
	literalContainerText,
	markupInterpolationExpression,
	moduleComponents,
	staticTextValue,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { rootRenderedByScript } from './script-rendered-root.ts';
import type {
	SemanticExpression,
	SemanticMarkupArtifact,
	SemanticMarkupChunk,
	ElementOwnId,
	SemanticMarkupResidue,
	SemanticMarkupSlot,
	SelectedOptionOperands,
	SemanticTextNeighbor,
	SemanticTextRun,
	SemanticTopLevelNode,
	SourceSpan,
} from '../../artifacts.ts';
import { resolveSharedInstanceGraphPath, sharedInstanceVisibleFrom } from './collect-shared.ts';
import {
	asyncArmOrderDiagnostic,
	asyncCatchWithoutTryDiagnostic,
	branchElseSpellingDiagnostic,
	htmlCommentShownDiagnostic,
	idrefElementHandleIdConflictDiagnostic,
} from './diagnostics.ts';
import { isCssAnchorAttribute, isIdrefAttribute } from './idref-attributes.ts';
import { armStatements, ifChainOf } from './if-chain.ts';
import { OVERLAY_DOM_ATTRIBUTE, overlayLiteralValue } from './overlay-attribute.ts';
import {
	createStyleConstResolver,
	lowerStyleObject,
	type StyleConstResolver,
	type StyleObjectLowering,
} from './style-object.ts';
import { componentMarkupRoot } from '../public-render/component-markup-root.ts';
import { fragmentChildren, hostChildren, isTextChild, isTextSeparator, textMark } from './collect-elements.ts';
import { collectStyleScopes, takesStyleScopeClass } from '../public-render/style-scopes.ts';
import { PROJECTION_PROP_NAME } from '../public-render/shared-seed-pass.ts';
import { propsRestSignature } from './spread-event-guard.ts';
import type { MutableSemanticGraphArtifact } from './types.ts';
import { rawElementText } from '../../ast/raw-text.ts';
import { detachedContentMode } from './detached-content.ts';
import {
	aliasedItemPath,
	repeatItemBinding,
	type RepeatItemAlias,
	writtenCollection,
} from './repeat-item-binding.ts';
import { memberReadPath } from './composite-reads.ts';
import { NATIVE_FACTS, nativeCollectors, type NativeFactsHandle } from './native-facts-flag.ts';

// HTML void elements: a closing tag for one is parsed as a second element (`</br>` is another `<br>`).
export const VOID_TAG_NAMES: ReadonlySet<string> = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'source',
	'track',
	'wbr',
]);

type RowNames = {
	readonly id: string;
	readonly itemName: string;
	readonly aliases: ReadonlyArray<RepeatItemAlias>;
};

type CollectionContext = {
	readonly source: string;
	readonly filename: string;
	readonly graph: MutableSemanticGraphArtifact;
	readonly hostIds: WeakMap<object, string>;
	readonly chunks: SemanticMarkupChunk[];
	readonly usedRepeatIds: Set<string>;
	readonly loneTextPaths: Record<string, ReadonlyArray<number>[]>;
	readonly rowTextRuns: Record<string, SemanticTextRun[]>;
	readonly topLevelNodes: Record<string, ReadonlyArray<SemanticTopLevelNode>>;
	readonly listsBesideNodes: string[];
	readonly focusableHosts: string[];
	branchIndex: number;
	boundaryIndex: number;
	styleScopeClass: string | null;
	// Inside a `<noscript>` or `<template>`, whose `<style>` is markup the page keeps as written.
	inDetachedContent: boolean;
	styleConstResolver: StyleConstResolver | null;
	// Names the component being emitted destructured out of its props, so a
	// spread of the rest binding can say what it can never carry.
	destructuredNames: ReadonlyArray<string>;
	// The rest binding those names were taken out of. Only a spread of THIS
	// identifier carries consumer props; any other object is the author's own.
	restName: string | null;
	// The value of the `<select>` being emitted, which its options are matched against.
	selectValue: MarkupValue | null;
	// Inside a `<select>` or a `<datalist>`, whose options are matched where they are written, or never.
	holdsOptions: boolean;
	readonly nestedLocalSource: ((expression: Node, inRow: boolean) => string | null) | null;
	readonly readsHidingName: ((expression: Node) => boolean) | null;
	readonly nativeFacts: NativeFactsHandle | null;
	/** `@if` chains the build's target constants decide: the kept arm is emitted in place, the others not at all. */
	readonly foldedIfs: ReadonlyMap<Node, number | null>;
	readonly foldedTexts: ReadonlyMap<Node, string>;
	readonly valueTextareas: ReadonlySet<Node>;
};

type ChunkBuilder = {
	readonly id: string;
	readonly kind: SemanticMarkupChunk['kind'];
	readonly componentName: string;
	readonly statics: string[];
	readonly hosts: SemanticMarkupChunk['hosts'][number][];
	readonly slots: SemanticMarkupSlot[];
	/** Static texts and attributes by position, kept for native builds only (null otherwise). */
	readonly texts?: NonNullable<SemanticMarkupChunk['texts']>[number][] | null;
	readonly attributes?: NonNullable<SemanticMarkupChunk['attributes']>[number][] | null;
	noscriptContents?: NonNullable<SemanticMarkupChunk['noscriptContents']>[number][];
	/** Inside a `<style>`, where a browser reads text as written: `&gt;` there is no `>`. */
	inStyle?: boolean;
	/** The children written so far in the element being emitted. */
	pieces: ChildPiece[];
};

type TextPiece = Pick<SemanticTextRun, 'source' | 'start' | 'end'> & {
	readonly index: number;
	readonly value: boolean;
	/** The text itself, when it is fixed. */
	readonly text?: string;
};
type ChildPiece = TextPiece | SemanticTextNeighbor;

type WithoutStaticIndex<Slot> = Slot extends unknown ? Omit<Slot, 'staticIndex'> : never;
type NewSlot = WithoutStaticIndex<SemanticMarkupSlot>;
type WithoutCoordinate<Slot> = Slot extends unknown ? Omit<Slot, 'coordinate'> : never;
type NewAnchorSlot = WithoutCoordinate<NewSlot>;

// Captures native markup while the semantic pass still owns the parsed TSUI
// tree. Consumers receive strings and direct coordinates, never a structure
// of element/tag/children records that could become a runtime walker.
/** Whether a chunk id names a `@for` row or its `@empty` arm, spelled below. */
export function isRepeatChunkId(chunkId: string): boolean {
	return chunkId.startsWith('repeat:');
}

export function collectSemanticMarkup(input: {
	readonly ast: Program;
	readonly source: string;
	readonly filename: string;
	readonly moduleId: string;
	readonly graph: MutableSemanticGraphArtifact;
	readonly hostIds: WeakMap<object, string>;
	readonly nestedLocalSource?: (expression: Node, inRow: boolean) => string | null;
	readonly readsHidingName?: (expression: Node) => boolean;
	readonly nativeFacts?: NativeFactsHandle | null;
	readonly foldedIfs?: ReadonlyMap<Node, number | null>;
	readonly foldedTexts?: ReadonlyMap<Node, string>;
	readonly valueTextareas?: ReadonlySet<Node>;
	/** Components the build's target never renders (named only by removed arms): not collected. */
	readonly absentComponents?: ReadonlySet<string>;
	readonly scriptRenderedExports?: readonly string[];
}): SemanticMarkupArtifact {
	const chunks: SemanticMarkupChunk[] = [];
	const context: CollectionContext = {
		source: input.source,
		filename: input.filename,
		graph: input.graph,
		hostIds: input.hostIds,
		chunks,
		usedRepeatIds: new Set(),
		loneTextPaths: {},
		rowTextRuns: {},
		topLevelNodes: {},
		listsBesideNodes: [],
		focusableHosts: [],
		branchIndex: 0,
		boundaryIndex: 0,
		styleScopeClass: null,
		inDetachedContent: false,
		styleConstResolver: null,
		destructuredNames: [],
		restName: null,
		selectValue: null,
		holdsOptions: false,
		nestedLocalSource: input.nestedLocalSource ?? null,
		readsHidingName: input.readsHidingName ?? null,
		nativeFacts: NATIVE_FACTS ? (input.nativeFacts ?? null) : null,
		foldedIfs: input.foldedIfs ?? new Map(),
		foldedTexts: input.foldedTexts ?? new Map(),
		valueTextareas: input.valueTextareas ?? new Set(),
	};
	const components: Array<{
		readonly name: string;
		readonly node: FunctionNode;
		readonly root: Node;
		readonly exportNames: ReadonlyArray<string>;
		readonly rootEligible: boolean;
	}> = [];

	const exportNames = componentExportNames(input.ast);
	for (const { name, node, block } of moduleComponents(input.ast)) {
		if (input.absentComponents?.has(name)) continue;
		const root = componentMarkupRoot(node);
		if (!root) continue;
		components.push({
			name,
			node,
			root,
			rootEligible: isPublicRoot(root) && isPublicComponentBody(block, root),
			exportNames: exportNames.get(name) ?? [],
		});
	}

	for (const component of components) {
		context.styleScopeClass =
			collectStyleScopes(component.root, input.filename, input.moduleId).styleScopes[0]
				?.scopeId ?? null;
		const restSignature = propsRestSignature(component.node);
		context.destructuredNames = [...(restSignature?.destructuredNames ?? [])];
		context.restName = restSignature?.restName ?? null;
		const builder = createChunk(
			`template:${component.name}`,
			'template',
			component.name,
			NATIVE_FACTS && context.nativeFacts !== null,
		);
		emitNode(component.root, [0], builder, context, null);
		chunks.push(finishChunk(builder));
	}

	markUncountableRows(chunks, input.graph);

	const rootCandidates = components.filter((component) => component.rootEligible);
	const selected = rootRenderedByScript(
		rootCandidates.find((component) => component.exportNames[0] === 'default') ??
			rootCandidates.find((component) => component.exportNames.length > 0) ??
			rootCandidates[0],
		rootCandidates,
		(component) => component.exportNames,
		input.scriptRenderedExports,
	);
	return {
		root: selected
			? { componentName: selected.name, templateId: `template:${selected.name}` }
			: null,
		chunks,
		...(Object.keys(context.loneTextPaths).length > 0
			? { loneTextPaths: context.loneTextPaths }
			: {}),
		...(Object.keys(context.rowTextRuns).length > 0
			? { rowTextRuns: context.rowTextRuns }
			: {}),
		...(Object.keys(context.topLevelNodes).length > 0
			? { topLevelNodes: context.topLevelNodes }
			: {}),
		...(context.listsBesideNodes.length > 0
			? { listsBesideNodes: context.listsBesideNodes }
			: {}),
		...(context.focusableHosts.length > 0 ? { focusableHosts: context.focusableHosts } : {}),
	};
}

function createChunk(
	id: string,
	kind: SemanticMarkupChunk['kind'],
	componentName: string,
	native: boolean,
): ChunkBuilder {
	return {
		id,
		kind,
		componentName,
		statics: [''],
		hosts: [],
		slots: [],
		pieces: [],
		...(NATIVE_FACTS ? { texts: native ? [] : null, attributes: native ? [] : null } : {}),
	};
}

function finishChunk(builder: ChunkBuilder): SemanticMarkupChunk {
	const { texts, attributes, pieces: _pieces, inStyle: _inStyle, ...chunk } = builder;
	if (!NATIVE_FACTS) return chunk as SemanticMarkupChunk;
	return {
		...chunk,
		...(texts?.length ? { texts } : {}),
		...(attributes?.length ? { attributes } : {}),
	};
}

function appendStaticAttribute(
	builder: ChunkBuilder,
	path: ReadonlyArray<number>,
	name: string,
	value: string,
): void {
	append(builder, ` ${name}="${escapeAttribute(value)}"`);
	if (NATIVE_FACTS) builder.attributes?.push({ coordinate: { kind: 'child-index', path }, name, value });
}

function append(builder: ChunkBuilder, value: string): void {
	builder.statics[builder.statics.length - 1] += value;
}

// `overlay={false}` is the absent case and lowers to nothing; a non-literal never
// reaches markup collection because the semantic pass refuses it first.
const isElevated = ({ value }: JSXAttribute): boolean =>
	overlayLiteralValue(unwrapExpressionContainer(value)) === true;

function writtenTo(builder: ChunkBuilder): SemanticTextRun['end'] {
	return { staticIndex: builder.statics.length - 1, offset: builder.statics.at(-1)!.length };
}

// CSS as written, but for a `<` that could begin or end an element (in an <svg> a <style> is markup too): only a string
// or a comment has one, and `\3c ` is that character there.
function escapeStyleText(text: string): string {
	return text.replace(/<(?=[a-z/!?])/gi, '\\3c ');
}

/** Writes fixed text and answers how many child nodes it adds: right after other fixed text the parser reads both as one. */
function appendText(builder: ChunkBuilder, path: ReadonlyArray<number>, text: string): 0 | 1 {
	const start = writtenTo(builder);
	append(builder, builder.inStyle ? escapeStyleText(text) : escapeHtml(text));
	const before = builder.pieces.at(-1);
	if (
		typeof before === 'object' &&
		'value' in before &&
		!before.value &&
		before.end.staticIndex === start.staticIndex &&
		before.end.offset === start.offset
	) {
		builder.pieces[builder.pieces.length - 1] = {
			...before,
			source: `${before.source}+${JSON.stringify(text)}`,
			text: before.text + text,
			end: writtenTo(builder),
		};
		const own = NATIVE_FACTS ? builder.texts?.pop() : undefined;
		if (own) builder.texts!.push({ ...own, text: own.text + text });
		return 0;
	}
	if (NATIVE_FACTS) builder.texts?.push({ coordinate: { kind: 'child-index', path }, text });
	builder.pieces.push({
		index: path.at(-1)!,
		value: false,
		text,
		source: JSON.stringify(text),
		start,
		end: writtenTo(builder),
	});
	return 1;
}

// Each child is one piece, unless something wrote a number of nodes this pass does not know.
function recordTopLevel(nodes: number, builder: ChunkBuilder, context: CollectionContext): void {
	if (nodes < 2 || builder.pieces.length !== nodes) return;
	context.topLevelNodes[builder.id] = builder.pieces.map((piece) =>
		piece === 'element'
			? piece
			: typeof piece === 'string' || !('source' in piece)
				? 'other'
				: piece.value
					? 'value'
					: { text: piece.text! },
	);
}

// The runs of text in an element whose children are all written.
function textRunsOf(
	pieces: ReadonlyArray<ChildPiece>,
	path: ReadonlyArray<number>,
): SemanticTextRun[] {
	const isText = (piece: ChildPiece | undefined): piece is TextPiece =>
		typeof piece === 'object' && 'source' in piece;
	const neighbors = (side: ReadonlyArray<ChildPiece>) =>
		side.filter((piece): piece is SemanticTextNeighbor => !isText(piece));
	const runs: SemanticTextRun[] = [];
	for (let at = 0; at < pieces.length; at++) {
		const first = pieces[at];
		if (!isText(first)) continue;
		const from = at;
		while (isText(pieces[at + 1])) at++;
		const texts = pieces.slice(from, at + 1).filter(isText);
		if (!texts.some((text) => text.value)) continue;
		runs.push({
			path,
			nodes: texts.length,
			source: texts.map((text) => text.source).join('+'),
			...(texts.length < pieces.length
				? {
						beside: {
							index: first.index,
							before: neighbors(pieces.slice(0, from)),
							after: neighbors(pieces.slice(at + 1)),
						},
					}
				: {}),
			start: first.start,
			end: texts.at(-1)!.end,
		});
	}
	return runs;
}

function addSlot(builder: ChunkBuilder, slot: NewSlot): void {
	builder.slots.push({ ...slot, staticIndex: builder.statics.length - 1 } as SemanticMarkupSlot);
	builder.statics.push('');
}

function addAnchorSlot(
	builder: ChunkBuilder,
	slot: NewAnchorSlot,
	path: ReadonlyArray<number>,
): void {
	append(builder, `<!--markless-slot:${builder.slots.length}-->`);
	addSlot(builder, {
		...slot,
		coordinate: { kind: 'comment-anchor', path },
	} as NewSlot);
}

function emitTextSlot(
	expression: Node,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): number {
	const direct = expressionResidue(expression, context, repeat, builder.componentName);
	const raw =
		getIdentifierName(expression) === PROJECTION_PROP_NAME ||
		readsOwnChildrenProp(direct, context, builder.componentName);
	// Text a row hands a component has no element of its own to update, so its row is drawn again by what this source reads.
	const residue: SemanticMarkupResidue =
		repeat &&
		!raw &&
		direct.kind === 'graph-read' &&
		builder.kind === 'component-projection' &&
		path.length === 1 &&
		!(NATIVE_FACTS && context.nativeFacts)
			? { kind: 'authored-expression', source: expressionSource(expression, context.source) }
			: direct;
	const source =
		residue.kind === 'authored-expression'
			? residue.source
			: expressionSource(expression, context.source);
	const start = writtenTo(builder);
	addAnchorSlot(
		builder,
		{
			kind: 'text',
			residue:
				raw && context.inDetachedContent && residue.kind === 'graph-read'
					? { ...residue, textOnly: true as const }
					: residue,
			...(raw ? { raw: true, ...selectValueAt(context, repeat) } : builder.inStyle ? { inStyle: true } : {}),
			...(NATIVE_FACTS && context.nativeFacts
				? {
						nativeExpression: nativeCollectors(context.nativeFacts).expression(expression),
						nativeSpan: sourceSpan(expression, context.filename),
					}
				: {}),
		},
		path,
	);
	builder.pieces.push(
		raw
			? 'other'
			: {
					index: path.at(-1)!,
					value: true,
					source: '`${(' + source + ")??''}`",
					start,
					end: writtenTo(builder),
				},
	);
	return 1;
}

// The component's own children prop, however the author bound it: `{ children: body }` or `props.children`.
function readsOwnChildrenProp(
	residue: SemanticMarkupResidue,
	context: CollectionContext,
	componentName: string,
): boolean {
	if (residue.kind !== 'graph-read') return false;
	if (residue.path.length !== 1 || residue.path[0] !== PROJECTION_PROP_NAME) return false;
	return context.graph.graphBindings.some(
		(binding) =>
			binding.id === residue.graphNodeId &&
			binding.kind === 'prop' &&
			binding.componentName === componentName,
	);
}

function emitNode(
	node: Node,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): number {
	if (isTextSeparator(node)) {
		append(builder, protocolTextMark(textMark(node)));
		builder.pieces.push('other');
		return 1;
	}

	// The parser wraps the first of several sibling elements in a block as a statement.
	if (node.type === 'ExpressionStatement') {
		return node.expression.type.startsWith('JSX')
			? emitNode(node.expression, path, builder, context, repeat)
			: 0;
	}

	// A nested `@{ ... }` renders its one node in place; its statements only declare what that node reads.
	if (node.type === 'JSXCodeBlock')
		return node.render ? emitNode(node.render, path, builder, context, repeat) : 0;

	if (isStaticTextNode(node)) {
		const text = staticTextValue(node);
		if (!text) return 0;
		if (node.type === 'JSXText') warnOfHtmlComments(node, context);
		return appendText(builder, path, text);
	}

	const literal = context.foldedTexts.get(node) ?? literalContainerText(node);
	if (literal !== null) {
		if (!literal) return 0;
		return appendText(builder, path, literal);
	}

	if (node.type === 'JSXExpressionContainer')
		return emitTextSlot(node.expression, path, builder, context, repeat);

	const interpolated = markupInterpolationExpression(node);
	if (interpolated) return emitTextSlot(interpolated, path, builder, context, repeat);

	if (node.type === 'JSXFragment')
		return emitNodes(fragmentChildren(node), path, builder, context, repeat);

	if (node.type === 'JSXIfExpression') {
		const folded = context.foldedIfs.get(node);
		if (folded === null) return 0;
		if (folded !== undefined) {
			const kept = armStatements(ifChainOf(node).arms[folded]);
			return emitNodes(kept, path, builder, context, repeat);
		}
	}
	if (node.type === 'JSXIfExpression' || node.type === 'JSXSwitchExpression') {
		const branchSiteId = `branch-site:${context.branchIndex++}`;
		const armTemplateIds = branchArms(node).map((arm, armIndex) => {
			const id = `branch:${branchSiteId}:arm:${armIndex}`;
			const armBuilder = createChunk(id, 'branch-arm', builder.componentName, NATIVE_FACTS && builder.texts != null);
			recordTopLevel(emitNodes(arm, [0], armBuilder, context, repeat), armBuilder, context);
			context.chunks.push(finishChunk(armBuilder));
			return id;
		});
		addAnchorSlot(builder, { kind: 'branch', branchSiteId, armTemplateIds }, path);
		builder.pieces.push('branch');
		return 1;
	}

	if (node.type === 'JSXForExpression') {
		const binding = repeatItemBinding(node);
		const itemName = binding?.itemName ?? 'item';
		const collectionSource = expressionSource(node.right, context.source);
		const keySource = node.key ? expressionSource(node.key, context.source) : '';
		const semanticRepeat = context.graph.keyedRepeats.find(
			(candidate) =>
				!context.usedRepeatIds.has(candidate.id) &&
				candidate.itemName === itemName &&
				writtenCollection(candidate) === collectionSource &&
				candidate.keySource === keySource,
		);
		if (semanticRepeat) context.usedRepeatIds.add(semanticRepeat.id);
		const repeatId = semanticRepeat?.id ?? `markup-repeat:${node.start}`;
		const rowTemplateId = `repeat:${repeatId}:row`;
		const rowBuilder = createChunk(rowTemplateId, 'repeat-row', builder.componentName, NATIVE_FACTS && builder.texts != null);
		const row: RowNames = { id: repeatId, itemName, aliases: binding?.aliases ?? [] };
		recordTopLevel(emitNodes(node.body.body, [0], rowBuilder, context, row), rowBuilder, context);
		context.chunks.push(finishChunk(rowBuilder));

		const emptyNodes = node.empty?.body ?? [];
		const emptyTemplateId = emptyNodes.length > 0 ? `repeat:${repeatId}:empty` : undefined;
		if (emptyTemplateId) {
			const emptyBuilder = createChunk(
				emptyTemplateId,
				'repeat-empty',
				builder.componentName,
				NATIVE_FACTS && builder.texts != null,
			);
			emitNodes(emptyNodes, [0], emptyBuilder, context, repeat);
			context.chunks.push(finishChunk(emptyBuilder));
		}
		addAnchorSlot(
			builder,
			{
				kind: 'repeat',
				repeatId,
				rowTemplateId,
				...(emptyTemplateId ? { emptyTemplateId } : {}),
			},
			path,
		);
		builder.pieces.push('other');
		return 1;
	}

	if (node.type === 'JSXTryExpression') {
		const boundaryId = `boundary:${context.boundaryIndex++}`;
		const pendingNodes = node.pending?.body ?? [];
		const catchNodes = node.handler?.body.body ?? [];
		const armTemplateIds: { try: string; pending?: string; catch?: string } = {
			try: emitAsyncArm(
				'try',
				node.block.body,
				boundaryId,
				builder.componentName,
				context,
				repeat,
			),
		};
		if (pendingNodes.length > 0) {
			armTemplateIds.pending = emitAsyncArm(
				'pending',
				pendingNodes,
				boundaryId,
				builder.componentName,
				context,
				repeat,
			);
		}
		if (catchNodes.length > 0) {
			armTemplateIds.catch = emitAsyncArm(
				'catch',
				catchNodes,
				boundaryId,
				builder.componentName,
				context,
				repeat,
			);
		}
		addAnchorSlot(builder, { kind: 'async', boundaryId, armTemplateIds }, path);
		builder.pieces.push('other');
		return 1;
	}

	if (node.type === 'JSXStyleElement') {
		if (!context.inDetachedContent) return 0;
		emitDetachedStyle(node, builder);
		builder.pieces.push('element');
		return 1;
	}

	if (node.type !== 'JSXElement') return 0;
	const dynamicTag = getDynamicTagExpression(node);
	if (dynamicTag) {
		const siblings = builder.pieces;
		builder.pieces = [];
		emitDynamicHost(node, dynamicTag, path, builder, context, repeat);
		builder.pieces = [...siblings, 'element'];
		return 1;
	}
	const tagName = getElementTagName(node);
	if (!tagName) return 0;
	if (!isHostTagName(tagName)) {
		const span = sourceSpan(node, context.filename);
		const edge = context.graph.componentEdges.find(
			(candidate) => candidate.sourceSpan?.start === span?.start,
		);
		const projected = hostChildren(node).filter((child) => !isIgnorableStaticTextNode(child));
		const projectionChunkId =
			projected.length > 0
				? `projection:${edge?.id ?? `${tagName}:${span?.start ?? 0}`}`
				: undefined;
		if (projectionChunkId) {
			const projection = createChunk(
				projectionChunkId,
				'component-projection',
				builder.componentName,
				NATIVE_FACTS && builder.texts != null,
			);
			emitNodes(projected, [0], projection, context, repeat);
			context.chunks.push(finishChunk(projection));
		}
		// The edge already resolved a member tag to the component it names.
		const childComponentName = edge?.childComponentName ?? tagName;
		const placed = {
			componentEdgeId: edge?.id ?? `component-edge:${tagName}:${span?.start ?? 0}`,
			childTemplateId: `template:${childComponentName}`,
		};
		builder.pieces.push(placed);
		addAnchorSlot(
			builder,
			{
				kind: 'child-component',
				componentEdgeId: placed.componentEdgeId,
				childComponentName,
				childTemplateId: placed.childTemplateId,
				...(projectionChunkId ? { projectionChunkId } : {}),
				...selectValueAt(context, repeat),
			},
			path,
		);
		return 1;
	}
	const hostNodeId = context.hostIds.get(node);
	if (hostNodeId) {
		const hostSpan = NATIVE_FACTS && context.nativeFacts ? sourceSpan(node, context.filename) : undefined;
		const names = attributeNames(getElementAttributes(node)).map((name) => name.toLowerCase());
		if (names.includes('tabindex')) context.focusableHosts.push(hostNodeId);
		builder.hosts.push({
			hostNodeId,
			tagName,
			coordinate: { kind: 'child-index', path },
			...(names.includes('contenteditable') ? { editable: true as const } : {}),
			...(hostSpan ? { sourceSpan: hostSpan } : {}),
		});
	}

	const componentScopeClass = context.styleScopeClass;
	if (!takesStyleScopeClass(tagName)) context.styleScopeClass = null;
	append(builder, `<${tagName}`);
	let classSeen = false;
	const elementAttributes = limitsBeforeValue(getElementAttributes(node), attributeName);
	// The element an IDREF names carries the minted id. It is written before the
	// authored attributes so the pair is emitted from one record, never from an
	// author-visible string.
	const mintedId = mintedElementId(context, node, elementAttributes, repeat, builder.componentName);
	if (mintedId) {
		append(builder, ' id="');
		addSlot(builder, {
			kind: 'attribute',
			name: 'id',
			coordinate: { kind: 'child-index', path },
			residue: mintedId,
			alwaysPresent: true,
		});
		append(builder, '"');
	}
	const declaredAttributeNames = attributeNames(elementAttributes);
	// In a scoped module a spread may carry a caller's class. HTML keeps only the
	// first of two class attributes, so the spread leaves `class` to one slot that
	// writes the scope class beside whatever the caller passed.
	const spreadCount = elementAttributes.filter(isSpreadAttribute).length;
	let spreadClassResidue: SemanticMarkupResidue | null = null;
	// A textarea ignores a value attribute: its text content is the value it shows.
	let textareaValue: Node | null | undefined = context.valueTextareas.has(node) ? textareaHole(node) : null;
	// Nor does a select's name its option: a spread leaves the value of either to its content.
	const tag = tagName.toLowerCase();
	const showsOnlyOption =
		tag === 'select' &&
		!(NATIVE_FACTS && context.nativeFacts) &&
		!declaredAttributeNames.includes('multiple') &&
		holdsOnePlainOption(node);
	const showsSpreadValue =
		!(NATIVE_FACTS && context.nativeFacts) &&
		spreadCount === 1 &&
		!declaredAttributeNames.includes('value') &&
		((tag === 'select' && !showsOnlyOption) ||
			(tag === 'textarea' && node.children.every((child) => isIgnorableStaticTextNode(child))));
	let spreadValue: Extract<MarkupValue, { readonly source: string }> | null = null;
	const ownedGlobalEvents = globalEventOwnerValue(elementAttributes);
	if (ownedGlobalEvents)
		append(builder, ` ${PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE}="${ownedGlobalEvents}"`);
	for (const attribute of elementAttributes) {
		if (isSpreadAttribute(attribute)) {
			const { spreadsRestBinding, excludeNames } = spreadExclusions(
				attribute,
				declaredAttributeNames,
				context,
			);
			const residue = expressionResidue(
				attribute.argument,
				context,
				repeat,
				builder.componentName,
			);
			if (
				context.styleScopeClass &&
				spreadCount === 1 &&
				!declaredAttributeNames.includes('class')
			) {
				spreadClassResidue = memberResidue(residue, 'class');
				if (spreadClassResidue && !excludeNames.includes('class')) excludeNames.push('class');
			}
			if (mintedId?.ownId && !excludeNames.includes('id')) excludeNames.push('id');
			if (showsOnlyOption && !excludeNames.includes('value')) excludeNames.push('value');
			else if (showsSpreadValue && !excludeNames.includes('value')) {
				const value = memberResidue(residue, 'value');
				if (value) {
					excludeNames.push('value');
					spreadValue = {
						source: `(${expressionSource(attribute.argument, context.source)})?.value`,
						...residueValue(value, repeat),
					};
				}
			}
			addSlot(builder, {
				kind: 'spread-attributes',
				coordinate: { kind: 'child-index', path },
				residue,
				excludeNames,
				...(spreadsRestBinding ? { carriesProps: true as const } : {}),
				...(context.destructuredNames.length > 0
					? { destructuredNames: context.destructuredNames }
					: {}),
				...(spreadClassResidue && context.styleScopeClass
					? { leadingClass: context.styleScopeClass }
					: {}),
				...(spreadValue ? { showsValue: true as const } : {}),
			});
			continue;
		}
		const name = getIdentifierName(attribute.name);
		// overlay lowers to one normalized valueless attribute, never to whatever
		// staticAttributeValue would have made of the authored spelling: bare and
		// `={true}` both write ` overlay=""`, `={false}` writes nothing, and a
		// non-literal never reaches here because the semantic pass refuses it.
		if (name === OVERLAY_DOM_ATTRIBUTE) {
			if (isElevated(attribute)) append(builder, ` ${OVERLAY_DOM_ATTRIBUTE}=""`);
			continue;
		}
		// A CSS anchor spelled as an attribute is refused by the semantic pass; it
		// is dropped here so a refused module never leaks `anchorname="..."`.
		if (
			!name ||
			isEventAttribute(name) ||
			name === 'attach' ||
			name === 'el' ||
			isCssAnchorAttribute(name)
		)
			continue;
		if (name === 'id' && mintedId) continue;
		const idrefHandles = elementHandleIdrefTarget(context, node, name);
		if (idrefHandles) {
			// An omittable reference writes the whole attribute or nothing, rather
			// than baking the name into the statics around ids that may name nothing.
			// Component-local handles are bound in this same markup, so they keep the
			// statics they always had.
			const omittable = idrefOmittable(idrefHandles);
			if (!omittable) append(builder, ` ${name}="`);
			addSlot(builder, {
				kind: 'attribute',
				name,
				coordinate: { kind: 'child-index', path },
				residue: elementHandleIdrefResidue(idrefHandles),
				...(omittable ? {} : { alwaysPresent: true as const }),
			});
			if (!omittable) append(builder, '"');
			continue;
		}
		if (name === 'value' && tagName.toLowerCase() === 'textarea') {
			textareaValue = unwrapExpressionContainer(attribute.value);
			continue;
		}
		if (name === 'class') classSeen = true;
		const expression = unwrapExpressionContainer(attribute.value);
		const styleCss = staticStyleObjectCss(name, expression, context);
		if (styleCss !== null) {
			if (styleCss !== '') append(builder, ` style="${escapeAttribute(styleCss)}"`);
			continue;
		}
		const literal = staticAttributeValue(name, expression);
		if (literal) {
			const text = attributeText(name, literal.value);
			if (text !== null)
				appendStaticAttribute(
					builder,
					path,
					name,
					name === 'class' && context.styleScopeClass ? `${text} ${context.styleScopeClass}` : text,
				);
			continue;
		}
		if (!expression) continue;
		// In a scoped module every element carries the scope class, so a dynamic
		// class is always present and the constant rides the statics after the slot.
		const scopeSuffix = name === 'class' ? context.styleScopeClass : null;
		// A value that cannot be absent keeps its name in the statics; otherwise
		// the slot emits the whole attribute so the runtime decides presence.
		const alwaysPresent = isAlwaysPresentValue(expression) || scopeSuffix !== null;
		if (alwaysPresent) append(builder, ` ${name}="`);
		addSlot(builder, {
			kind: 'attribute',
			name,
			coordinate: { kind: 'child-index', path },
			residue: expressionResidue(expression, context, repeat, builder.componentName, name),
			...(alwaysPresent ? { alwaysPresent: true } : {}),
			...(name === 'class' && repeat
				? {
						directClassMatch: directClassMatch(
							expression,
							context,
							repeat,
							builder.componentName,
							context.styleScopeClass,
						),
					}
				: {}),
		});
		if (alwaysPresent) append(builder, scopeSuffix ? ` ${scopeSuffix}"` : '"');
	}
	if (context.styleScopeClass && !classSeen) {
		if (spreadClassResidue) {
			append(builder, ` class="${context.styleScopeClass} `);
			addSlot(builder, {
				kind: 'attribute',
				name: 'class',
				coordinate: { kind: 'child-index', path },
				residue: spreadClassResidue,
				alwaysPresent: true,
			});
			append(builder, '"');
		} else appendStaticAttribute(builder, path, 'class', context.styleScopeClass);
	}
	context.styleScopeClass = componentScopeClass;
	if (tag === 'option' && !declaredAttributeNames.includes('selected'))
		emitSelectedOption(node, elementAttributes, path, builder, context, repeat);
	append(builder, '>');
	const enclosingSelectValue = context.selectValue;
	const enclosingHoldsOptions = context.holdsOptions;
	if (tag === 'select' || tag === 'datalist') context.holdsOptions = true;
	if (tag === 'select')
		context.selectValue = spreadValue
			? spreadValue
			: selectValue(elementAttributes, context, repeat, builder.componentName);
	if (textareaValue) emitTextareaValue(textareaValue, path, builder, context, repeat);
	else if (spreadValue && tag === 'textarea')
		addSlot(builder, {
			kind: 'attribute',
			name: 'value',
			coordinate: { kind: 'child-index', path },
			residue: spreadValue.residue,
			alwaysPresent: true,
		});
	else if (tagName === 'script') emitScriptBody(node, path, builder, context, repeat);
	else {
		const enclosingDetached = context.inDetachedContent;
		if (detachedContentMode(tag)) context.inDetachedContent = true;
		builder.inStyle = tag === 'style';
		const staticIndex = builder.statics.length - 1;
		const start = builder.statics[staticIndex]!.length;
		const slotCount = builder.slots.length;
		const siblings = builder.pieces;
		builder.pieces = [];
		const nodes = emitNodes(hostChildren(node), [...path, 0], builder, context, repeat);
		const runs =
			builder.kind === 'repeat-row' && builder.pieces.length === nodes
				? textRunsOf(builder.pieces, path)
				: [];
		if (runs.length > 0) (context.rowTextRuns[builder.id] ??= []).push(...runs);
		if (nodes > 1)
			for (const slot of builder.slots.slice(slotCount))
				if (slot.kind === 'repeat' && slot.coordinate.path.length === path.length + 1)
					context.listsBesideNodes.push(slot.repeatId);
		builder.pieces = siblings;
		builder.inStyle = false;
		if (repeat && nodes === 1 && builder.slots[slotCount]?.kind === 'text')
			(context.loneTextPaths[builder.id] ??= []).push([...path, 0]);
		context.inDetachedContent = enclosingDetached;
		const end = builder.statics[staticIndex]!.length;
		if (tag === 'noscript' && end > start && builder.statics.length - 1 === staticIndex)
			(builder.noscriptContents ??= []).push({ staticIndex, start, end });
	}
	context.selectValue = enclosingSelectValue;
	context.holdsOptions = enclosingHoldsOptions;
	if (!VOID_TAG_NAMES.has(tagName.toLowerCase())) append(builder, `</${tagName}>`);
	builder.pieces.push('element');
	return 1;
}

const attributeNames = (attributes: ReadonlyArray<JSXAttributeItem>): string[] =>
	attributes.flatMap((attribute) =>
		isSpreadAttribute(attribute) ? [] : (getIdentifierName(attribute.name) ?? []),
	);

const attributeNamed = (
	attributes: ReadonlyArray<JSXAttributeItem>,
	name: string,
): JSXAttribute | undefined =>
	attributes.find(
		(attribute): attribute is JSXAttribute =>
			!isSpreadAttribute(attribute) && getIdentifierName(attribute.name) === name,
	);

// A name the part took out of its own props can never be inside the rest binding, so spreading `rest` must not write it.
// Any other object is one the author built: it keeps every key it carries.
function spreadExclusions(
	{ argument }: JSXSpreadAttribute,
	declaredNames: ReadonlyArray<string>,
	{ restName, destructuredNames }: CollectionContext,
): { readonly spreadsRestBinding: boolean; readonly excludeNames: string[] } {
	const spreadsRestBinding = restName !== null && getIdentifierName(argument) === restName;
	return {
		spreadsRestBinding,
		excludeNames: spreadsRestBinding
			? [...new Set([...declaredNames, ...destructuredNames])]
			: [...declaredNames],
	};
}

function emitDetachedStyle(node: JSXStyleElement, builder: ChunkBuilder): void {
	append(builder, '<style');
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name);
		const literal = name
			? staticAttributeValue(name, unwrapExpressionContainer(attribute.value))
			: null;
		const text = name && literal ? attributeText(name, literal.value) : null;
		if (text !== null) append(builder, ` ${name}="${escapeAttribute(text)}"`);
	}
	append(builder, `>${rawElementText(node) ?? ''}</style>`);
}

// The one expression a textarea holds, with no other text around it and no `value` of its own.
export function textareaHole(node: JSXElement): Node | null {
	const [only, ...others] = node.children.filter((child) => !isIgnorableStaticTextNode(child));
	if (!only || others.length > 0 || only.type !== 'JSXExpressionContainer') return null;
	if (literalContainerText(only) !== null || isProjectedChildren(only.expression)) return null;
	return getElementAttributes(node).some((attribute) => !isSpreadAttribute(attribute) && getIdentifierName(attribute.name) === 'value')
		? null
		: only.expression;
}

function emitTextareaValue(
	expression: Node,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	const literal = staticAttributeValue('value', expression);
	if (literal) {
		const text = attributeText('value', literal.value);
		if (text === null || text === '') return;
		append(builder, escapeHtml(text));
		if (NATIVE_FACTS)
			builder.texts?.push({ coordinate: { kind: 'child-index', path: [...path, 0] }, text });
		return;
	}
	addSlot(builder, {
		kind: 'attribute',
		name: 'value',
		coordinate: { kind: 'child-index', path },
		residue: expressionResidue(expression, context, repeat, builder.componentName, 'value'),
		alwaysPresent: true,
	});
}

type MarkupValue = { readonly native?: SemanticExpression } & (
	| { readonly literal: string }
	| {
			readonly source: string;
			readonly residue: SemanticMarkupResidue;
			readonly repeatId: string | null;
			readonly readsRow: boolean;
			readonly itemName?: string;
	  }
);

function selectValue(
	attributes: ReadonlyArray<JSXAttributeItem>,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue | null {
	const attribute = attributeNamed(attributes, 'value');
	if (!attribute) return null;
	const expression = unwrapExpressionContainer(attribute.value);
	const literal = staticAttributeValue('value', expression);
	if (literal) {
		const text = attributeText('value', literal.value);
		return text === null ? null : literalValue(text, context);
	}
	return expression ? markupValue(expression, context, repeat, componentName) : null;
}

function markupValue(
	expression: Node,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue {
	const residue = expressionResidue(expression, context, repeat, componentName);
	return {
		...(NATIVE_FACTS && context.nativeFacts
			? { native: nativeCollectors(context.nativeFacts).expression(expression) }
			: {}),
		source:
			residue.kind === 'authored-expression'
				? residue.source
				: expressionSource(expression, context.source),
		...residueValue(residue, repeat),
	};
}

const residueValue = (
	residue: SemanticMarkupResidue,
	repeat: { readonly id: string; readonly itemName: string } | null,
) => ({
	residue,
	repeatId: repeat?.id ?? null,
	readsRow: residue.kind !== 'graph-read',
	...(repeat ? { itemName: repeat.itemName } : {}),
});

// A select with nothing else to show shows its only option, whatever value it is given. Written while that option's
// text is still the old one, the value would leave the select blank.
function holdsOnePlainOption(select: JSXElement): boolean {
	const [option, ...others] = select.children.filter((child) => !isIgnorableStaticTextNode(child));
	return (
		others.length === 0 &&
		option?.type === 'JSXElement' &&
		getElementTagName(option) === 'option' &&
		option.openingElement.attributes.length === 0
	);
}

// HTML names an option by its value attribute, else by its text with whitespace stripped and collapsed.
function optionValue(
	node: JSXElement,
	attributes: ReadonlyArray<JSXAttributeItem>,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue | null {
	if (attributes.some(isSpreadAttribute)) return null;
	if (attributeNamed(attributes, 'value'))
		return selectValue(attributes, context, repeat, componentName);
	return optionText(node, context, repeat, componentName);
}

function optionText(
	node: JSXElement,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue | null {
	const children = node.children.filter((child) => !isIgnorableStaticTextNode(child));
	const texts = children.map((child) =>
		isStaticTextNode(child) ? staticTextValue(child) : literalContainerText(child),
	);
	if (texts.every((text) => text !== null))
		return literalValue(texts.join('').replace(/[\t\n\f\r ]+/g, ' ').trim(), context);
	const [only] = children;
	const expression =
		children.length === 1 && only
			? only.type === 'JSXExpressionContainer'
				? only.expression
				: markupInterpolationExpression(only)
			: undefined;
	return expression ? markupValue(expression, context, repeat, componentName) : null;
}

function literalValue(literal: string, context: CollectionContext): MarkupValue {
	return NATIVE_FACTS && context.nativeFacts
		? { literal, native: { kind: 'literal', value: literal } }
		: { literal };
}

function valueSource(value: MarkupValue): string {
	return 'literal' in value ? JSON.stringify(value.literal) : `(${value.source})`;
}

function selectedOperand(value: MarkupValue): SelectedOptionOperands[number] {
	return 'literal' in value ? { literal: value.literal } : value.residue;
}

/** The value of the select around a slot that may bring options of its own. */
function selectValueAt(
	{ selectValue: select }: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): { readonly selectValue?: SelectedOptionOperands[number] } {
	if (select === null) return {};
	if ('literal' in select) return { selectValue: { literal: select.literal } };
	if (!select.readsRow || select.repeatId === (repeat?.id ?? null)) return { selectValue: select.residue };
	return select.itemName === repeat?.itemName ? {} : { selectValue: { kind: 'authored-expression', source: select.source } };
}

// Its select is in another component, whose value is at hand once the option is drawn.
function emitOptionValue(
	node: JSXElement,
	attributes: ReadonlyArray<JSXAttributeItem>,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	const { componentName } = builder;
	const named = attributeNamed(attributes, 'value') !== undefined;
	const spread = named ? undefined : attributes.findLast(isSpreadAttribute);
	const passed = spread && memberResidue(expressionResidue(spread.argument, context, repeat, componentName), 'value');
	const value = named
		? selectValue(attributes, context, repeat, componentName)
		: optionText(node, context, repeat, componentName);
	const own = value && selectedOperand(value);
	const operands = [
		...(passed ? [passed] : []),
		...(own ? ['kind' in own && !named && readsOwnChildrenProp(own, context, componentName) ? { ...own, raw: true as const } : own] : []),
	];
	const [first] = operands;
	if (!first) return;
	addSlot(builder, {
		kind: 'attribute',
		name: 'selected',
		coordinate: { kind: 'child-index', path },
		residue: 'kind' in first ? first : { kind: 'authored-expression', source: JSON.stringify(first.literal) },
		optionValue: operands,
	});
}

function emitSelectedOption(
	node: JSXElement,
	attributes: ReadonlyArray<JSXAttributeItem>,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	if (!context.holdsOptions && !(NATIVE_FACTS && context.nativeFacts)) {
		emitOptionValue(node, attributes, path, builder, context, repeat);
		return;
	}
	const select = context.selectValue;
	if (select === null) return;
	// The options' own list names its item as the select's row does, so the row is out of reach here.
	if ('source' in select && select.readsRow && select.repeatId !== (repeat?.id ?? null) && select.itemName === repeat?.itemName) return;
	const option = optionValue(node, attributes, context, repeat, builder.componentName);
	if (option === null) return;
	if ('literal' in select && 'literal' in option) {
		if (select.literal === option.literal) appendStaticAttribute(builder, path, 'selected', '');
		return;
	}
	addSlot(builder, {
		kind: 'attribute',
		name: 'selected',
		coordinate: { kind: 'child-index', path },
		residue: {
			kind: 'authored-expression',
			source: `String(${valueSource(select)})===String(${valueSource(option)})`,
		},
		selectedOption: [selectedOperand(select), selectedOperand(option)],
		...(select.native && option.native
			? {
					nativeExpression: {
						kind: 'binary',
						operator: '===',
						left: { kind: 'template', parts: ['', select.native] },
						right: { kind: 'template', parts: ['', option.native] },
					},
				}
			: {}),
	});
}

// Read from the source: an author who writes `&lt;!--` means the characters.
function warnOfHtmlComments({ start, end }: Node, { source, filename, graph }: CollectionContext): void {
	for (let at = source.indexOf('<!--', start); at >= 0 && at < end; at = source.indexOf('<!--', at + 4))
		graph.diagnostics.push(htmlCommentShownDiagnostic({ filename, start: at, end: at + 4 }));
}

// The parser hands a script body over as raw JSXText, braces and all: literal
// runs go out verbatim (escaping would corrupt the JS), each `{...}` run interpolates.
function emitScriptBody(
	node: JSXElement,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	const raw = rawElementText(node);
	const span = scriptBodySpan(node);
	// Offsets that do not reproduce `raw` cannot be trusted to slice expressions out.
	if (!span || (raw !== null && context.source.slice(span.start, span.end) !== raw)) {
		if (raw !== null) append(builder, raw);
		return;
	}
	let childIndex = 0;
	for (const segment of scriptBodySegments(context.source, span.start, span.end)) {
		if (segment.kind === 'text')
			append(builder, context.source.slice(segment.start, segment.end));
		else
			addSlot(builder, {
				kind: 'text',
				residue: sourceResidue(
					context.source.slice(segment.start, segment.end).trim(),
					{ filename: context.filename, start: segment.start, end: segment.end },
					context,
					repeat,
					builder.componentName,
				),
				raw: true,
				// No comment anchor: `<!--` inside a script opens a JS comment.
				coordinate: { kind: 'child-index', path: [...path, childIndex] },
			});
		childIndex++;
	}
}

function scriptBodySpan({
	children,
}: JSXElement): { readonly start: number; readonly end: number } | null {
	const [first] = children;
	return first ? { start: first.start, end: children.at(-1)!.end } : null;
}

type ScriptBodySegment = {
	readonly kind: 'text' | 'expression';
	readonly start: number;
	readonly end: number;
};

function scriptBodySegments(
	source: string,
	start: number,
	end: number,
): ReadonlyArray<ScriptBodySegment> {
	const segments: ScriptBodySegment[] = [];
	let literalStart = start;
	let index = start;
	while (index < end) {
		if (source[index] !== '{') {
			index++;
			continue;
		}
		const close = matchingScriptBrace(source, index, end);
		// An unterminated or empty brace run is body text, not an interpolation.
		if (close === null || !source.slice(index + 1, close).trim()) {
			index = close === null ? end : close + 1;
			continue;
		}
		if (index > literalStart) segments.push({ kind: 'text', start: literalStart, end: index });
		segments.push({ kind: 'expression', start: index + 1, end: close });
		index = close + 1;
		literalStart = index;
	}
	if (literalStart < end) segments.push({ kind: 'text', start: literalStart, end });
	return segments;
}

function matchingScriptBrace(source: string, open: number, end: number): number | null {
	let depth = 0;
	let index = open;
	while (index < end) {
		const char = source[index];
		if (char === '{') depth++;
		else if (char === '}') {
			depth--;
			if (depth === 0) return index;
		} else if (char === '"' || char === "'" || char === '`') {
			index = skipScriptQuoted(source, index, end);
			continue;
		} else if (char === '/' && source[index + 1] === '/') {
			const newline = source.indexOf('\n', index);
			index = newline === -1 || newline >= end ? end : newline + 1;
			continue;
		} else if (char === '/' && source[index + 1] === '*') {
			const commentEnd = source.indexOf('*/', index + 2);
			index = commentEnd === -1 || commentEnd + 2 > end ? end : commentEnd + 2;
			continue;
		}
		index++;
	}
	return null;
}

function skipScriptQuoted(source: string, open: number, end: number): number {
	const quote = source[open];
	let index = open + 1;
	while (index < end) {
		const char = source[index];
		if (char === '\\') {
			index += 2;
			continue;
		}
		if (char === quote) return index + 1;
		index++;
	}
	return end;
}

/**
 * An IDREF attribute whose value resolved to element() handles is a recorded
 * relationship, not a value binding: its value is the ids minted for them, so
 * the slot renders from the records rather than from the authored expression.
 * Returns the handles' graph nodes in authored order, or undefined when this
 * attribute is an ordinary value binding.
 */
function elementHandleIdrefTarget(
	context: CollectionContext,
	node: Node,
	name: string,
): ReadonlyArray<string> | undefined {
	if (!isIdrefAttribute(name)) return undefined;
	const hostNodeId = context.hostIds.get(node);
	if (!hostNodeId) return undefined;
	const handles = context.graph.elementHandleIdrefs
		.filter((idref) => idref.hostNodeId === hostNodeId && idref.attributeName === name)
		.map((idref) => idref.handleGraphNodeId);
	return handles.length > 0 ? handles : undefined;
}

/** One residue for however many handles an IDREF position named. */
function elementHandleIdrefResidue(handles: ReadonlyArray<string>): SemanticMarkupResidue {
	if (handles.length > 1) return { kind: 'element-handle-id-list', handleGraphNodeIds: handles };
	return { kind: 'element-handle-id', handleGraphNodeId: handles[0]!, idref: true };
}

// Whether the whole attribute has to be slot-written: a shared() handle names an
// element some OTHER part renders, and whether that part was placed is not a
// build-time fact of this file.
function idrefOmittable(handles: ReadonlyArray<string>): boolean {
	return handles.some((handle) => handle.startsWith('shared:'));
}

/**
 * The id this element must carry because at least one IDREF position named it:
 * the author's own where there is one, else the minted one. An authored id the
 * IDREF side could not read the same way is refused.
 */
function mintedElementId(
	context: CollectionContext,
	node: Node,
	attributes: ReadonlyArray<JSXAttributeItem>,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): Extract<SemanticMarkupResidue, { readonly kind: 'element-handle-id' }> | undefined {
	const hostNodeId = context.hostIds.get(node);
	if (!hostNodeId) return undefined;
	const idref = context.graph.elementHandleIdrefs.find(
		(candidate) => candidate.boundHostNodeId === hostNodeId,
	);
	if (!idref) return undefined;
	const minted = { kind: 'element-handle-id', handleGraphNodeId: idref.handleGraphNodeId } as const;
	const authoredId = attributeNamed(attributes, 'id');
	const forPhone = NATIVE_FACTS && context.nativeFacts;
	const ownId = forPhone ? null : elementOwnId(context, attributes, authoredId, repeat, componentName);
	if (authoredId && !ownId) {
		context.graph.diagnostics.push(
			idrefElementHandleIdConflictDiagnostic({
				handleName: idref.handleName,
				span: sourceSpan(authoredId, context.filename),
			}),
		);
		return undefined;
	}
	return ownId ? { ...minted, ownId } : minted;
}

function elementOwnId(
	context: CollectionContext,
	attributes: ReadonlyArray<JSXAttributeItem>,
	authoredId: ReturnType<typeof attributeNamed>,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): ElementOwnId | null {
	if (authoredId && !isSpreadAttribute(authoredId)) {
		const expression = unwrapExpressionContainer(authoredId.value);
		const literal = staticAttributeValue('id', expression);
		if (literal) return typeof literal.value === 'string' ? { value: literal.value } : null;
		return expression ? propRead(expressionResidue(expression, context, repeat, componentName)) : null;
	}
	const spreads = attributes.filter(isSpreadAttribute);
	for (const spread of spreads.reverse()) {
		if (spreadExclusions(spread, [], context).excludeNames.includes('id')) continue;
		const props = expressionResidue(spread.argument, context, repeat, componentName);
		const read = propRead(memberResidue(props, 'id'));
		if (read) return read;
	}
	return null;
}

function propRead(residue: SemanticMarkupResidue | null): ElementOwnId | null {
	return residue?.kind === 'graph-read' && residue.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)
		? { graphNodeId: residue.graphNodeId, path: residue.path }
		: null;
}

function directClassMatch(
	expression: Node,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string },
	componentName: string,
	styleScopeClass: string | null,
) {
	if (expression.type !== 'ConditionalExpression') return undefined;
	const { test, consequent, alternate } = expression;
	if (test.type !== 'BinaryExpression' || (test.operator !== '===' && test.operator !== '==')) {
		return undefined;
	}
	const left = expressionResidue(test.left, context, repeat, componentName);
	const right = expressionResidue(test.right, context, repeat, componentName);
	const graph = left.kind === 'graph-read' ? left : right.kind === 'graph-read' ? right : null;
	const item = left.kind === 'repeat-item' ? left : right.kind === 'repeat-item' ? right : null;
	if (!graph || !item || !is.StringLiteral(consequent) || !is.StringLiteral(alternate))
		return undefined;
	return {
		stateGraphNodeId: graph.graphNodeId,
		statePath: graph.path,
		itemPath: item.path,
		trueClass: styleScopeClass ? `${consequent.value} ${styleScopeClass}` : consequent.value,
		falseClass: styleScopeClass ? `${alternate.value} ${styleScopeClass}` : alternate.value,
	};
}

function emitDynamicHost(
	node: JSXElement,
	tagExpression: Node,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	const staticAttributes: Record<string, string> = {};
	const attributeSlots: Array<
		| {
				readonly kind: 'attribute';
				readonly name: string;
				readonly residue: SemanticMarkupResidue;
		  }
		| {
				readonly kind: 'spread';
				readonly residue: SemanticMarkupResidue;
				readonly excludeNames: ReadonlyArray<string>;
		  }
	> = [];
	const elementAttributes = getElementAttributes(node);
	const ownedGlobalEvents = globalEventOwnerValue(elementAttributes);
	if (ownedGlobalEvents) staticAttributes[PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE] = ownedGlobalEvents;
	const declaredAttributeNames = attributeNames(elementAttributes);
	const mintedId = mintedElementId(context, node, elementAttributes, repeat, builder.componentName);
	for (const attribute of elementAttributes) {
		if (isSpreadAttribute(attribute)) {
			const { excludeNames } = spreadExclusions(attribute, declaredAttributeNames, context);
			if (mintedId?.ownId && !excludeNames.includes('id')) excludeNames.push('id');
			attributeSlots.push({
				kind: 'spread',
				residue: expressionResidue(attribute.argument, context, repeat, builder.componentName),
				excludeNames,
			});
			continue;
		}
		const name = getIdentifierName(attribute.name);
		// Same normalized lowering as the static-host path above.
		if (name === OVERLAY_DOM_ATTRIBUTE) {
			if (isElevated(attribute)) staticAttributes[OVERLAY_DOM_ATTRIBUTE] = '';
			continue;
		}
		if (
			!name ||
			isEventAttribute(name) ||
			name === 'attach' ||
			name === 'el' ||
			isCssAnchorAttribute(name)
		)
			continue;
		if (name === 'id' && mintedId) continue;
		const idrefHandles = elementHandleIdrefTarget(context, node, name);
		if (idrefHandles) {
			attributeSlots.push({
				kind: 'attribute',
				name,
				residue: elementHandleIdrefResidue(idrefHandles),
			});
			continue;
		}
		const expression = unwrapExpressionContainer(attribute.value);
		const styleCss = staticStyleObjectCss(name, expression, context);
		if (styleCss !== null) {
			if (styleCss !== '') staticAttributes[name] = styleCss;
			continue;
		}
		const literal = staticAttributeValue(name, expression);
		if (literal) {
			const text = attributeText(name, literal.value);
			if (text !== null) staticAttributes[name] = text;
			continue;
		}
		if (expression) {
			attributeSlots.push({
				kind: 'attribute',
				name,
				residue: expressionResidue(
					expression,
					context,
					repeat,
					builder.componentName,
					name,
				),
			});
		}
	}
	if (mintedId) attributeSlots.push({ kind: 'attribute', name: 'id', residue: mintedId });
	if (context.styleScopeClass) {
		staticAttributes.class = staticAttributes.class
			? `${staticAttributes.class} ${context.styleScopeClass}`
			: context.styleScopeClass;
	}

	const childChunkId = `dynamic-host:${builder.id}:${builder.slots.length}:children`;
	const childBuilder = createChunk(
		childChunkId,
		'dynamic-host-children',
		builder.componentName,
		NATIVE_FACTS && builder.texts != null,
	);
	emitNodes(hostChildren(node), [0], childBuilder, context, repeat);
	context.chunks.push(finishChunk(childBuilder));
	const hostNodeId = context.hostIds.get(node);
	if (!hostNodeId) {
		throw new Error(`Semantic markup could not resolve the dynamic host at ${path.join('.')}.`);
	}
	addAnchorSlot(
		builder,
		{
			kind: 'dynamic-host',
			hostNodeId,
			cardinality: 'zero-or-one',
			nullishTag: 'omit',
			tag: expressionResidue(tagExpression, context, repeat, builder.componentName),
			...(NATIVE_FACTS && context.nativeFacts
				? { nativeTag: nativeCollectors(context.nativeFacts).expression(tagExpression) }
				: {}),
			staticAttributes,
			attributeSlots,
			childChunkId,
		},
		path,
	);
}

// An empty list leaves nothing on the page, so its record says where text stands beside it.
function noteTextAfterList(builder: ChunkBuilder, { graph }: CollectionContext, textBefore: boolean): void {
	const slot = builder.slots.at(-1);
	if (slot?.kind !== 'repeat') return;
	const repeat = graph.keyedRepeats.find((candidate) => candidate.id === slot.repeatId);
	if (repeat && rowsDecidedBy(repeat, graph)?.length !== 0)
		builder.slots[builder.slots.length - 1] = { ...slot, textBeside: textBefore ? 'around' : 'after' };
}

/** The list's placeholder becomes a comment no drawing strips: still one node, so the paths beside it hold. */
function markUncountableRows(chunks: SemanticMarkupChunk[], graph: MutableSemanticGraphArtifact): void {
	const marks = new Map<string, number>();
	for (const repeat of graph.keyedRepeats) {
		if (!repeat.enclosingRepeatId || !repeatRowsUnplaceable(chunks, repeat)) continue;
		if (rowsDecidedBy(repeat, graph)?.length === 0) continue;
		const at = chunks.findIndex(({ slots }) => slots.some((slot) => slot.kind === 'repeat' && slot.repeatId === repeat.id));
		const chunk = chunks[at]!;
		const slot = chunk.slots.find((each) => each.kind === 'repeat' && each.repeatId === repeat.id)!;
		// Straight in an arm or a component the parent belongs to other markup, so its comments cannot be counted here.
		if (slot.coordinate.path.length < 2) continue;
		const parent = JSON.stringify([chunk.id, slot.coordinate.path.slice(0, -1)]);
		const rowStartMark = marks.get(parent) ?? 0;
		marks.set(parent, rowStartMark + 1);
		const placeholder = `<!--markless-slot:${chunk.slots.indexOf(slot)}-->`;
		chunks[at] = {
			...chunk,
			statics: chunk.statics.map((text, index) =>
				index === slot.staticIndex
					? `${text.slice(0, -placeholder.length)}<!--${PROTOCOL_ROWS_START_COMMENT}-->`
					: text,
			),
			slots: chunk.slots.map((each) => (each === slot ? { ...slot, rowStartMark } : each)) as SemanticMarkupChunk['slots'],
		};
	}
}

function emitNodes(
	nodes: ReadonlyArray<Node>,
	startPath: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): number {
	const prefix = startPath.slice(0, -1);
	const startIndex = startPath[startPath.length - 1] ?? 0;
	let childIndex = startIndex;
	let previous: Node | null = null;
	let beforePrevious: Node | null = null;
	for (const [at, node] of nodes.entries()) {
		if (isIgnorableStaticTextNode(node)) continue;
		if (isCatchWithoutTry(node, nodes[at + 1])) {
			context.graph.diagnostics.push(
				asyncCatchWithoutTryDiagnostic({ node, filename: context.filename }),
			);
		}
		if (isPlainElseSpelling(previous, node)) {
			context.graph.diagnostics.push(
				branchElseSpellingDiagnostic({ node, filename: context.filename }),
			);
		}
		if (isPendingAfterCatch(previous, node)) {
			context.graph.diagnostics.push(
				asyncArmOrderDiagnostic({ node, filename: context.filename }),
			);
		}
		if (previous?.type === 'JSXForExpression' && isTextChild(node))
			noteTextAfterList(builder, context, beforePrevious !== null && isTextChild(beforePrevious));
		beforePrevious = previous;
		previous = node;
		childIndex += emitNode(node, [...prefix, childIndex], builder, context, repeat);
		const list = builder.slots.at(-1);
		if (node.type === 'JSXForExpression' && list?.kind === 'repeat' && list.emptyTemplateId && beforePrevious && isTextChild(beforePrevious))
			builder.slots[builder.slots.length - 1] = { ...list, emptyAfterText: true };
	}
	return childIndex - startIndex;
}

/**
 * A plain `else` after an @if arm parses as sibling text rather than a branch,
 * so the arm silently renders as the word "else" plus escaped source. The text
 * is anchored on the preceding sibling: only text directly after a
 * JSXIfExpression can be a mis-spelled alternative.
 *
 * Two spellings fail open, and the trimmed text tells them apart from prose:
 * a bare `else` (`} else {`, `} else <p/>`, `} else {}`, or `else` on its own
 * line all trim to exactly that), and `else if (...)`, whose condition stays in
 * the text node. Prose that merely starts with the word — "else, sign in." or
 * "elsewhere" — matches neither and stays clean.
 */
const PLAIN_ELSE_TEXT = /^else$|^else\s+if\s*\(/;

function isPlainElseSpelling(previous: Node | null, node: Node): boolean {
	if (!previous || previous.type !== 'JSXIfExpression') return false;
	return isStaticTextNode(node) && PLAIN_ELSE_TEXT.test(staticTextValue(node).trim());
}

function isPendingAfterCatch(previous: Node | null, node: Node): boolean {
	if (!previous || previous.type !== 'JSXTryExpression' || !previous.handler) return false;
	return isStaticTextNode(node) && staticTextValue(node).trim() === '@pending';
}

// A `@catch` not attached to an @try parses as this text, and its block as the expression after it.
const CATCH_AS_TEXT = /^@catch(?:\s*\([^)]*\))?$/;

function isCatchWithoutTry(node: Node, next: Node | undefined): boolean {
	return (
		next?.type === 'JSXExpressionContainer' &&
		isStaticTextNode(node) &&
		CATCH_AS_TEXT.test(staticTextValue(node).trim())
	);
}

function emitAsyncArm(
	name: 'try' | 'pending' | 'catch',
	nodes: ReadonlyArray<Node>,
	boundaryId: string,
	componentName: string,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): string {
	const id = `async:${boundaryId}:arm:${name}`;
	const builder = createChunk(id, 'async-arm', componentName, NATIVE_FACTS && context.nativeFacts !== null);
	emitNodes(nodes, [0], builder, context, repeat);
	context.chunks.push(finishChunk(builder));
	return id;
}

function expressionResidue(
	expression: Node,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
	attributeName?: string,
): SemanticMarkupResidue {
	const source = expressionSource(expression, context.source);
	const { authoredTexts } = context.graph;
	if (authoredTexts)
		rememberAuthored(
			authoredTexts,
			source,
			expression.start,
			markAuthored(source, expression.start, context.source),
		);
	const residue = sourceResidue(
		source,
		sourceSpan(expression, context.filename),
		context,
		repeat,
		componentName,
		attributeName === 'style' &&
			(expression.type === 'ObjectExpression' || expression.type === 'Identifier'),
		context.readsHidingName?.(expression) ? null : (memberReadPath(expression) ?? source),
	);
	if (residue.kind !== 'authored-expression' || residue.source !== source) return residue;
	// No computed stands behind it, so the render writes the object's CSS text itself.
	const styleSource =
		attributeName === 'style' ? styleObjectCssSource(expression, context, repeat !== null) : null;
	if (styleSource !== null) return { kind: 'authored-expression', source: styleSource };
	const inlined = context.nestedLocalSource?.(expression, repeat !== null);
	return inlined ? { kind: 'authored-expression', source: inlined } : residue;
}

function sourceResidue(
	source: string,
	span: SourceSpan | undefined,
	context: CollectionContext,
	repeat: RowNames | { readonly id: string; readonly itemName: string } | null,
	componentName: string,
	loweredStyle = false,
	/** Null when a const of the row or arm has the name: no graph value answers for it. */
	memberPath: string | null = source,
): SemanticMarkupResidue {
	if (repeat && (source === repeat.itemName || source.startsWith(`${repeat.itemName}.`))) {
		const path =
			source === repeat.itemName ? [] : source.slice(repeat.itemName.length + 1).split('.');
		if (path.every(isIdentifierName)) {
			return { kind: 'repeat-item', repeatId: repeat.id, path };
		}
	}
	const aliased = repeat && 'aliases' in repeat ? aliasedItemPath(repeat.aliases, source) : null;
	if (repeat && aliased && aliased.every((part) => /^\d+$/.test(part) || isIdentifierName(part)))
		return { kind: 'repeat-item', repeatId: repeat.id, path: aliased };
	const resolved = memberPath?.split('.').every(isIdentifierName)
		? // Component scope only: a factory local and a component's shared-instance
			// local routinely share a name, and the instance is what markup names.
			// The declaring component narrows it further: two sibling parts may each
			// declare the same local, and a module-wide map keeps only the last.
			(resolveGraphPath(
				memberPath,
				graphBindingMap(context.graph, null, componentName),
				semanticAliasMap(context.graph, null, componentName),
			) ?? resolveSharedInstanceGraphPath(memberPath, context.graph, componentName))
		: null;
	if (resolved) {
		return { kind: 'graph-read', graphNodeId: resolved.binding.id, path: resolved.path };
	}
	const computedRead = context.graph.templateReads.find(
		(read) =>
			(read.source === source || read.authoredSource === source) &&
			read.sourceSpan?.start === span?.start &&
			read.computedGraphNodeId,
	);
	// An expression that SPENDS a roster count cannot be read from the graph at
	// render: the count is still a placeholder there. It renders through its own
	// deferred thunk instead. The synthetic computed behind it stays - it is what
	// wakes the update once the count is a live number.
	// A row minted in the browser reads its slots before any synthetic computed has
	// derived, so a row keeps the expression - unless only the computed can answer it.
	if (
		computedRead?.computedGraphNodeId &&
		(!repeat || loweredStyle || readsSharedInstance(context, componentName, source)) &&
		!spendsRosterCount(context, componentName, source)
	)
		return { kind: 'graph-read', graphNodeId: computedRead.computedGraphNodeId, path: [] };
	const armHole =
		repeat || spendsRosterCount(context, componentName, source)
			? undefined
			: context.graph.templateReads
					.flatMap((read) => read.armHoles ?? [])
					.find((hole) => hole.sourceSpan.start === span?.start);
	return armHole
		? { kind: 'graph-read', graphNodeId: armHole.computedGraphNodeId, path: [] }
		: { kind: 'authored-expression', source };
}

// A shared instance local has no row reader binding of its own, so its reads stay lifted.
function readsSharedInstance(
	context: CollectionContext,
	componentName: string,
	source: string,
): boolean {
	return context.graph.sharedInstances.some(
		(instance) =>
			sharedInstanceVisibleFrom(instance, componentName) &&
			mentionsName(source, instance.localName),
	);
}

/** One member of the object a residue reads, or null for a residue that is not an object read. */
function memberResidue(
	residue: SemanticMarkupResidue,
	member: string,
): SemanticMarkupResidue | null {
	if (residue.kind === 'graph-read' || residue.kind === 'repeat-item')
		return { ...residue, path: [...residue.path, member] };
	if (residue.kind === 'authored-expression')
		return { kind: 'authored-expression', source: `(${residue.source})?.${member}` };
	return null;
}

function spendsRosterCount(
	context: CollectionContext,
	componentName: string | undefined,
	source: string,
): boolean {
	return (context.graph.elementRosterCounts ?? []).some((record) =>
		(record.deferred ?? []).some(
			(entry) =>
				entry.source === source &&
				(entry.componentName ?? record.componentName) === componentName,
		),
	);
}

/** The scope class every element of this component carries, or null when it declares no <style>. */
export function componentStyleScopeClass(
	component: FunctionNode,
	filename: string,
	moduleId: string,
): string | null {
	const root = componentMarkupRoot(component);
	if (!root) return null;
	return collectStyleScopes(root, filename, moduleId).styleScopes[0]?.scopeId ?? null;
}

function isPublicRoot(node: Node): boolean {
	if (node.type === 'JSXElement') return true;
	if (node.type !== 'JSXFragment') return false;
	const children = node.children.filter((child) => !isIgnorableStaticTextNode(child));
	return (
		children.length > 0 &&
		children.every(
			(child) =>
				isConstantTextNode(child) ||
				is.oneOf(child, FRAGMENT_ROOT_BLOCKS) ||
				(child.type === 'JSXElement' && !getDynamicTagExpression(child)),
		)
	);
}

const FRAGMENT_ROOT_BLOCKS = [
	'JSXIfExpression',
	'JSXSwitchExpression',
	'JSXForExpression',
	'JSXTryExpression',
	'JSXStyleElement',
] as const satisfies readonly NodeType[];

function isPublicComponentBody(block: JSXCodeBlock, root: Node): boolean {
	const returned = ownReturns(block).map(({ argument }) => argument);
	return (
		returned.filter((value) => value && isPublicRoot(value)).length <= 1 &&
		returned.every((value) => value === root || isEmptyGuardReturn(value)) &&
		!block.body.some(
			(statement) =>
				statement.type === 'VariableDeclaration' &&
				statement.declarations.length > 1 &&
				statement.declarations.some(({ init }) => isPublicFrameworkCall(init)),
		)
	);
}

const publicFrameworkCalls = new Set(['state', 'computed', 'element', 'handler']);

const isPublicFrameworkCall = (node: Node | null): boolean =>
	node?.type === 'CallExpression' &&
	node.callee.type === 'Identifier' &&
	publicFrameworkCalls.has(node.callee.name);

const isEmptyGuardReturn = (node: Node | null): boolean =>
	!node ||
	(node.type === 'Literal' && node.value === null) ||
	(node.type === 'Identifier' && node.name === 'undefined');

const branchArms = (node: JSXIfExpression | JSXSwitchExpression): ReadonlyArray<Node>[] =>
	node.type === 'JSXIfExpression'
		? ifChainOf(node).arms.map(armStatements)
		: node.cases.map(({ consequent }) => consequent);

// A literal-only style object owes the browser nothing: its CSS text is known
// while compiling, so it belongs in the statics rather than in a slot. A
// same-file const reference resolves through the same resolver the semantic
// pass used, so both passes agree on what the attribute lowers to.
function staticStyleObjectCss(
	name: string,
	expression: Node | undefined,
	context: CollectionContext,
): string | null {
	if (name !== 'style' || !expression) return null;
	const lowering = styleObjectLowering(expression, context);
	return lowering?.kind === 'static' ? lowering.css : null;
}

function styleObjectCssSource(
	expression: Node,
	context: CollectionContext,
	inRow: boolean,
): string | null {
	const lowering = styleObjectLowering(
		expression,
		context,
		(value) => context.nestedLocalSource?.(value, inRow) ?? null,
	);
	return lowering?.kind === 'dynamic' ? lowering.expressionSource : null;
}

function styleObjectLowering(
	expression: Node,
	context: CollectionContext,
	valueSource?: (value: Node) => string | null,
): StyleObjectLowering | null {
	const resolver = markupStyleConstResolver(context);
	const objectNode =
		expression.type === 'Identifier'
			? resolver.resolveObject(expression.name, expression.start)?.object
			: expression;
	if (objectNode?.type !== 'ObjectExpression') return null;
	return lowerStyleObject(objectNode, context.source, {
		resolver,
		usagePos: expression.start,
		referenced: objectNode !== expression,
		...(valueSource && { valueSource }),
	});
}

function markupStyleConstResolver(context: CollectionContext): StyleConstResolver {
	context.styleConstResolver ??= createStyleConstResolver(context.source, context.filename);
	return context.styleConstResolver;
}

// A bare attribute is already the present-with-no-value form, so it reports the
// empty string rather than the boolean a `{true}` value would.
// A bare attribute is true; names that do not spell their booleans keep the empty value pages already select on.
function staticAttributeValue(
	name: string,
	value: Node | undefined,
): { readonly value: unknown } | null {
	if (!value) return { value: ENUMERATED_BOOLEAN_ATTRIBUTE.test(name) ? true : '' };
	return value.type === 'Literal' && typeof value.value !== 'object'
		? { value: value.value }
		: null;
}

// Both arms of a literal conditional are strings, so the attribute is present
// whichever one wins and its name can stay in the statics.
const isAlwaysPresentValue = (expression: Node): boolean =>
	expression.type === 'ConditionalExpression' &&
	[expression.consequent, expression.alternate].every(
		(arm) => is.StringLiteral(arm) || is.NumericLiteral(arm),
	);

// The document and window records this element owns, as the owner attribute writes them.
const globalEventOwnerValue = (attributes: ReadonlyArray<JSXAttributeItem>): string =>
	[...new Set(attributeNames(attributes).filter(globalEventAttribute).map(normalizeEventName))].join(
		' ',
	);
