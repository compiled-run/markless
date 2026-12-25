import { PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE } from '@markless/serializer/protocol-global-events';
import { protocolTextMark } from '@markless/serializer';
import {
	ENUMERATED_BOOLEAN_ATTRIBUTE,
	marklessAttributeValue as attributeText,
} from '@markless/web/dom-attribute';
import { globalEventAttribute, isEventAttribute, normalizeEventName } from '../../ast/events.ts';
import { asNodes, childNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import {
	escapeAttribute,
	escapeHtml,
	getComponentFunction,
	getDynamicTagExpression,
	getElementAttributes,
	getElementTagName,
	isHostTagName,
	isConstantTextNode,
	isIgnorableStaticTextNode,
	isSpreadAttribute,
	isStaticTextNode,
	literalContainerText,
	markupInterpolationExpression,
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
	SemanticMarkupResidue,
	SemanticMarkupSlot,
	SemanticTextNeighbor,
	SemanticTextRun,
	SourceSpan,
} from '../../artifacts.ts';
import { resolveSharedInstanceGraphPath, sharedInstanceVisibleFrom } from './collect-shared.ts';
import {
	asyncArmOrderDiagnostic,
	asyncCatchWithoutTryDiagnostic,
	branchElseSpellingDiagnostic,
	idrefElementHandleIdConflictDiagnostic,
} from './diagnostics.ts';
import { isCssAnchorAttribute, isIdrefAttribute } from './idref-attributes.ts';
import { armStatements, ifChainOf } from './if-chain.ts';
import { OVERLAY_DOM_ATTRIBUTE, overlayLiteralValue } from './overlay-attribute.ts';
import {
	createStyleConstResolver,
	lowerStyleObject,
	type StyleConstResolver,
} from './style-object.ts';
import { componentMarkupRoot } from '../public-render/component-markup-root.ts';
import { hostChildren, isTextSeparator, textMark } from './collect-elements.ts';
import { collectStyleScopes, takesStyleScopeClass } from '../public-render/style-scopes.ts';
import { PROJECTION_PROP_NAME } from '../public-render/shared-seed-pass.ts';
import { propsRestSignature } from './spread-event-guard.ts';
import type { MutableSemanticGraphArtifact } from './types.ts';
import { rawElementText } from '../../ast/raw-text.ts';
import { detachedContentMode } from './detached-content.ts';
import { aliasedItemPath, repeatItemBinding, type RepeatItemAlias } from './repeat-item-binding.ts';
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
	readonly nestedLocalSource: ((expression: AnyNode) => string | null) | null;
	readonly nativeFacts: NativeFactsHandle | null;
	/** `@if` chains the build's target constants decide: the kept arm is emitted in place, the others not at all. */
	readonly foldedIfs: ReadonlyMap<AnyNode, number | null>;
	readonly foldedTexts: ReadonlyMap<AnyNode, string>;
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
	/** The children written so far in the element being emitted. */
	pieces: ChildPiece[];
};

type TextPiece = Pick<SemanticTextRun, 'source' | 'start' | 'end'> & {
	readonly index: number;
	readonly value: boolean;
};
type ChildPiece = TextPiece | SemanticTextNeighbor;

type WithoutStaticIndex<Slot> = Slot extends unknown ? Omit<Slot, 'staticIndex'> : never;
type NewSlot = WithoutStaticIndex<SemanticMarkupSlot>;
type WithoutCoordinate<Slot> = Slot extends unknown ? Omit<Slot, 'coordinate'> : never;
type NewAnchorSlot = WithoutCoordinate<NewSlot>;

// Captures native markup while the semantic pass still owns the parsed TSRX
// tree. Consumers receive strings and direct coordinates, never a structure
// of element/tag/children records that could become a runtime walker.
/** Whether a chunk id names a `@for` row or its `@empty` arm, spelled below. */
export function isRepeatChunkId(chunkId: string): boolean {
	return chunkId.startsWith('repeat:');
}

export function collectSemanticMarkup(input: {
	readonly ast: AnyNode;
	readonly source: string;
	readonly filename: string;
	readonly moduleId: string;
	readonly graph: MutableSemanticGraphArtifact;
	readonly hostIds: WeakMap<object, string>;
	readonly nestedLocalSource?: (expression: AnyNode) => string | null;
	readonly nativeFacts?: NativeFactsHandle | null;
	readonly foldedIfs?: ReadonlyMap<AnyNode, number | null>;
	readonly foldedTexts?: ReadonlyMap<AnyNode, string>;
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
		branchIndex: 0,
		boundaryIndex: 0,
		styleScopeClass: null,
		inDetachedContent: false,
		styleConstResolver: null,
		destructuredNames: [],
		restName: null,
		selectValue: null,
		nestedLocalSource: input.nestedLocalSource ?? null,
		nativeFacts: NATIVE_FACTS ? (input.nativeFacts ?? null) : null,
		foldedIfs: input.foldedIfs ?? new Map(),
		foldedTexts: input.foldedTexts ?? new Map(),
	};
	const components: Array<{
		readonly name: string;
		readonly node: AnyNode;
		readonly root: AnyNode;
		readonly exported: boolean;
		readonly defaultExport: boolean;
		readonly rootEligible: boolean;
	}> = [];

	for (const statement of asNodes(input.ast.body)) {
		const component = getComponentFunction(statement);
		if (!component || input.absentComponents?.has(component.name)) continue;
		const root = componentMarkupRoot(component.node);
		if (!root) continue;
		components.push({
			name: component.name,
			node: component.node,
			root,
			rootEligible: isPublicRoot(root) && isPublicComponentBody(component.node, root),
			exported:
				statement.type === 'ExportNamedDeclaration' ||
				statement.type === 'ExportDefaultDeclaration',
			defaultExport: statement.type === 'ExportDefaultDeclaration',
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

	const rootCandidates = components.filter((component) => component.rootEligible);
	const selected = rootRenderedByScript(
		rootCandidates.find((component) => component.defaultExport) ??
			rootCandidates.find((component) => component.exported) ??
			rootCandidates[0],
		rootCandidates,
		(component) =>
			component.defaultExport ? 'default' : component.exported ? component.name : undefined,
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
	const { texts, attributes, pieces: _pieces, ...chunk } = builder;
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
function isElevated(attribute: AnyNode): boolean {
	const value = attribute.value as AnyNode | undefined;
	return overlayLiteralValue(value, unwrapExpressionContainer(value)) === true;
}

function writtenTo(builder: ChunkBuilder): SemanticTextRun['end'] {
	return { staticIndex: builder.statics.length - 1, offset: builder.statics.at(-1)!.length };
}

/** Writes fixed text and answers how many child nodes it adds: right after other fixed text the parser reads both as one. */
function appendText(builder: ChunkBuilder, path: ReadonlyArray<number>, text: string): 0 | 1 {
	const start = writtenTo(builder);
	append(builder, escapeHtml(text));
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
		source: JSON.stringify(text),
		start,
		end: writtenTo(builder),
	});
	return 1;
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
	expression: AnyNode | undefined,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): number {
	if (!expression) return 0;
	const residue = expressionResidue(expression, context, repeat, builder.componentName);
	const raw =
		getIdentifierName(expression) === PROJECTION_PROP_NAME ||
		readsOwnChildrenProp(residue, context, builder.componentName);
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
			...(raw ? { raw: true } : {}),
			...(NATIVE_FACTS && context.nativeFacts
				? {
						nativeExpression: nativeCollectors(context.nativeFacts).expression(expression as never),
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
	node: AnyNode,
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
		const expression = node.expression as AnyNode | undefined;
		return expression?.type?.startsWith('JSX')
			? emitNode(expression, path, builder, context, repeat)
			: 0;
	}

	// A nested `@{ ... }` renders its one node in place; its statements only declare what that node reads.
	if (node.type === 'JSXCodeBlock') {
		const rendered = node.render as AnyNode | undefined;
		return rendered ? emitNode(rendered, path, builder, context, repeat) : 0;
	}

	if (isStaticTextNode(node)) {
		const text = staticTextValue(node);
		if (!text) return 0;
		return appendText(builder, path, text);
	}

	const literal = context.foldedTexts.get(node) ?? literalContainerText(node);
	if (literal !== null) {
		if (!literal) return 0;
		return appendText(builder, path, literal);
	}

	if (node.type === 'JSXExpressionContainer') {
		return emitTextSlot(node.expression as AnyNode | undefined, path, builder, context, repeat);
	}

	const interpolated = markupInterpolationExpression(node);
	if (interpolated) return emitTextSlot(interpolated, path, builder, context, repeat);

	if (node.type === 'Fragment' || node.type === 'JSXFragment') {
		return emitNodes(asNodes(node.children), path, builder, context, repeat);
	}

	const folded = node.type === 'JSXIfExpression' ? context.foldedIfs.get(node) : undefined;
	if (folded !== undefined)
		return folded === null
			? 0
			: emitNodes(
					armStatements(ifChainOf(node).arms[folded]),
					path,
					builder,
					context,
					repeat,
				);
	if (node.type === 'JSXIfExpression' || node.type === 'JSXSwitchExpression') {
		const branchSiteId = `branch-site:${context.branchIndex++}`;
		const armTemplateIds = branchArms(node).map((arm, armIndex) => {
			const id = `branch:${branchSiteId}:arm:${armIndex}`;
			const armBuilder = createChunk(id, 'branch-arm', builder.componentName, NATIVE_FACTS && builder.texts != null);
			emitNodes(arm, [0], armBuilder, context, repeat);
			context.chunks.push(finishChunk(armBuilder));
			return id;
		});
		addAnchorSlot(builder, { kind: 'branch', branchSiteId, armTemplateIds }, path);
		builder.pieces.push('other');
		return 1;
	}

	if (node.type === 'JSXForExpression') {
		const binding = repeatItemBinding(node);
		const itemName = binding?.itemName ?? 'item';
		const collection = node.right as AnyNode | undefined;
		const key = node.key as AnyNode | undefined;
		const semanticRepeat = context.graph.keyedRepeats.find(
			(candidate) =>
				!context.usedRepeatIds.has(candidate.id) &&
				candidate.itemName === itemName &&
				candidate.collectionSource ===
					(collection ? expressionSource(collection, context.source) : '') &&
				candidate.keySource === (key ? expressionSource(key, context.source) : ''),
		);
		if (semanticRepeat) context.usedRepeatIds.add(semanticRepeat.id);
		const repeatId = semanticRepeat?.id ?? `markup-repeat:${node.start ?? 'unknown'}`;
		const rowTemplateId = `repeat:${repeatId}:row`;
		const rowBuilder = createChunk(rowTemplateId, 'repeat-row', builder.componentName, NATIVE_FACTS && builder.texts != null);
		const row: RowNames = { id: repeatId, itemName, aliases: binding?.aliases ?? [] };
		emitNodes(asNodes((node.body as AnyNode | undefined)?.body), [0], rowBuilder, context, row);
		context.chunks.push(finishChunk(rowBuilder));

		const emptyNodes = asNodes((node.empty as AnyNode | undefined)?.body);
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
		const tryNodes = asNodes((node.block as AnyNode | undefined)?.body);
		const pendingNodes = asNodes((node.pending as AnyNode | undefined)?.body);
		const catchNodes = asNodes(
			((node.handler as AnyNode | undefined)?.body as AnyNode | undefined)?.body,
		);
		const armTemplateIds: { try: string; pending?: string; catch?: string } = {
			try: emitAsyncArm('try', tryNodes, boundaryId, builder.componentName, context, repeat),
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

	if (node.type !== 'Element' && node.type !== 'JSXElement') return 0;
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
			},
			path,
		);
		return 1;
	}
	const hostNodeId = context.hostIds.get(node);
	if (hostNodeId) {
		const hostSpan = NATIVE_FACTS && context.nativeFacts ? sourceSpan(node, context.filename) : undefined;
		builder.hosts.push({
			hostNodeId,
			tagName,
			coordinate: { kind: 'child-index', path },
			...(hostSpan ? { sourceSpan: hostSpan } : {}),
		});
	}

	const componentScopeClass = context.styleScopeClass;
	if (!takesStyleScopeClass(tagName)) context.styleScopeClass = null;
	append(builder, `<${tagName}`);
	let classSeen = false;
	const elementAttributes = getElementAttributes(node);
	// The element an IDREF names carries the minted id. It is written before the
	// authored attributes so the pair is emitted from one record, never from an
	// author-visible string.
	const mintedIdHandle = mintedElementIdHandle(context, node, elementAttributes);
	if (mintedIdHandle) {
		append(builder, ' id="');
		addSlot(builder, {
			kind: 'attribute',
			name: 'id',
			coordinate: { kind: 'child-index', path },
			residue: { kind: 'element-handle-id', handleGraphNodeId: mintedIdHandle },
			alwaysPresent: true,
		});
		append(builder, '"');
	}
	const declaredAttributeNames = elementAttributes.flatMap((candidate) => {
		if (isSpreadAttribute(candidate)) return [];
		const name = getIdentifierName(candidate.name as AnyNode | undefined);
		return name ? [name] : [];
	});
	// In a scoped module a spread may carry a caller's class. HTML keeps only the
	// first of two class attributes, so the spread leaves `class` to one slot that
	// writes the scope class beside whatever the caller passed.
	const spreadCount = elementAttributes.filter(isSpreadAttribute).length;
	let spreadClassResidue: SemanticMarkupResidue | null = null;
	// A textarea ignores a value attribute: its text content is the value it shows.
	let textareaValue: AnyNode | null = null;
	const ownedGlobalEvents = globalEventOwnerValue(elementAttributes);
	if (ownedGlobalEvents)
		append(builder, ` ${PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE}="${ownedGlobalEvents}"`);
	for (const attribute of elementAttributes) {
		if (isSpreadAttribute(attribute)) {
			const expression = unwrapExpressionContainer(
				(attribute.argument ?? attribute.value) as AnyNode | undefined,
			);
			if (expression) {
				// A name the part took out of its own props can never be inside the
				// rest binding, so spreading `rest` must not write it. Any other
				// object is one the author built: it keeps every key it carries.
				const spreadsRestBinding =
					context.restName !== null && getIdentifierName(expression) === context.restName;
				const residue = expressionResidue(
					expression,
					context,
					repeat,
					builder.componentName,
				);
				const excludeNames = spreadsRestBinding
					? [...new Set([...declaredAttributeNames, ...context.destructuredNames])]
					: [...declaredAttributeNames];
				if (
					context.styleScopeClass &&
					spreadCount === 1 &&
					!declaredAttributeNames.includes('class')
				) {
					spreadClassResidue = memberResidue(residue, 'class');
					if (spreadClassResidue && !excludeNames.includes('class'))
						excludeNames.push('class');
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
				});
			}
			continue;
		}
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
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
			textareaValue = attribute;
			continue;
		}
		if (name === 'class') classSeen = true;
		const value = attribute.value as AnyNode | undefined;
		const expression = unwrapExpressionContainer(value);
		const styleCss = staticStyleObjectCss(name, expression, context);
		if (styleCss !== null) {
			if (styleCss !== '') append(builder, ` style="${escapeAttribute(styleCss)}"`);
			continue;
		}
		const literal = staticAttributeValue(name, value, expression);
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
	const tag = tagName.toLowerCase();
	if (tag === 'option' && !declaredAttributeNames.includes('selected'))
		emitSelectedOption(node, elementAttributes, path, builder, context, repeat);
	append(builder, '>');
	const enclosingSelectValue = context.selectValue;
	if (tag === 'select') context.selectValue = selectValue(elementAttributes, context, repeat, builder.componentName);
	if (textareaValue) emitTextareaValue(textareaValue, path, builder, context, repeat);
	else if (tagName === 'script') emitScriptBody(node, path, builder, context, repeat);
	else {
		const enclosingDetached = context.inDetachedContent;
		if (detachedContentMode(tag)) context.inDetachedContent = true;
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
		builder.pieces = siblings;
		if (repeat && nodes === 1 && builder.slots[slotCount]?.kind === 'text')
			(context.loneTextPaths[builder.id] ??= []).push([...path, 0]);
		context.inDetachedContent = enclosingDetached;
		const end = builder.statics[staticIndex]!.length;
		if (tag === 'noscript' && end > start && builder.statics.length - 1 === staticIndex)
			(builder.noscriptContents ??= []).push({ staticIndex, start, end });
	}
	context.selectValue = enclosingSelectValue;
	if (!VOID_TAG_NAMES.has(tagName.toLowerCase())) append(builder, `</${tagName}>`);
	builder.pieces.push('element');
	return 1;
}

function emitDetachedStyle(node: AnyNode, builder: ChunkBuilder): void {
	append(builder, '<style');
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
		const value = attribute.value as AnyNode | undefined;
		const literal = name ? staticAttributeValue(name, value, unwrapExpressionContainer(value)) : null;
		const text = name && literal ? attributeText(name, literal.value) : null;
		if (text !== null) append(builder, ` ${name}="${escapeAttribute(text)}"`);
	}
	append(builder, `>${rawElementText(node) ?? ''}</style>`);
}

function emitTextareaValue(
	attribute: AnyNode,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	const value = attribute.value as AnyNode | undefined;
	const expression = unwrapExpressionContainer(value);
	const literal = staticAttributeValue('value', value, expression);
	if (literal) {
		const text = attributeText('value', literal.value);
		if (text === null || text === '') return;
		append(builder, escapeHtml(text));
		if (NATIVE_FACTS)
			builder.texts?.push({ coordinate: { kind: 'child-index', path: [...path, 0] }, text });
		return;
	}
	if (!expression) return;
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
	| { readonly source: string; readonly repeatId: string | null; readonly readsRow: boolean }
);

function selectValue(
	attributes: ReadonlyArray<AnyNode>,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue | null {
	const attribute = attributes.find(
		(candidate) =>
			!isSpreadAttribute(candidate) &&
			getIdentifierName(candidate.name as AnyNode | undefined) === 'value',
	);
	if (!attribute) return null;
	const value = attribute.value as AnyNode | undefined;
	const expression = unwrapExpressionContainer(value);
	const literal = staticAttributeValue('value', value, expression);
	if (literal) {
		const text = attributeText('value', literal.value);
		return text === null ? null : literalValue(text, context);
	}
	return expression ? markupValue(expression, context, repeat, componentName) : null;
}

function markupValue(
	expression: AnyNode,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue {
	const residue = expressionResidue(expression, context, repeat, componentName);
	return {
		...(NATIVE_FACTS && context.nativeFacts
			? { native: nativeCollectors(context.nativeFacts).expression(expression as never) }
			: {}),
		source:
			residue.kind === 'authored-expression'
				? residue.source
				: expressionSource(expression, context.source),
		repeatId: repeat?.id ?? null,
		readsRow: residue.kind !== 'graph-read',
	};
}

// HTML names an option by its value attribute, else by its text with whitespace stripped and collapsed.
function optionValue(
	node: AnyNode,
	attributes: ReadonlyArray<AnyNode>,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
): MarkupValue | null {
	if (attributes.some(isSpreadAttribute)) return null;
	if (attributes.some((candidate) => getIdentifierName(candidate.name as AnyNode | undefined) === 'value'))
		return selectValue(attributes, context, repeat, componentName);
	const children = asNodes(node.children).filter((child) => !isIgnorableStaticTextNode(child));
	const texts = children.map((child) =>
		isStaticTextNode(child) ? staticTextValue(child) : literalContainerText(child),
	);
	if (texts.every((text) => text !== null))
		return literalValue(texts.join('').replace(/[\t\n\f\r ]+/g, ' ').trim(), context);
	const [only] = children;
	const expression =
		children.length === 1 && only
			? only.type === 'JSXExpressionContainer'
				? (only.expression as AnyNode | undefined)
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

function emitSelectedOption(
	node: AnyNode,
	attributes: ReadonlyArray<AnyNode>,
	path: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): void {
	const select = context.selectValue;
	if (select === null) return;
	// A value read off a row only answers inside that row.
	if ('source' in select && select.readsRow && select.repeatId !== (repeat?.id ?? null)) return;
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
		selectedOption: true,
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

// The parser hands a script body over as raw JSXText, braces and all: literal
// runs go out verbatim (escaping would corrupt the JS), each `{...}` run interpolates.
function emitScriptBody(
	node: AnyNode,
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

function scriptBodySpan(node: AnyNode): { readonly start: number; readonly end: number } | null {
	const children = asNodes(node.children);
	const start = children[0]?.start;
	const end = children[children.length - 1]?.end;
	return typeof start === 'number' && typeof end === 'number' ? { start, end } : null;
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
	node: AnyNode,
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
 * The handle whose minted id this element must carry, because at least one
 * IDREF position named it. An authored id on the same element would emit two id
 * attributes, so that is refused rather than silently resolved.
 */
function mintedElementIdHandle(
	context: CollectionContext,
	node: AnyNode,
	attributes: ReadonlyArray<AnyNode>,
): string | undefined {
	const hostNodeId = context.hostIds.get(node);
	if (!hostNodeId) return undefined;
	const idref = context.graph.elementHandleIdrefs.find(
		(candidate) => candidate.boundHostNodeId === hostNodeId,
	);
	if (!idref) return undefined;
	const authoredId = attributes.find(
		(attribute) =>
			!isSpreadAttribute(attribute) &&
			getIdentifierName(attribute.name as AnyNode | undefined) === 'id',
	);
	if (authoredId) {
		context.graph.diagnostics.push(
			idrefElementHandleIdConflictDiagnostic({
				handleName: idref.handleName,
				span: sourceSpan(authoredId, context.filename),
			}),
		);
		return undefined;
	}
	return idref.handleGraphNodeId;
}

function directClassMatch(
	expression: AnyNode,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string },
	componentName: string,
	styleScopeClass: string | null,
) {
	if (expression.type !== 'ConditionalExpression') return undefined;
	const test = expression.test as AnyNode | undefined;
	if (test?.type !== 'BinaryExpression' || (test.operator !== '===' && test.operator !== '==')) {
		return undefined;
	}
	const left = expressionResidue(test.left as AnyNode, context, repeat, componentName);
	const right = expressionResidue(test.right as AnyNode, context, repeat, componentName);
	const graph = left.kind === 'graph-read' ? left : right.kind === 'graph-read' ? right : null;
	const item = left.kind === 'repeat-item' ? left : right.kind === 'repeat-item' ? right : null;
	const consequent = expression.consequent as AnyNode | undefined;
	const alternate = expression.alternate as AnyNode | undefined;
	if (
		!graph ||
		!item ||
		consequent?.type !== 'Literal' ||
		typeof consequent.value !== 'string' ||
		alternate?.type !== 'Literal' ||
		typeof alternate.value !== 'string'
	)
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
	node: AnyNode,
	tagExpression: AnyNode,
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
	const declaredAttributeNames = elementAttributes.flatMap((candidate) => {
		if (isSpreadAttribute(candidate)) return [];
		const name = getIdentifierName(candidate.name as AnyNode | undefined);
		return name ? [name] : [];
	});
	for (const attribute of elementAttributes) {
		if (isSpreadAttribute(attribute)) {
			const expression = unwrapExpressionContainer(
				(attribute.argument ?? attribute.value) as AnyNode | undefined,
			);
			if (expression) {
				// The static-host rule: the rest binding can never hold what the signature took out of it.
				const spreadsRestBinding =
					context.restName !== null && getIdentifierName(expression) === context.restName;
				attributeSlots.push({
					kind: 'spread',
					residue: expressionResidue(expression, context, repeat, builder.componentName),
					excludeNames: spreadsRestBinding
						? [...new Set([...declaredAttributeNames, ...context.destructuredNames])]
						: [...declaredAttributeNames],
				});
			}
			continue;
		}
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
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
		const idrefHandles = elementHandleIdrefTarget(context, node, name);
		if (idrefHandles) {
			attributeSlots.push({
				kind: 'attribute',
				name,
				residue: elementHandleIdrefResidue(idrefHandles),
			});
			continue;
		}
		const value = attribute.value as AnyNode | undefined;
		const expression = unwrapExpressionContainer(value);
		const styleCss = staticStyleObjectCss(name, expression, context);
		if (styleCss !== null) {
			if (styleCss !== '') staticAttributes[name] = styleCss;
			continue;
		}
		const literal = staticAttributeValue(name, value, expression);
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
	const mintedIdHandle = mintedElementIdHandle(context, node, elementAttributes);
	if (mintedIdHandle) {
		attributeSlots.push({
			kind: 'attribute',
			name: 'id',
			residue: { kind: 'element-handle-id', handleGraphNodeId: mintedIdHandle },
		});
	}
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
	emitNodes(asNodes(node.children), [0], childBuilder, context, repeat);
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
				? { nativeTag: nativeCollectors(context.nativeFacts).expression(tagExpression as never) }
				: {}),
			staticAttributes,
			attributeSlots,
			childChunkId,
		},
		path,
	);
}

function emitNodes(
	nodes: ReadonlyArray<AnyNode>,
	startPath: ReadonlyArray<number>,
	builder: ChunkBuilder,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
): number {
	const prefix = startPath.slice(0, -1);
	const startIndex = startPath[startPath.length - 1] ?? 0;
	let childIndex = startIndex;
	let previous: AnyNode | null = null;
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
		previous = node;
		childIndex += emitNode(node, [...prefix, childIndex], builder, context, repeat);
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

function isPlainElseSpelling(previous: AnyNode | null, node: AnyNode): boolean {
	if (!previous || previous.type !== 'JSXIfExpression') return false;
	return isStaticTextNode(node) && PLAIN_ELSE_TEXT.test(staticTextValue(node).trim());
}

function isPendingAfterCatch(previous: AnyNode | null, node: AnyNode): boolean {
	if (!previous || previous.type !== 'JSXTryExpression' || !previous.handler) return false;
	return isStaticTextNode(node) && staticTextValue(node).trim() === '@pending';
}

// A `@catch` not attached to an @try parses as this text, and its block as the expression after it.
const CATCH_AS_TEXT = /^@catch(?:\s*\([^)]*\))?$/;

function isCatchWithoutTry(node: AnyNode, next: AnyNode | undefined): boolean {
	return (
		next?.type === 'JSXExpressionContainer' &&
		isStaticTextNode(node) &&
		CATCH_AS_TEXT.test(staticTextValue(node).trim())
	);
}

function emitAsyncArm(
	name: 'try' | 'pending' | 'catch',
	nodes: ReadonlyArray<AnyNode>,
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
	expression: AnyNode,
	context: CollectionContext,
	repeat: { readonly id: string; readonly itemName: string } | null,
	componentName: string,
	attributeName?: string,
): SemanticMarkupResidue {
	const source = expressionSource(expression, context.source);
	const residue = sourceResidue(
		source,
		sourceSpan(expression, context.filename),
		context,
		repeat,
		componentName,
		attributeName === 'style' &&
			(expression.type === 'ObjectExpression' || expression.type === 'Identifier'),
		memberReadPath(expression) ?? source,
	);
	if (residue.kind !== 'authored-expression' || residue.source !== source) return residue;
	// No computed stands behind it, so the render writes the object's CSS text itself.
	const styleSource =
		attributeName === 'style' ? styleObjectCssSource(expression, context) : null;
	if (styleSource !== null) return { kind: 'authored-expression', source: styleSource };
	const inlined = context.nestedLocalSource?.(expression);
	return inlined ? { kind: 'authored-expression', source: inlined } : residue;
}

function sourceResidue(
	source: string,
	span: SourceSpan | undefined,
	context: CollectionContext,
	repeat: RowNames | { readonly id: string; readonly itemName: string } | null,
	componentName: string,
	loweredStyle = false,
	memberPath = source,
): SemanticMarkupResidue {
	if (repeat && (source === repeat.itemName || source.startsWith(`${repeat.itemName}.`))) {
		const path =
			source === repeat.itemName ? [] : source.slice(repeat.itemName.length + 1).split('.');
		if (path.every((part) => /^[A-Za-z_$][\w$]*$/.test(part))) {
			return { kind: 'repeat-item', repeatId: repeat.id, path };
		}
	}
	const aliased = repeat && 'aliases' in repeat ? aliasedItemPath(repeat.aliases, source) : null;
	if (repeat && aliased && aliased.every((part) => /^[\w$]+$/.test(part)))
		return { kind: 'repeat-item', repeatId: repeat.id, path: aliased };
	const resolved = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(memberPath)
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
			new RegExp(`(^|[^\\w$.])${instance.localName}(?![\\w$])`).test(source),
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
	component: AnyNode,
	filename: string,
	moduleId: string,
): string | null {
	const root = componentMarkupRoot(component);
	if (!root) return null;
	return collectStyleScopes(root, filename, moduleId).styleScopes[0]?.scopeId ?? null;
}

function isPublicRoot(node: AnyNode): boolean {
	if (node.type === 'Element' || node.type === 'JSXElement') return true;
	if (node.type !== 'Fragment' && node.type !== 'JSXFragment') return false;
	const children = asNodes(node.children).filter((child) => !isIgnorableStaticTextNode(child));
	return (
		children.length > 0 &&
		children.every(
			(child) =>
				isConstantTextNode(child) ||
				child.type === 'JSXIfExpression' ||
				child.type === 'JSXSwitchExpression' ||
				child.type === 'JSXForExpression' ||
				child.type === 'JSXTryExpression' ||
				child.type === 'JSXStyleElement' ||
				((child.type === 'Element' || child.type === 'JSXElement') &&
					!getDynamicTagExpression(child)),
		)
	);
}

function isPublicComponentBody(component: AnyNode, root: AnyNode): boolean {
	const body = component.body as AnyNode | undefined;
	if (!body) return false;
	const templateReturns: AnyNode[] = [];
	const allReturns: AnyNode[] = [];
	const visit = (node: AnyNode): void => {
		if (node !== body && isFunctionNode(node)) return;
		if (node.type === 'ReturnStatement') {
			allReturns.push(node);
			const argument = node.argument as AnyNode | undefined;
			if (argument && isPublicRoot(argument)) templateReturns.push(node);
			return;
		}
		for (const child of childNodes(node)) visit(child);
	};
	visit(body);
	if (templateReturns.length > 1) return false;
	if (
		allReturns.some((statement) => {
			const argument = statement.argument as AnyNode | undefined;
			return argument !== root && !isEmptyGuardReturn(argument);
		})
	)
		return false;

	for (const statement of childNodes(body)) {
		if (statement.type !== 'VariableDeclaration') continue;
		const declarations = asNodes(statement.declarations);
		if (declarations.length === 1) continue;
		if (
			declarations.some((declaration) => {
				const init = declaration.init as AnyNode | undefined;
				const callee =
					init?.type === 'CallExpression'
						? getIdentifierName(init.callee as AnyNode | undefined)
						: null;
				return callee ? publicFrameworkCalls.has(callee) : false;
			})
		)
			return false;
	}
	return true;
}

const publicFrameworkCalls = new Set(['state', 'computed', 'element', 'handler']);

function isEmptyGuardReturn(node: AnyNode | undefined): boolean {
	return (
		!node ||
		(node.type === 'Literal' && node.value === null) ||
		node.type === 'NullLiteral' ||
		(node.type === 'Identifier' && node.name === 'undefined')
	);
}

function isFunctionNode(node: AnyNode): boolean {
	return (
		node.type === 'FunctionDeclaration' ||
		node.type === 'FunctionExpression' ||
		node.type === 'ArrowFunctionExpression'
	);
}

function branchArms(node: AnyNode): AnyNode[][] {
	if (node.type === 'JSXIfExpression') return ifChainOf(node).arms.map(armStatements);
	return asNodes(node.cases).map((switchCase) => asNodes(switchCase.consequent));
}

// A literal-only style object owes the browser nothing: its CSS text is known
// while compiling, so it belongs in the statics rather than in a slot. A
// same-file const reference resolves through the same resolver the semantic
// pass used, so both passes agree on what the attribute lowers to.
function staticStyleObjectCss(
	name: string,
	expression: AnyNode | undefined,
	context: CollectionContext,
): string | null {
	if (name !== 'style' || !expression) return null;
	let objectNode = expression;
	if (expression.type === 'Identifier') {
		const identifier = getIdentifierName(expression);
		const resolved = identifier
			? markupStyleConstResolver(context).resolveObject(identifier, expression.start ?? 0)
			: null;
		if (!resolved?.object) return null;
		objectNode = resolved.object;
	} else if (expression.type !== 'ObjectExpression') {
		return null;
	}
	const lowering = lowerStyleObject(objectNode, context.source, {
		resolver: markupStyleConstResolver(context),
		usagePos: expression.start ?? 0,
		referenced: objectNode !== expression,
	});
	return lowering?.kind === 'static' ? lowering.css : null;
}

function styleObjectCssSource(expression: AnyNode, context: CollectionContext): string | null {
	const objectNode =
		expression.type === 'Identifier'
			? markupStyleConstResolver(context).resolveObject(
					getIdentifierName(expression) ?? '',
					expression.start ?? 0,
				)?.object
			: expression;
	if (objectNode?.type !== 'ObjectExpression') return null;
	const lowering = lowerStyleObject(objectNode, context.source, {
		resolver: markupStyleConstResolver(context),
		usagePos: expression.start ?? 0,
		referenced: objectNode !== expression,
		valueSource: (value) => context.nestedLocalSource?.(value) ?? null,
	});
	return lowering?.kind === 'dynamic' ? lowering.expressionSource : null;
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
	value: AnyNode | undefined,
	expression: AnyNode | undefined,
): { readonly value: unknown } | null {
	if (!value) return { value: ENUMERATED_BOOLEAN_ATTRIBUTE.test(name) ? true : '' };
	if (value.type === 'Literal' && typeof value.value !== 'object') return { value: value.value };
	if (expression?.type === 'Literal' && typeof expression.value !== 'object') {
		return { value: expression.value };
	}
	return null;
}

// Both arms of a literal conditional are strings, so the attribute is present
// whichever one wins and its name can stay in the statics.
function isAlwaysPresentValue(expression: AnyNode): boolean {
	if (expression.type !== 'ConditionalExpression') return false;
	return [expression.consequent, expression.alternate].every((arm) => {
		const node = arm as AnyNode | undefined;
		return (
			node?.type === 'Literal' &&
			(typeof node.value === 'string' || typeof node.value === 'number')
		);
	});
}

// The document and window records this element owns, as the owner attribute writes them.
function globalEventOwnerValue(attributes: ReadonlyArray<AnyNode>): string {
	const names = new Set<string>();
	for (const attribute of attributes) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
		if (name && globalEventAttribute(name)) names.add(normalizeEventName(name));
	}
	return [...names].join(' ');
}
