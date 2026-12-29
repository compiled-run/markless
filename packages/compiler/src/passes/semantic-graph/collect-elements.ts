import type { JSXIfExpression } from '@markless/yuku';
import type {
	JSXAttribute,
	JSXAttributeItem,
	JSXElement,
	JSXExpressionContainer,
	JSXFragment,
	JSXSpreadAttribute,
	Node,
	ObjectExpression,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { shortHash } from '../../artifact-helpers/short-hash.ts';
import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
	PROTOCOL_VISIBLE_EVENT_NAME,
} from '@markless/serializer';
import { PROTOCOL_PASSIVE_GLOBAL_EVENT_TYPES } from '@markless/serializer/protocol-global-events';
import {
	globalEventAttribute,
	isEventAttribute,
	isGlobalEventType,
	normalizeEventName,
} from '../../ast/events.ts';
import { declaredValue } from './shared-ast.ts';
import {
	asNodes,
	getIdentifierName,
	isFunctionExpressionNode,
	isFunctionNode,
	propertyKey,
	unwrapTypeAssertion,
	walkNode,
	type FunctionNode,
	staticKey,
} from '../../ast/nodes.ts';
import { eventFieldReadsField, reachedFunctionSpans } from './event-field-reads.ts';
import { textareaHole } from './collect-markup.ts';
import { splitStaticGraphPath } from '../../artifact-helpers/graph-paths.ts';
import { handlerMayReturnPromise } from './handler-returns-promise.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { NAME } from '../../artifact-helpers/names.ts';
import {
	attributeName,
	getElementAttributes,
	limitsBeforeValue,
	getDynamicTagExpression,
	getElementTagName,
	isHostTagName,
	isIgnorableJsxTextNode,
	isSpreadAttribute,
	literalContainerText,
	staticTextValue,
	trimmedStaticTextValue,
	tsrxNode,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import type {
	SemanticBehavior,
	SemanticComponentEdge,
	SemanticComponentPropBinding,
	SemanticElementHandleBinding,
	ElementHandleAbsence,
	SemanticEvent,
	SemanticGraphArtifact,
	SemanticGraphDiagnostic,
	SemanticGraphBinding,
	SemanticSyncPolicy,
	SemanticSyncPolicyBranch,
	SemanticTemplateBindingTarget,
	SemanticTemplateRead,
	SourceSpan,
} from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	templateReadPath,
} from '../../artifact-helpers/graph-paths.ts';
import { isProjectedChildren } from '../../ast/projected-children.ts';
import { holdsMarkup, placeTextRun } from '../../ast/root-text.ts';
import { collectAttachDefaultStart } from './attach-start.ts';
import { collectComponentEdge, receivedHandlerRelay } from './collect-components.ts';
import { moduleHandlerCall, namedHandler } from './named-handler.ts';
import {
	detachedContentMode,
	isDeclarativeShadowRoot,
	isDetachedChild,
	refuseDynamicDetachedContent,
} from './detached-content.ts';
import { constantPropValue } from './constant-props.ts';
import { placedShowsBareChildren, placedTextEdges, type TextEdges } from './text-edges.ts';
import { overlayLiteralValue } from './overlay-attribute.ts';
import {
	collectCompositeTemplateExpression,
	collectLiteralTemplateExpression,
	type CompositeReadOptions,
	isCompositeTemplateExpression,
	isDottedPath,
	memberReadPath,
	joinReadSources,
	liftArmModuleValue,
	mintTemplateExpressionComputed,
	freeReadSources,
	type GraphReadScope,
	pureCompositeReadSources,
	readsUnroutedGraphCell,
} from './composite-reads.ts';
import {
	collectExpressionReads,
	expressionGlobalNames,
	expressionReadNames,
	resolvedSymbolAt,
} from './collect-expressions.ts';
import { collectRowLocalReads } from './row-local-reads.ts';
import { catchErrorScope, computedReads, type CaughtErrorPart } from './catch-error-cell.ts';
import { takesStyleScopeClass } from '../public-render/style-scopes.ts';
import {
	extractSyncPolicy,
	firstDetachedSyncPolicyReference,
	hasSyncEventPolicyCandidate,
	secondSyncPolicyCancelDiagnostic,
	uncoveredSyncPolicyCall,
	unextractableSyncPolicyDiagnostic,
} from './collect-sync-policy.ts';
import {
	globalEventInRowDiagnostic,
	globalEventPassivePreventDiagnostic,
	globalEventUnknownDiagnostic,
	attachHostElementRequiredDiagnostic,
	attributeObjectValueDiagnostic,
	duplicateAttributeDiagnostic,
	duplicateElementHandleDiagnostic,
	elementHandleMaybeAbsentDiagnostic,
	type ElementHandleMaybeAbsentReason,
	elementHandleRequiredDiagnostic,
	elementHandleDeriveReadDiagnostic,
	elementHandlePropUnresolvedDiagnostic,
	elementHandlePropUnsupportedDiagnostic,
	elementHandleRenderReadDiagnostic,
	eventSpreadUnsupportedDiagnostic,
	overlayHostElementRequiredDiagnostic,
	overlayValueUnsupportedDiagnostic,
	spreadStaticSnapshotDiagnostic,
	styleObjectUnsupportedDiagnostic,
	unsupportedRowElementHandleDiagnostic,
	unboundElementHandleDiagnostic,
	compositeIdrefElementHandleDiagnostic,
	rowOwnedIdrefElementHandleDiagnostic,
	pluralIdrefElementHandleDiagnostic,
	widgetRootIdrefElementHandleDiagnostic,
	unboundIdrefElementHandleDiagnostic,
	cssAnchorAttributeDiagnostic,
	templateExpressionUnsupportedDiagnostic,
	textUnplacedDiagnostic,
	rawTextFixedPartDiagnostic,
	handlerReadsRenderLocalDiagnostic,
	stateClassMethodUnboundDiagnostic,
	rowBehaviorInputUnsupportedDiagnostic,
} from './diagnostics.ts';
import { readsRowItem, rowItemRead } from './row-item-read.ts';
import type { ChildrenAlwaysFacts } from './children-always.ts';
import { stateClassValueAt } from './state-class-instance.ts';
import { acceptsIdrefList, isCssAnchorAttribute, isIdrefAttribute } from './idref-attributes.ts';
import { resolveSharedInstanceGraphPath } from './collect-shared.ts';
import {
	catchResetUses,
	collectDefinitionReads,
	factoryHandlerSource,
	inlineHandlerRenderLocals,
	inlineRenderLocals,
	liftRenderLocalComposite,
	liftArmShownValue,
	namesBodyFunction,
	holdsMarkupOrWrite,
	readsGraphRoot,
	writesOutside,
} from './render-local-inline.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { statementFreeNames } from '../capture-semantics.ts';
import { isDomPropertyBinding } from '../dom-properties.ts';
import { readsShadowingRowItem, repeatRowBindsName } from './collect-repeat.ts';
import {
	createStyleConstResolver,
	lowerStyleObject,
	type StyleConstResolver,
	type StyleObjectLowering,
} from './style-object.ts';
import type {
	MutableSemanticGraphArtifact,
	PendingElementHandleIdref,
	SemanticGraphWalk,
	WalkState,
} from './types.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';

/**
 * What every template position - attribute value, conditional class test, text -
 * counts as part of a read.
 *
 * `unaryOperators` is on: `ui-tall={!board.wide}` rendered once and never moved,
 * because the gate listed conditionals, binaries, logicals and template literals
 * and left the unary out, so the read resolved to no graph node and the update
 * record was dropped. The reads under the operator are already decomposed exactly
 * as `board.wide === false` decomposes them.
 *
 * `methodCalls` is on, and the byte measurement its old refusal owed is in
 * goals/headless-components/notes/U721-method-call-template-reads.md: a read
 * spelled with a call rendered once and never moved, because no computed was
 * minted, so no update record was emitted and nothing subscribed the write.
 * A newly reactive call costs about 1.4 kB raw and 100 B gzip, pinned in
 * test/emit-byte-equality/template-method-call-bytes.test.ts.
 */
const TEMPLATE_READ_OPTIONS: CompositeReadOptions = {
	methodCalls: true,
	unaryOperators: true,
	throughTypeAssertions: true,
	literalBranches: true,
	arrowArguments: true,
	workedOutMembers: true,
};
const BEHAVIOR_INPUT_READ_OPTIONS: CompositeReadOptions = {
	...TEMPLATE_READ_OPTIONS,
	readsIntoProps: true,
};

export function collectElement(node: JSXElement, state: WalkState, walk: SemanticGraphWalk): void {
	const tagName = getElementTagName(node);
	if (tagName && isDeclarativeShadowRoot(node, tagName)) {
		refuseDynamicDetachedContent(node, tagName, state);
		return;
	}
	const componentEdgeId = collectComponentEdge(node, state, walk);
	if (componentEdgeId) routeProjectedText(node, componentEdgeId, state);

	const previousHost = state.currentHostNodeId;
	// Dynamic <{expr}> elements are host elements whose tag is only known at
	// render time; '*' marks that in host records and planned locators.
	const isHostElement = tagName ? isHostTagName(tagName) : !!getDynamicTagExpression(node);
	let hostNodeId = previousHost;

	if (isHostElement) {
		hostNodeId = `h${state.nextHostId++}`;
		state.hostIds.set(node, hostNodeId);
		const hostSpan = NATIVE_FACTS && state.nativeFacts ? sourceSpan(node, state.filename) : undefined;
		const inputType = tagName === 'input' ? writtenInputType(node) : 'text';
		state.graph.hostNodes.push({
			id: hostNodeId,
			tagName: tagName ?? '*',
			...(inputType === 'text' ? {} : { inputType }),
			...(tagName === 'input' && isWrittenReadonly(node) ? { inputReadonly: true as const } : {}),
			...(hostSpan ? { sourceSpan: hostSpan } : {}),
			...(state.currentAsyncBoundaryId
				? {
						asyncBoundaryId: state.currentAsyncBoundaryId,
						asyncBoundaryArm: state.currentAsyncBoundaryArm ?? 0,
					}
				: {}),
		});
		if (previousHost) state.hostParents.set(hostNodeId, previousHost);
		state.currentHostNodeId = hostNodeId;
	}

	collectDuplicateAttributeDiagnostics(node, state, tagName, isHostElement);
	if (isHostElement && hostNodeId) collectAuthoredAriaMarks(node, tagName, hostNodeId, state);
	const formSpan = tagName === 'form' ? sourceSpan(node, state.filename) : undefined;
	const methods = tagName === 'form' && hostNodeId ? formMethods(node) : undefined;
	if (methods && hostNodeId)
		state.forms.push({
			hostNodeId,
			...methods,
			...(state.currentCatchBoundaryId ? { catchBoundaryId: state.currentCatchBoundaryId } : {}),
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			...(formSpan ? { sourceSpan: formSpan } : {}),
			...(formLeavesByDesign(node) ? { leavesByDesign: true as const } : {}),
		});
	if (isHostElement && hostNodeId && hasWrittenAttribute(node, 'formmethod'))
		state.formMethodHosts.push(hostNodeId);
	if (isHostElement && hostNodeId && resetLeavesValue(node, tagName)) state.resetLeavesValueHosts.push(hostNodeId);
	const componentScopeClass = state.currentStyleScopeClass;
	if (tagName && !takesStyleScopeClass(tagName)) state.currentStyleScopeClass = null;
	for (const attribute of limitsBeforeValue(getElementAttributes(node), attributeName)) {
		collectAttribute(
			attribute,
			state,
			walk,
			isHostElement ? hostNodeId : null,
			tagName,
			isHostElement,
		);
	}
	state.currentStyleScopeClass = componentScopeClass;

	if (hostNodeId && tagName?.toLowerCase() === 'textarea' && writesItsText(node, hostNodeId, state))
		state.valueTextareas.add(node);
	if (isHostElement) {
		joinHostText(node, state);
		if (hostNodeId) collectAttachDefaultStart(node,hostNodeId, state);
	}
	const previousTextTarget = state.currentTextTarget;
	const previousProjectionScope = state.currentProjectionScope;
	if (componentEdgeId) {
		placeProjectedTextBeside(node, state);
		state.currentProjectionScope = {
			componentEdgeId,
			hostNodeId: previousHost,
			armScope: state.currentArmScope,
			asyncBoundaryId: state.currentAsyncBoundaryId,
		};
	}
	const firstRead = state.graph.templateReads.length;
	const detached = isHostElement && tagName ? detachedContentMode(tagName) : null;
	const blocks = componentEdgeId ? passedTextBlocks(node, state) : null;
	for (const child of blocks ?? node.children.flatMap(withoutFragments)) {
		if (detached && isDetachedChild(detached, child)) {
			refuseDynamicDetachedContent(child, tagName!, state);
			continue;
		}
		state.currentTextTarget =
			isHostElement && isTemplateExpressionChild(child)
				? state.valueTextareas.has(node)
					? { kind: 'property', name: 'value' }
					: childrenInRawText(node, child, textExpressionTarget(node, child, state))
				: null;
		if (isHostElement && child.type === 'JSXTryExpression') placeAsyncBoundary(node, child, state);
		walk(child, state);
	}
	if (componentEdgeId || isHostElement) hostTextBesideElement(firstRead, state);
	state.currentProjectionScope = previousProjectionScope;
	state.currentTextTarget = previousTextTarget;

	state.currentHostNodeId = previousHost;
}

// A flipped arm rebuilds from graph reads alone, so even a props-only expression in it needs a node to read.
function armRebuildsFromGraph(state: WalkState): boolean {
	return !!state.currentArmScope && state.currentKeyedRepeatScopeIds.length === 0;
}

function liftTemplateExpression(
	expression: Node,
	state: WalkState,
): { readonly graphNodeId: string; readonly splicedSource?: string } | null {
	return (
		collectCompositeTemplateExpression(expression, state, TEMPLATE_READ_OPTIONS) ??
		liftArmModuleValue(expression, state) ??
		liftArmShownValue(expression, state) ??
		liftRenderLocalComposite(expression, state, TEMPLATE_READ_OPTIONS)
	);
}

function rowScope(state: WalkState): { readonly keyedRepeatId?: string } {
	const id = state.currentKeyedRepeatScopeIds.at(-1);
	return id ? { keyedRepeatId: id } : {};
}

export function collectTemplateExpression(expression: Node | undefined, state: WalkState): void {
	if (!expression) return;
	// Children of a component that is itself the root have no element around them here; the child brings it.
	const childrenOfRoot =
		!!state.currentProjectionScope &&
		!state.currentProjectionScope.hostNodeId &&
		!(state.currentArmScope && !state.currentArmScope.hostNodeId);
	// Text straight in a block at the root of a component is drawn again with the block, which its own comments place.
	const inRootArm = !!state.currentArmScope && !state.currentArmScope.hostNodeId;
	if (!state.currentHostNodeId && !childrenOfRoot && !inRootArm) return;
	if (readsShadowingRowItem(expression, state)) {
		collectRowLocalReads(expression, state);
		return;
	}
	const joined = state.joinedTexts.get(expression);
	if (joined === null) return;
	const composite = joined ?? liftTemplateExpression(expression, state);

	if (!composite && refuseUnroutedExpression(expression, 'This text', state)) return;
	collectRowLocalReads(expression, state);
	const content = state.currentProjectionScope;
	const inContent = !!content && content.hostNodeId === state.currentHostNodeId;
	const armScoped =
		!!state.currentArmScope &&
		state.currentArmScope.hostNodeId === state.currentHostNodeId &&
		!(inContent && content.armScope === state.currentArmScope);
	const armText = asyncArmTextTargets.get(expression);
	const asyncArmScoped =
		!armScoped &&
		!armText &&
		!!state.currentAsyncBoundaryId &&
		!!state.currentHostNodeId &&
		state.currentAsyncArmHostNodeId === state.currentHostNodeId &&
		!(inContent && content.asyncBoundaryId === state.currentAsyncBoundaryId);
	const projected = !armScoped && !asyncArmScoped && inContent;

	const read: SemanticTemplateRead = {
		...rowScope(state),
		hostNodeId: state.currentHostNodeId ?? '',
		...(joined ? { source: joined.source } : templateReadSource(composite, expression, state)),
		...(NATIVE_FACTS ? expressionField(joined ? undefined : expression, state) : {}),
		...(joined?.armHoles.length ? { armHoles: joined.armHoles } : {}),
		sourceSpan: sourceSpan(expression, state.filename),
		target: armText?.target ?? state.currentTextTarget ?? { kind: 'text' },
		asyncBoundaryId: state.currentAsyncBoundaryId ?? undefined,
		...(armText?.mark ? { asyncArmMark: armText.mark } : {}),
		...(armScoped ? { armScopeBranchSiteId: state.currentArmScope!.branchSiteId } : {}),
		...(asyncArmScoped ? { armScopeBoundaryId: state.currentAsyncBoundaryId! } : {}),
		...(projected
			? { projectedComponentEdgeId: state.currentProjectionScope!.componentEdgeId }
			: {}),
		computedGraphNodeId: composite?.graphNodeId,
		...(composite ? {} : rowAsyncGateReads(expression, state)),
		...unroutedReadNames(expression, composite, state),
		componentName: state.currentComponentName ?? undefined,
	};
	state.graph.templateReads.push(read);
	const beside = armScoped || asyncArmScoped ? undefined : textBesideElement.get(expression);
	if (beside) besideReads.set(read, beside);
}

function rowAsyncGateReads(
	expression: Node,
	state: WalkState,
): Pick<SemanticTemplateRead, 'asyncGateReads'> {
	if (!state.currentAsyncBoundaryId || state.currentKeyedRepeatScopeIds.length === 0) return {};
	const bindings = graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined);
	const aliases = semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined);
	const reads = new Map<string, string>();
	for (const source of freeReadSources(expression, state, true)) {
		if (repeatRowBindsName(source, state)) continue;
		const binding = resolveGraphPath(source, bindings, aliases)?.binding;
		if (binding?.kind === 'computed' && binding.asyncCapable === true)
			reads.set(binding.id, binding.name);
	}
	return reads.size === 0
		? {}
		: {
				asyncGateReads: [...reads].map(([graphNodeId, source]) => ({ source, graphNodeId })),
			};
}

// What a read with no route names, so state lowering can say which binding it leaves stale.
function unroutedReadNames(
	expression: Node,
	composite: { readonly graphNodeId: string } | null | undefined,
	state: WalkState,
): Pick<SemanticTemplateRead, 'readNames' | 'globalReadNames'> {
	if (composite) return {};
	const unwrapped =
		expression.type === 'ChainExpression' ? (expression.expression) : expression;
	if (isDottedPath(unwrapped)) return {};
	const names = expressionReadNames(expression, state);
	if (names.length === 0) return {};
	const globals = expressionGlobalNames(expression, state);
	return {
		readNames: names,
		...(globals.length > 0 ? { globalReadNames: globals } : {}),
	};
}

function templateReadSource(
	composite: { readonly graphNodeId: string; readonly splicedSource?: string } | null,
	expression: Node,
	state: WalkState,
): { readonly source: string; readonly authoredSource?: string; readonly pathSource?: string } {
	const authored = expressionSource(expression, state.source);
	if (composite?.splicedSource) return { source: composite.splicedSource, authoredSource: authored };
	const path = composite ? null : memberReadPath(expression);
	return path && path !== authored ? { source: authored, pathSource: path } : { source: authored };
}

/**
 * The text inside a textarea is its first value, and nothing follows it once someone types. A textarea whose own handler
 * writes the state that text shows is that state's field, so its value follows.
 */
function writesItsText(host: JSXElement, hostNodeId: string, state: WalkState): boolean {
	const hole = NATIVE_FACTS && state.nativeFacts ? null : textareaHole(host);
	if (!hole) return false;
	const semantic = state.semantic();
	const spans = state.graph.events.flatMap((event) =>
		event.hostNodeId === hostNodeId && event.handlerSpan ? reachedFunctionSpans(semantic, event.handlerSpan) : [],
	);
	const within = (at: number, span: { readonly start: number; readonly end: number }) => at >= span.start && at < span.end;
	const written = state.graph.stateWrites.flatMap(({ target, targetSpan }) => {
		if (!targetSpan || !spans.some((span) => within(targetSpan.start, span))) return [];
		const binding = semantic.references.find(({ node }) => within(node.start, targetSpan))?.binding;
		return binding ? [{ binding, path: splitStaticGraphPath(target).slice(1) }] : [];
	});
	return semantic.references.some(({ node, binding }) => {
		if (!within(node.start, hole)) return false;
		const path: string[] = [];
		for (let at: Node | null = node, parent = semantic.parentOf(node); parent?.type === 'MemberExpression' && parent.object === at; parent = semantic.parentOf(at)) {
			const key = staticKey(parent.property, parent.computed);
			if (key === null) break;
			path.push(key);
			at = parent;
		}
		return written.some((write) => write.binding === binding && write.path.every((name, at) => (path[at] ?? name) === name));
	});
}

// A text write replaces the host's whole text, so several interpolations update as one joined derive.
function joinHostText(host: JSXElement, state: WalkState): void {
	const children = hostChildren(host, state);
	const shapes = children.map(hostChildShape);
	if (shapes.some((shape) => shape === 'node' || shape === 'dynamic')) {
		for (const run of textRuns(shapes))
			if (
				run.holes > 1 &&
				(state.currentKeyedRepeatScopeIds.length === 0 ||
					runPosition(shapes, run) !== null ||
					elementBeside(children, shapes, run))
			)
				joinTextParts(
					children
						.slice(run.start, run.end)
						.filter((_, at) => shapes[run.start + at] !== 'none'),
					state,
				);
		return;
	}
	const joined = joinTextParts(children, state);
	const apart = !joined && isRawTextHost(host) ? fixedBesideChanging(children, state) : null;
	if (apart) {
		const props = readsOnlyProps(children, state);
		state.graph.diagnostics.push({
			...rawTextFixedPartDiagnostic({
				tagName: getElementTagName(host)!,
				fixed: expressionSource(apart.fixed, state.source),
				changing: expressionSource(apart.changing, state.source),
				node: apart.changing,
				filename: state.filename,
			}),
			...(props && state.currentComponentName
				? {
						severity: 'warning' as const,
						decidedByProps: { componentName: state.currentComponentName, props },
					}
				: {}),
		});
	}
}

// Where a text run that no child count finds sits beside an element of the same children: the element and the target beside it.
const textBesideElement = new WeakMap<Node, TextBesideElement>();

// Projected text has no element of its own here, but beside a projected element it is that element's sibling text node.
function placeProjectedTextBeside(node: JSXElement, state: WalkState): void {
	if (state.currentKeyedRepeatScopeIds.length > 0) return;
	const children = node.children.flatMap(withoutFragments);
	const shapes = children.map(hostChildShape);
	for (const run of textRuns(shapes)) {
		const beside = elementBeside(children, shapes, run);
		if (!beside) continue;
		const { element, sibling } = beside;
		const parts = children
			.slice(run.start, run.end)
			.filter((_, at) => shapes[run.start + at] !== 'none');
		const holes = parts.filter(isTemplateExpressionChild);
		if (run.holes > 1) {
			if (!joinTextParts(parts, state)) continue;
			textBesideElement.set(holes[0]!.expression, {
				element,
				target: { kind: 'text', sibling },
			});
			continue;
		}
		const hole = holes[0]!;
		textBesideElement.set(hole.expression, {
			element,
			target: { kind: 'text', ...holeAffixes(parts, hole), sibling },
		});
	}
}

// The static text before and after a run's one hole.
function holeAffixes(
	parts: ReadonlyArray<Node>,
	hole: Node,
): { readonly prefix?: string; readonly suffix?: string } {
	let prefix = '';
	let suffix = '';
	let seen = false;
	for (const part of parts) {
		if (part === hole) seen = true;
		else if (seen) suffix += textPartValue(part);
		else prefix += textPartValue(part);
	}
	return { ...(prefix ? { prefix } : {}), ...(suffix ? { suffix } : {}) };
}

type TextBesideElement = {
	readonly element: Node;
	readonly target: SemanticTemplateBindingTarget;
};

const besideReads = new WeakMap<SemanticTemplateRead, TextBesideElement>();

// The element a text sits beside may come after it, so its host is known once the children are walked.
function hostTextBesideElement(firstRead: number, state: WalkState): void {
	const reads = state.graph.templateReads;
	for (let at = firstRead; at < reads.length; at++) {
		const beside = besideReads.get(reads[at]!);
		const hostNodeId = beside && state.hostIds.get(beside.element);
		if (hostNodeId)
			reads[at] = { ...reads[at]!, projectedBeside: { hostNodeId, target: beside.target } };
	}
}

// Text-only children render as one text node the child writes with its `{children}`
// update, so the edge hands the child that text's live value.
function routeProjectedText(node: JSXElement, edgeId: string, state: WalkState): void {
	if (state.currentKeyedRepeatScopeIds.length > 0 || passedTextBlocks(node, state)) return;
	const children = node.children.flatMap(withoutFragments);
	const values = children.filter(isTemplateExpressionChild);
	if (values.length === 0) return;
	const expression = values[0]!.expression;
	const route =
		children.length === 1
			? directTextRoute(expression, state)
			: null;
	const text = route ?? joinTextParts(children, state, 1);
	const markedTexts = text ? [] : markProjectedTexts(node, state);
	if (!text && markedTexts.length === 0) return;
	const edges = state.graph.componentEdges;
	const at = edges.findIndex((edge) => edge.id === edgeId);
	const edge = edges[at];
	if (edge)
		edges[at] = { ...edge, children: { ...edge.children, ...(text ? { text } : { markedTexts }) } };
}

// Text with no element of these children beside it is found by the comment in front of it, in whatever element the child puts `{children}`.
function markProjectedTexts(
	node: JSXElement,
	state: WalkState,
): NonNullable<SemanticComponentEdge['children']['markedTexts']> {
	const children = hostChildren(node, state);
	const shapes = children.map(hostChildShape);
	return children.flatMap((child, at) => {
		const mark = textMark(child);
		if (!mark) return [];
		const hole = children[at + 1]!;
		if (projectsChildren(hole)) {
			const read = directTextRoute(hole.expression, state);
			return read ? [{ ...read, mark }] : [];
		}
		const run = textRuns(shapes).find((candidate) => candidate.start === at + 1)!;
		const parts = children.slice(run.start, run.end).filter((_, part) => shapes[run.start + part] !== 'none');
		const lone = parts.length === 1 ? parts[0]! : null;
		const text =
			(lone && isTemplateExpressionChild(lone) && directTextRoute(lone.expression, state)) ||
			joinTextParts(parts, state, 1);
		if (text) return [{ ...text, mark }];
		for (const part of parts) if (isTemplateExpressionChild(part)) refuseUnplacedText(part.expression, state);
		return [];
	});
}

// A lone interpolation naming a graph node is that node, as the same value in an attribute would be.
function directTextRoute(
	expression: Node,
	state: WalkState,
): NonNullable<SemanticComponentEdge['children']['text']> | null {
	const source = expressionSource(expression, state.source);
	if (repeatRowBindsName(source, state)) return null;
	const shared = state.currentSharedDefinitionId ?? null;
	const graph =
		resolveGraphPath(
			source,
			graphBindingMap(state.graph, shared, state.currentComponentName),
			semanticAliasMap(state.graph, shared, state.currentComponentName),
		) ?? resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName);
	if (!graph || graph.binding.kind === 'element' || graph.binding.asyncCapable) return null;
	return {
		source,
		graphNodeId: graph.binding.id,
		graphBindingKind: graph.binding.kind,
		path: graph.path,
	};
}

// A value beside others in one text, written so the browser can work it out again; null when it cannot.
function joinedValue(value: Node,state: WalkState): ReturnType<typeof inlineRenderLocals> | null {
	const opaque = !pureCompositeReadSources(value, state, TEMPLATE_READ_OPTIONS);
	if (opaque && holdsMarkupOrWrite(value)) return null;
	const inlineFunctions = namesBodyFunction(value, state);
	const inlined = inlineRenderLocals(value, state, { catchErrors: true, inlineFunctions });
	return inlineFunctions &&
		inlined.kind === 'inlined' &&
		inlined.definitions.some((definition) => writesOutside(definition, state))
		? null
		: inlined;
}

// Several interpolations that render into one text node update as one joined derive.
function joinTextParts(
	children: ReadonlyArray<Node>,
	state: WalkState,
	minimumHoles = 2,
): NonNullable<SemanticComponentEdge['children']['text']> | null {
	const values = children
		.filter(isTemplateExpressionChild)
		.map((child) => tsrxNode(child.expression));
	if (values.length < minimumHoles) return null;
	if (!children.every((child) => isTemplateExpressionChild(child) || isStaticTextPart(child)))
		return null;
	if (values.some((value) => value.type === 'JSXEmptyExpression')) return null;
	if (values.some((value) => isProjectedChildren(value))) return null;
	// A shared() factory's locals are carried by the factory scope, not recomputed here.
	const shared = Boolean(state.currentSharedDefinitionId);
	const inlined = new Map<
		Node,
		{ readonly source: string; readonly definitions: Node[] } & Pick<CaughtErrorPart, 'instanceofs' | 'fields'>
	>();
	const catchErrors = new Map<string, string>();
	for (const value of values) {
		const entry = shared
			? {
					kind: 'inlined' as const,
					source: expressionSource(value, state.source),
					definitions: [],
					catchErrors: new Map<string, string>(),
					catchErrorInstanceofs: [],
					catchErrorFields: new Map<string, Array<string | null>>(),
				}
			: joinedValue(value, state);
		if (entry?.kind !== 'inlined') return null;
		for (const [name, boundaryId] of entry.catchErrors) {
			if ((catchErrors.get(name) ?? boundaryId) !== boundaryId) return null;
			catchErrors.set(name, boundaryId);
		}
		inlined.set(value, {
			source: entry.source ?? '',
			definitions: [...entry.definitions],
			instanceofs: entry.catchErrorInstanceofs,
			fields: entry.catchErrorFields,
		});
	}
	const baseScope = {
		bindings: graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName),
		aliases: semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName),
	};
	const caught = catchErrors.size > 0 ? catchErrorScope(catchErrors, baseScope, state) : null;
	if (catchErrors.size > 0 && !caught) return null;
	const scope = caught?.scope ?? baseScope;
	const definitions = [...inlined.values()].flatMap((entry) => entry.definitions);
	const valueSources = new Map<Node, ReadonlySet<string>>();
	const readSources = joinReadSources([
		...values.map((value) => {
			const sources =
				pureCompositeReadSources(value, state, TEMPLATE_READ_OPTIONS) ??
				(shared
					? null
					: collectGraphDependencies(value, state).filter((read) => readsGraphRoot(read.source, state)));
			valueSources.set(value, new Set(sources?.map((read) => read.source)));
			return shared
				? sources
				: (sources?.filter(
						(read) => !readsRenderDefinition(read.source, state, caught?.scope),
					) ?? null);
		}),
		...definitions.map((definition) => collectGraphDependencies(definition, state)),
	]);
	if (!readSources) return null;
	const asyncReads = readSources.filter((read) => readsAsyncComputed(read.source, state));
	// Joined in one text node, an async value is gated by the @try block it renders in.
	if (asyncReads.length > 0 && !state.currentAsyncBoundaryId) return null;
	const parts = children.map((child) =>
		isTemplateExpressionChild(child)
			? `\${(${inlined.get(child.expression)!.source}) ?? ''}`
			: textPartValue(child).replace(/[\\`]|\$\{/g, (match) => `\\${match}`),
	);
	const source = `\`${parts.join('')}\``;
	const composite = mintTemplateExpressionComputed(
		source,
		readSources,
		state,
		caught ? scope : undefined,
		false,
		undefined,
		true,
	);
	if (!composite) return null;
	const compositeReads = computedReads(composite.graphNodeId, state);
	if (
		caught &&
		!caught.keep(
			(values).map((value) => ({
				node: value,
				reads: compositeReads.filter((read) => valueSources.get(value)!.has(read.source)),
				instanceofs: inlined.get(value)!.instanceofs,
				fields: inlined.get(value)!.fields,
			})),
		)
	)
		return null;
	for (const definition of definitions) collectDefinitionReads(definition, state);
	const [first, ...rest] = values;
	// A flipped arm rebuilds each interpolation from graph reads alone, so a composite one needs its own computed.
	const armHoles = armRebuildsFromGraph(state)
		? (values).flatMap((value) => {
				const span = sourceSpan(value, state.filename);
				const lifted = span ? liftTemplateExpression(value, state) : null;
				return span && lifted
					? [{ sourceSpan: span, computedGraphNodeId: lifted.graphNodeId }]
					: [];
			})
		: [];
	state.joinedTexts.set(first!, { graphNodeId: composite.graphNodeId, source, armHoles });
	for (const value of rest) state.joinedTexts.set(value, null);
	return { source, graphNodeId: composite.graphNodeId, graphBindingKind: 'computed', path: [] };
}

// A read rooted in a body const the join spliced in by its definition, not a graph read.
function readsRenderDefinition(source: string, state: WalkState, caught?: GraphReadScope): boolean {
	const root = /^[^.?[(\s]+/.exec(source)?.[0];
	if (!root || repeatRowBindsName(root, state)) return false;
	if (caught && resolveGraphPath(root, caught.bindings, caught.aliases)) return false;
	return (
		!resolveGraphPath(
			root,
			graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
			semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		) && !resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName)
	);
}

// An async value is read directly by its boundary's runner, never through a derive.
function readsAsyncComputed(source: string, state: WalkState): boolean {
	return (
		resolveGraphPath(
			source,
			graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
			semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		)?.binding.asyncCapable === true
	);
}

// Fail-closed: a state read no route can follow would render once and go stale silently.
function refuseUnroutedExpression(expression: Node, target: string, state: WalkState): boolean {
	if (state.currentKeyedRepeatScopeIds.length > 0) return false;
	if (expression.type === 'Identifier') return false;
	const member =
		expression.type === 'ChainExpression' ? (expression.expression) : expression;
	if (
		member.type === 'MemberExpression' &&
		!isCompositeTemplateExpression(member) &&
		pureCompositeReadSources(member, state)
	)
		return false;
	let owned = false;
	walkNode(expression, (node) => {
		// Markup values and writes each have their own diagnostic.
		if (
			/^(?:JSX|Element$|Fragment$|TSUI|AssignmentExpression$|UpdateExpression$)/.test(
				String(node.type),
			)
		)
			owned = true;
	});
	if (owned) return false;
	const scope = {
		bindings: graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		aliases: semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
	};
	if (!readsUnroutedGraphCell(expression, state, scope, TEMPLATE_READ_OPTIONS, true))
		return false;
	state.graph.diagnostics.push(
		templateExpressionUnsupportedDiagnostic({
			target,
			source: expressionSource(expression, state.source),
			node: expression,
			filename: state.filename,
		}),
	);
	return true;
}

function isTemplateExpressionChild(node: Node): node is JSXExpressionContainer {
	return node.type === 'JSXExpressionContainer' && literalContainerText(node) === null;
}

const renderedChildren = ({ children }: { readonly children: ReadonlyArray<Node> }): Node[] =>
	children.filter((child) => !isIgnorableJsxTextNode(child));

function textPartValue(node: Node): string {
	return literalContainerText(node) ?? staticTextValue(node);
}

// A prefix, even an empty one, says that the write owns all the text there.
function childrenInRawText(
	host: JSXElement,
	child: Node,
	target: SemanticTemplateBindingTarget,
): SemanticTemplateBindingTarget {
	return target.kind === 'text' && isRawTextHost(host) && projectsChildren(child)
		? { ...target, prefix: target.prefix ?? '' }
		: target;
}

function textExpressionTarget(
	host: JSXElement,
	expressionChild: Node,
	state: WalkState,
): SemanticTemplateBindingTarget {
	const children = hostChildren(host, state);
	// Projected children update only when an edge routes them as text, so their own hole is text.
	const shapes = children.map((child) => {
		const shape = hostChildShape(child);
		return child === expressionChild && shape === 'dynamic' ? 'hole' : shape;
	});
	if (shapes.some((shape) => shape === 'node' || shape === 'dynamic'))
		return textNodeTarget(children, shapes, children.indexOf(expressionChild), state);
	const expressionChildren = children.filter(isTemplateExpressionChild);
	if (expressionChildren.length !== 1 || expressionChildren[0] !== expressionChild) {
		return { kind: 'text' };
	}

	const expressionIndex = children.indexOf(expressionChild);
	let prefix = '';
	let suffix = '';
	for (const child of children.slice(0, expressionIndex)) {
		if (!isStaticTextPart(child)) return { kind: 'text' };
		prefix += textPartValue(child);
	}
	for (const child of children.slice(expressionIndex + 1)) {
		if (!isStaticTextPart(child)) return { kind: 'text' };
		suffix += textPartValue(child);
	}

	return {
		kind: 'text',
		...(prefix ? { prefix } : {}),
		...(suffix ? { suffix } : {}),
	};
}

// How one host child renders: static text, a text hole, exactly one static node, or a count only the render knows.
type HostChildShape = 'text' | 'hole' | 'none' | 'node' | 'dynamic';

function hostChildShape(child: Node): HostChildShape {
	if (isTextSeparator(child)) return 'node';
	if (isStaticTextPart(child)) return textPartValue(child) ? 'text' : 'none';
	if (isTemplateExpressionChild(child)) {
		if (child.expression.type === 'JSXEmptyExpression') return 'none';
		return isProjectedChildren(child.expression) ? 'dynamic' : 'hole';
	}
	if (child.type === 'ExpressionStatement')
		return child.expression.type.startsWith('JSX') ? hostChildShape(child.expression) : 'none';
	if (child.type !== 'JSXElement') return 'dynamic';
	const tagName = getElementTagName(child);
	if (!tagName || !isHostTagName(tagName) || getDynamicTagExpression(child)) return 'dynamic';
	return tagName === 'style' || tagName === 'script' ? 'dynamic' : 'node';
}

// Rendered DOM nodes among static children: each element is one, each run of adjacent text merges into one.
function staticNodeCount(shapes: ReadonlyArray<HostChildShape>): number | null {
	let count = 0;
	let previous: HostChildShape | null = null;
	for (const shape of shapes) {
		if (shape === 'none') continue;
		if (shape !== 'text' && shape !== 'node') return null;
		if (shape === 'node' || previous !== 'text') count++;
		previous = shape;
	}
	return count;
}

// Static nodes before and after a @try among its host's children; null where only the render knows the count.
const asyncBoundaryPlacements = new WeakMap<
	Node,
	{ readonly before: number | null; readonly after: number | null }
>();

const asyncArmTextTargets = new WeakMap<Node, { readonly target: SemanticTemplateBindingTarget; readonly mark?: string }>();

function placeAsyncBoundary(host: JSXElement, boundary: Node, state: WalkState): void {
	const children = hostChildren(host, state);
	const at = children.indexOf(boundary);
	if (at < 0) return;
	const shapes = children.map(hostChildShape);
	asyncBoundaryPlacements.set(boundary, {
		before: staticNodeCount(shapes.slice(0, at)),
		after: staticNodeCount(shapes.slice(at + 1)),
	});
}

/** Text written straight into a @try arm owns its own text node past the anchor comment, so a refresh rewrites it in place. Call inside the arm. */
export function placeAsyncArmText(boundary: Node, arm: Node, state: WalkState): void {
	const placement = asyncBoundaryPlacements.get(boundary);
	if (!placement || arm.type !== 'BlockStatement') return;
	const body = arm.body.map(tsrxNode).filter((child) => !isIgnorableJsxTextNode(child));
	const fragment = body.length === 1 ? body[0] : undefined;
	if (fragment?.type !== 'JSXFragment') return;
	let children = renderedChildren(fragment);
	// A row writes its own runs of text.
	if (state.currentKeyedRepeatScopeIds.length === 0) {
		for (const run of textRuns(children.map(hostChildShape)).reverse()) {
			const parts = children.slice(run.start, run.end);
			// The same text in two parts of a block shares one write, so it shares one name.
			const text = parts.map((part) =>
				isTemplateExpressionChild(part) ? `{${expressionSource(part.expression, state.source)}}` : textPartValue(part),
			);
			const mark = `t:${shortHash(`${state.graph.moduleId}:${boundary.start}:${text.join('')}`)}`;
			children.splice(run.start, 0, textSeparator(parts[0]!, mark));
		}
		children = separateComponentText(children, state);
		placedChildren.set(fragment, children);
	}
	const shapes = children.map(hostChildShape);
	for (const run of textRuns(shapes)) {
		const mark = run.start > 0 ? textMark(children[run.start - 1]!) : undefined;
		const armBefore = staticNodeCount(shapes.slice(0, run.start));
		const armAfter = staticNodeCount(shapes.slice(run.end));
		const textNode =
			placement.before !== null && armBefore !== null
				? placement.before + 1 + armBefore
				: placement.after !== null && armAfter !== null
					? -(placement.after + armAfter + 2)
					: null;
		if (textNode === null) continue;
		const parts = children
			.slice(run.start, run.end)
			.filter((_, at) => shapes[run.start + at] !== 'none');
		const holes = parts.filter(isTemplateExpressionChild);
		if (run.holes > 1) {
			if (!joinTextParts(parts, state)) continue;
			asyncArmTextTargets.set(holes[0]!.expression, { target: { kind: 'text', textNode }, mark });
			continue;
		}
		const hole = holes[0]!;
		asyncArmTextTargets.set(hole.expression, { target: { kind: 'text', ...holeAffixes(parts, hole), textNode }, mark });
	}
}

// A text hole beside other children owns only its text node; the whole-element write would delete them.
function textNodeTarget(
	children: ReadonlyArray<Node>,
	shapes: ReadonlyArray<HostChildShape>,
	index: number,
	state: WalkState,
): SemanticTemplateBindingTarget {
	const run = textRuns(shapes).find(
		(candidate) => candidate.start <= index && index < candidate.end,
	);
	const hole = run && children[index]!;
	if (!hole || !isTemplateExpressionChild(hole)) return { kind: 'text' };
	const { expression } = hole;
	// The joined derive already spells the run's static text.
	if (run.holes > 1 && !state.joinedTexts.has(expression)) return { kind: 'text' };
	const target = {
		kind: 'text' as const,
		...(run.holes > 1
			? {}
			: holeAffixes(
					children.slice(run.start, run.end).filter((_, at) => shapes[run.start + at] !== 'none'),
					hole,
				)),
	};
	const textNode = runPosition(shapes, run);
	if (textNode !== null) return { ...target, textNode };
	// A row writes its own runs of text.
	if (state.currentKeyedRepeatScopeIds.length > 0) return { kind: 'text' };
	const beside = elementBeside(children, shapes, run);
	if (!beside) {
		const mark = run.start > 0 ? textMark(children[run.start - 1]!) : undefined;
		return mark ? { ...target, mark } : { kind: 'text' };
	}
	textBesideElement.set(expression, {
		element: beside.element,
		target: { ...target, sibling: beside.sibling },
	});
	return { kind: 'text' };
}

// The page would have to guess which of the element's texts to write.
function refuseUnplacedText(expression: Node, state: WalkState): void {
	const scope = {
		bindings: graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		aliases: semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
	};
	if (!readsUnroutedGraphCell(expression, state, scope, TEMPLATE_READ_OPTIONS, true)) return;
	state.graph.diagnostics.push(
		textUnplacedDiagnostic({
			source: expressionSource(expression, state.source),
			node: expression,
			filename: state.filename,
		}),
	);
}

// The element right beside a run of text, which finds the text whatever else its parent holds.
function elementBeside(
	children: ReadonlyArray<Node>,
	shapes: ReadonlyArray<HostChildShape>,
	run: TextRun,
): { readonly element: Node; readonly sibling: 'previous' | 'next' } | null {
	for (const [at, sibling] of [
		[run.end, 'previous'],
		[run.start - 1, 'next'],
	] as const) {
		const child = shapes[at] === 'node' ? children[at]! : null;
		if (!child || isTextSeparator(child)) continue;
		return {
			element: child.type === 'ExpressionStatement' ? child.expression : child,
			sibling,
		};
	}
	return null;
}

// A comment put between two children stands in the list as an empty expression of its own.
const textSeparators = new WeakMap<Node, { readonly mark?: string }>();

function textSeparator({ start, end }: Node, mark?: string): Node {
	const separator: Node = { type: 'JSXEmptyExpression', start, end };
	textSeparators.set(separator, { mark });
	return separator;
}

const placedChildren = new WeakMap<Node, Node[]>();
// A file's compiles share its tree, and a later one can know more of the components it imports.
const placedFor = new WeakMap<Node, WalkState>();

/** What a fragment renders: its children, with the comments that name the texts of a @try part. The parsed tree is shared, so they never go into it. */
export const fragmentChildren = (fragment: JSXFragment): ReadonlyArray<Node> => placedChildren.get(fragment) ?? fragment.children;

/** An element's or component's children, with a comment wherever text would run into `{children}` or could not be found again. */
export function hostChildren(host: JSXElement, state?: WalkState): Node[] {
	const placed = placedChildren.get(host);
	if (placed && (!state || placedFor.get(host) === state)) return placed;
	const children = host.children.flatMap(withoutFragments);
	// The parser reads a comment in a <title> as text, and all its text is one node.
	if (!state || isRawTextHost(host)) return children;
	const blocks = isComponentNode(host) ? placePassedText(host, children, state) : null;
	if (blocks) {
		placedChildren.set(host, blocks);
		placedFor.set(host, state);
		passedText.add(blocks);
		return blocks;
	}
	const separated = separateFixedText(separateProjectedText(children), state);
	// A row writes its own runs of text, and an arm draws its whole range again.
	const marked =
		state.currentKeyedRepeatScopeIds.length > 0 ||
		(state.currentArmScope &&
			state.currentArmScope.hostNodeId === state.currentHostNodeId &&
			!isComponentNode(host))
			? separated
			: markUnplacedText(separated, isHostNode(host), state.graph.moduleId);
	const placedApart = separateComponentText(marked, state);
	placedChildren.set(host, placedApart);
	placedFor.set(host, state);
	return placedApart;
}

// A fragment adds no node of its own, so what it holds stands straight in the element around it.
function withoutFragments(child: Node): Node[] {
	if (child.type === 'JSXFragment') return child.children.flatMap(withoutFragments);
	return isIgnorableJsxTextNode(child) ? [] : [child];
}

function isRawTextHost(node: JSXElement): boolean {
	const tagName = getElementTagName(node);
	return !!tagName && isHostTagName(tagName) && detachedContentMode(tagName) === 'elements';
}

function isComponentNode(node: JSXElement): boolean {
	const tagName = getElementTagName(node);
	return !!tagName && !isHostTagName(tagName);
}

function isHostNode(node: JSXElement): boolean {
	const tagName = getElementTagName(node);
	return tagName ? isHostTagName(tagName) : !!getDynamicTagExpression(node);
}

function separateProjectedText(children: Node[]): Node[] {
	if (!children.some(projectsChildren)) return children;
	const crowded = textRuns(children.map(runShape)).filter(
		(run) => run.holes > 1 || children.slice(run.start, run.end).some(isStaticTextPart),
	);
	return children.flatMap((child, at) => {
		const apart = projectsChildren(child) || projectsChildren(children[at - 1]);
		return apart && crowded.some((run) => at > run.start && at < run.end)
			? [textSeparator(child), child]
			: [child];
	});
}

function fixedBesideChanging(
	children: ReadonlyArray<Node>,
	state: WalkState,
): { readonly fixed: Node; readonly changing: Node } | null {
	const values = children
		.filter(isTemplateExpressionChild)
		.map((child) => child.expression)
		.filter((value) => !isProjectedChildren(value));
	const fixed = values.find(
		(value) => (joinedValue(value, state) ?? inlineRenderLocals(value, state, { catchErrors: true })).kind === 'render-local',
	);
	const changing = fixed && values.find((value) => collectGraphDependencies(value, state).length > 0);
	return changing ? { fixed, changing } : null;
}

// The props these texts read, when nothing else in them can change.
function readsOnlyProps(children: ReadonlyArray<Node>, state: WalkState): string[] | null {
	const names = children.flatMap((child) =>
		collectGraphDependencies(child, state).map(({ graphNodeId, path }) =>
			graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID
				? path[0]
				: graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)
					? graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length)
					: undefined,
		),
	);
	return names.every((name) => name !== undefined) ? [...new Set(names)] : null;
}

// The browser reads text that touches a component's own text as one node with it, and a write would take both.
function separateComponentText(children: Node[], state: WalkState): Node[] {
	// A row writes its own runs of text.
	if (state.currentKeyedRepeatScopeIds.length > 0) return children;
	const changes = (part: Node) =>
		projectsChildren(part) || (isTemplateExpressionChild(part) && collectGraphDependencies(part, state).length > 0);
	const apart = new Set<Node>();
	for (const { start, end } of textRuns(children.map(runShape))) {
		if (!children.slice(start, end).some(changes)) continue;
		if (componentEdges(children[start - 1], state)?.end) apart.add(children[start]!);
		if (componentEdges(children[end], state)?.start) apart.add(children[end]!);
	}
	return apart.size > 0
		? children.flatMap((child) => (apart.has(child) ? [textSeparator(child), child] : [child]))
		: children;
}

const passedText = new WeakSet<ReadonlyArray<Node>>();

/** The children of a component with its live text in blocks; null where the component's own element, or one beside it, places the text. */
function passedTextBlocks(node: JSXElement, state: WalkState): Node[] | null {
	const children = hostChildren(node, state);
	return passedText.has(children) ? children : null;
}

function placePassedText(host: JSXElement, children: Node[], state: WalkState): Node[] | null {
	// A row draws the text of its components again itself.
	if (state.currentKeyedRepeatScopeIds.length > 0) return null;
	const shapes = children.map(runShape);
	const changes = (part: Node) => isTemplateExpressionChild(part) && collectGraphDependencies(part, state).length > 0;
	const loose = textRuns(shapes).filter((run) => {
		const parts = children.slice(run.start, run.end);
		return (
			!elementBeside(children, shapes, run) &&
			!parts.some((part) => projectsChildren(part) || holdsMarkup(part)) &&
			parts.some(changes)
		);
	});
	if (loose.length === 0 || !placedShowsBareChildren(host, getElementTagName(host)!, state)) return null;
	const placed = [...children];
	for (const { start, end } of loose.reverse()) placed.splice(start, end - start, ...placeTextRun(children.slice(start, end), changes));
	return placed;
}

function componentEdges(child: Node | undefined, state: WalkState): TextEdges | undefined {
	const element = child?.type === 'ExpressionStatement' ? child.expression : child;
	return element?.type === 'JSXElement' && isComponentNode(element)
		? placedTextEdges(element, getElementTagName(element)!, state)
		: undefined;
}

// What the body worked out once cannot be spelled again in the browser, so text that changes beside it gets a node of its own.
function separateFixedText(children: Node[], state: WalkState): Node[] {
	if (state.currentSharedDefinitionId || state.currentKeyedRepeatScopeIds.length > 0) return children;
	const mixed = textRuns(children.map(runShape)).filter((run) => {
		if (run.holes < 2) return false;
		return !!fixedBesideChanging(children.slice(run.start, run.end), state);
	});
	return children.flatMap((child, at) => {
		const between = mixed.some((run) => at > run.start && at < run.end);
		const holds = (node: Node | undefined) => !!node && isTemplateExpressionChild(node);
		return between && (holds(child) || holds(children[at - 1])) ? [textSeparator(child), child] : [child];
	});
}

// Texts of several files can stand in one element, so a mark is named by its file too.
function markUnplacedText(children: Node[], isHost: boolean, moduleId: string): Node[] {
	const shapes = children.map(hostChildShape);
	if (!shapes.includes('dynamic')) return children;
	const marks = new Map<Node, string>();
	for (const run of textRuns(children.map(runShape))) {
		const own = shapes.map((shape, at) => (at >= run.start && at < run.end ? runShape(children[at]!) : shape));
		if ((isHost && runPosition(own, run) !== null) || elementBeside(children, own, run)) continue;
		if (children.length === run.end - run.start) continue;
		marks.set(children[run.start]!, `t:${shortHash(`${moduleId}:${children[run.start]!.start}`)}`);
	}
	return children.flatMap((child) =>
		marks.has(child) ? [textSeparator(child, marks.get(child)), child] : [child],
	);
}

function projectsChildren(node: Node | undefined): node is JSXExpressionContainer {
	return node?.type === 'JSXExpressionContainer' && isProjectedChildren(node.expression);
}

function runShape(node: Node): HostChildShape {
	return projectsChildren(node) ? 'hole' : hostChildShape(node);
}

export function isTextChild(node: Node): boolean {
	const shape = runShape(node);
	return shape === 'text' || shape === 'hole';
}

export function isTextSeparator(node: Node): boolean {
	return textSeparators.has(node);
}

/** The comment text that finds the text behind it. */
export function textMark(node: Node): string | undefined {
	return textSeparators.get(node)?.mark;
}

type TextRun = { readonly start: number; readonly end: number; readonly holes: number };

// Maximal stretches of static text and holes: each renders as one text node.
function textRuns(shapes: ReadonlyArray<HostChildShape>): TextRun[] {
	const runs: TextRun[] = [];
	for (let start = 0; start < shapes.length; start++) {
		if (!isRunShape(shapes[start])) continue;
		let end = start;
		let holes = 0;
		while (isRunShape(shapes[end])) if (shapes[end++] === 'hole') holes++;
		if (holes > 0) runs.push({ start, end, holes });
		start = end;
	}
	return runs;
}

function isRunShape(shape: HostChildShape | undefined): boolean {
	return shape === 'text' || shape === 'hole' || shape === 'none';
}

// Where the run's text node stands, counted from whichever end has only static nodes.
function runPosition(shapes: ReadonlyArray<HostChildShape>, run: TextRun): number | null {
	const before = staticNodeCount(shapes.slice(0, run.start));
	if (before !== null) return before;
	const after = staticNodeCount(shapes.slice(run.end));
	return after === null ? null : -(after + 1);
}

function isStaticTextPart(node: Node): boolean {
	return (
		node.type === 'JSXText' || node.type === 'Literal' || literalContainerText(node) !== null
	);
}

export function collectConditionalBranchText(node: JSXIfExpression, state: WalkState): void {
	const { test } = node;
	const consequent = sameHostStaticTextBranch(node.consequent, state);
	const alternate = sameHostStaticTextBranch(node.alternate, state);
	if (!consequent || !alternate) return;
	if (consequent.tagName !== alternate.tagName) return;
	if (consequent.staticAttributesKey !== alternate.staticAttributesKey) return;
	// A test that is no plain read has no node to write the text from; the @if's own flip shows the other arm.
	if (unroutedReadNames(test, null, state).readNames) return;

	const source = expressionSource(test, state.source);
	const sourceSpanValue = sourceSpan(test, state.filename);
	const target = {
		kind: 'text' as const,
		trueValue: consequent.text,
		falseValue: alternate.text,
	};
	for (const hostNodeId of [consequent.hostNodeId, alternate.hostNodeId]) {
		state.graph.templateReads.push({
			...rowScope(state),
			hostNodeId,
			source,
			sourceSpan: sourceSpanValue,
			target,
			asyncBoundaryId: state.currentAsyncBoundaryId ?? undefined,
			componentName: state.currentComponentName ?? undefined,
		});
	}
}

export function collectElementHandleDiagnostics(
	graph: MutableSemanticGraphArtifact,
	pendingIdrefs: ReadonlyArray<PendingElementHandleIdref> = [],
	source = '',
): MaybeAbsentElementHandleFacts {
	const bindings = graphBindingMap(graph);
	const aliases = semanticAliasMap(graph);
	const scopeOf = componentGraphScopes(graph, { bindings, aliases });
	const validElementHandleBindings: SemanticElementHandleBinding[] = [];
	// A handle's identity is its declaring scope plus its name: sibling parts each
	// declaring `boxEl` share one graph node id but bind two different handles.
	const declaringScopeByBinding = new Map<SemanticElementHandleBinding, string>();
	const declarationByBinding = new Map<SemanticElementHandleBinding, SemanticGraphBinding>();
	const reachedDeclarations = new Set<SemanticGraphBinding>();
	const recordValid = (
		bound: SemanticElementHandleBinding,
		declaredBy: SemanticGraphBinding | undefined,
	): void => {
		if (declaredBy) declarationByBinding.set(bound, declaredBy);
		declaringScopeByBinding.set(
			bound,
			declaredBy?.sharedDefinitionId ?? declaredBy?.componentName ?? '',
		);
		validElementHandleBindings.push(bound);
	};
	const moduleElementNames = new Set(
		graph.diagnostics
			.filter((diagnostic) => diagnostic.code === 'MARKLESS_ELEMENT_MODULE_SCOPE')
			.map((diagnostic) => moduleScopeElementName(diagnostic.message))
			.filter((name): name is string => name !== null),
	);

	for (const [bindingIndex, binding] of graph.elementHandleBindings.entries()) {
		const scope = scopeOf(binding.componentName);
		// `el={checkbox.triggerEl}` names a handle the shared factory declared. The
		// component-scope lookup answers first with the factory's state cell (the
		// instance local shares its name), so the shared route wins whenever it is
		// the one that lands on an element node.
		const resolved =
			elementHandlePath(
				resolveSharedInstanceGraphPath(binding.handleName, graph, binding.componentName),
			) ?? resolveGraphPath(binding.handleName, scope.bindings, scope.aliases);
		const graphBinding = resolved?.binding;
		if (graphBinding?.kind === 'element') reachedDeclarations.add(graphBinding);
		if (moduleElementNames.has(binding.handleName)) continue;
		if (binding.keyedRepeatScopeIds.length > 0) {
			const repeatId = binding.keyedRepeatScopeIds[0];
			const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
			if (
				binding.keyedRepeatScopeIds.length === 1 &&
				repeat &&
				// A member path (`el={select.optionEls}`) is row-ownable now that the
				// handle it names resolves to one element() node with nothing left
				// over; what it must not be is a forwarded prop or a nested repeat.
				HANDLE_PATH.test(binding.handleName) &&
				graphBinding?.kind === 'element' &&
				resolved?.path.length === 0
			) {
				if (!graphBinding.plural) {
					graph.diagnostics.push(duplicateElementHandleDiagnostic(binding));
					continue;
				}
				const rowOwned = {
					...binding,
					// One authored handle, one row-owned slot per row: the row record
					// keys by the DECLARED name, not the member spelling that reached it.
					...(binding.handleName === graphBinding.name
						? {}
						: { handleName: graphBinding.name }),
					rowOwner: { repeatId, keyPath: repeat.keyPath },
				};
				graph.elementHandleBindings[bindingIndex] = rowOwned;
				recordValid(rowOwned, graphBinding);
				continue;
			}
			graph.diagnostics.push(unsupportedRowElementHandleDiagnostic(binding));
			continue;
		}
		const forwarded = resolved
			? resolvePropForwardedElementHandle(binding, resolved, graph)
			: null;
		if (forwarded) {
			reachedDeclarations.add(forwarded.handle);
			recordValid({ ...binding, handleName: forwarded.name }, forwarded.handle);
			continue;
		}
		if (graphBinding?.kind === 'prop') {
			graph.diagnostics.push(
				resolved?.path.length === 1
					? elementHandlePropUnresolvedDiagnostic(binding)
					: elementHandlePropUnsupportedDiagnostic(binding),
			);
			continue;
		}
		if (!graphBinding || graphBinding.kind !== 'element' || resolved.path.length > 0) {
			graph.diagnostics.push(elementHandleRequiredDiagnostic(binding, graphBinding));
			continue;
		}
		// A handle reached through a shared instance is keyed by the factory's own
		// name, so every component of the family names one relationship.
		recordValid(
			binding.handleName === graphBinding.name
				? binding
				: { ...binding, handleName: graphBinding.name },
			graphBinding,
		);
	}

	// Plurality is DECLARED, at the `element<T[]>()` call, never inferred from how
	// many elements happened to bind: an author who widens the type argument gets
	// a set, and one who did not gets the exactly-one rule they wrote.
	const pluralHandleNames = new Set(
		graph.graphBindings.flatMap((candidate) =>
			candidate.kind === 'element' && candidate.plural ? [candidate.name] : [],
		),
	);
	const firstBindingByHandle = new Map<string, SemanticElementHandleBinding>();
	const firstBindingByScopedHandle = new Map<string, SemanticElementHandleBinding>();
	for (const binding of validElementHandleBindings) {
		if (!firstBindingByHandle.has(binding.handleName)) {
			firstBindingByHandle.set(binding.handleName, binding);
		}
		const scopedHandle = `${declaringScopeByBinding.get(binding) ?? ''}\u0000${binding.handleName}`;
		if (!firstBindingByScopedHandle.has(scopedHandle)) {
			firstBindingByScopedHandle.set(scopedHandle, binding);
			continue;
		}
		if (pluralHandleNames.has(binding.handleName)) continue;

		graph.diagnostics.push(duplicateElementHandleDiagnostic(binding));
	}

	const boundHandleNames = new Set(
		validElementHandleBindings.map((binding) => binding.handleName),
	);
	for (const read of graph.templateReads) {
		const readScope = scopeOf(read.componentName);
		const resolved = resolveGraphPath(templateReadPath(read), readScope.bindings, readScope.aliases);
		if (!resolved || resolved.binding.kind !== 'element') continue;
		const handleName = resolved.binding.name;
		if (resolved.path.length > 0) {
			graph.diagnostics.push(
				elementHandleRenderReadDiagnostic({
					handleName,
					source: read.source,
					sourceSpan: read.sourceSpan,
				}),
			);
			continue;
		}
		if (!boundHandleNames.has(handleName)) {
			graph.diagnostics.push(
				unboundElementHandleDiagnostic({
					handleName,
					source: read.source,
					sourceSpan: read.sourceSpan,
				}),
			);
		}
	}

	collectElementHandleDeriveReads(graph);

	resolveElementHandleIdrefs(
		graph,
		pendingIdrefs,
		firstBindingByHandle,
		firstBindingByScopedHandle,
		pluralHandleNames,
	);
	return {
		validBindings: validElementHandleBindings,
		declarationByBinding,
		reachedDeclarations,
		source,
	};
}

export type MaybeAbsentElementHandleFacts = {
	readonly validBindings: ReadonlyArray<SemanticElementHandleBinding>;
	readonly declarationByBinding: ReadonlyMap<SemanticElementHandleBinding, SemanticGraphBinding>;
	readonly reachedDeclarations: ReadonlySet<SemanticGraphBinding>;
	readonly source: string;
};

/** A singular handle declared without `| undefined` must be bound once, always rendered, in the component that declares it. */
export function collectMaybeAbsentElementHandles(
	graph: MutableSemanticGraphArtifact,
	facts: MaybeAbsentElementHandleFacts,
	children: ChildrenAlwaysFacts,
): void {
	const lineOf = (span: SourceSpan | undefined): number | undefined =>
		span && facts.source ? facts.source.slice(0, span.start).split('\n').length : undefined;
	const childOf = new Map(graph.componentEdges.map((edge) => [edge.id, edge.childComponentName]));
	const region = (absence: ElementHandleAbsence): ElementHandleMaybeAbsentReason => {
		if (absence.kind !== 'children') return { kind: 'region', region: `@${absence.kind}` };
		const child = childOf.get(absence.componentEdgeId);
		return child
			? { kind: 'region', region: `children passed to <${child}>`, decidedBy: `<${child}>` }
			: { kind: 'region', region: 'children passed to another component', decidedBy: 'that component' };
	};
	const report = (
		declaration: SemanticGraphBinding,
		reason: ElementHandleMaybeAbsentReason,
		span: SourceSpan | undefined,
	): void => {
		graph.diagnostics.push(
			elementHandleMaybeAbsentDiagnostic({
				handleName: declaration.name,
				elementType: declaration.elementType,
				reason,
				line: lineOf(span),
				span,
			}),
		);
	};
	const bindingsByDeclaration = new Map<SemanticGraphBinding, SemanticElementHandleBinding[]>();
	for (const binding of facts.validBindings) {
		const declaration = facts.declarationByBinding.get(binding);
		if (!declaration) continue;
		const list = bindingsByDeclaration.get(declaration) ?? [];
		list.push(binding);
		bindingsByDeclaration.set(declaration, list);
	}

	for (const declaration of graph.graphBindings) {
		if (declaration.kind !== 'element' || declaration.plural || declaration.optional) continue;
		// A factory adopted from another module is checked where it is written.
		if (declaration.sourceSpan?.filename !== graph.filename) continue;
		if (declaration.sharedDefinitionId) {
			report(declaration, { kind: 'shared' }, declaration.sourceSpan);
			continue;
		}
		if (!declaration.componentName) continue;
		const bindings = bindingsByDeclaration.get(declaration) ?? [];
		if (bindings.length === 0) {
			if (facts.reachedDeclarations.has(declaration)) continue;
			const handedTo = graph.componentEdges.find(
				(edge) =>
					edge.parentComponentName === declaration.componentName &&
					edge.props.some(
						(prop) =>
							prop.kind === 'graph-reference' &&
							prop.graphNodeId === declaration.id &&
							prop.path.length === 0,
					),
			);
			const prop = handedTo?.props.find(
				(candidate) => candidate.kind === 'graph-reference' && candidate.graphNodeId === declaration.id,
			);
			report(
				declaration,
				handedTo
					? {
							kind: 'other-component',
							boundIn: `<${handedTo.childComponentName}>`,
							declaredIn: declaration.componentName,
						}
					: { kind: 'never-bound' },
				prop?.sourceSpan ?? declaration.sourceSpan,
			);
			continue;
		}
		for (const binding of bindings) {
			const absence = binding.absentWhen;
			if (absence && !(absence.kind === 'children' && children.projectedThrough(absence.componentEdgeId))) {
				report(declaration, region(absence), binding.sourceSpan);
			} else if (binding.componentName !== declaration.componentName) {
				report(
					declaration,
					{
						kind: 'other-component',
						boundIn: binding.componentName ?? 'another component',
						declaredIn: declaration.componentName,
					},
					binding.sourceSpan,
				);
			}
		}
	}
}

/**
 * Every `computed()` whose body reads an element() handle, refused by name.
 *
 * The dependency edges are the witness and the scoping both: each one was
 * resolved in the scope that declared the derive - a component body, or the
 * shared factory it was written inside - so a sibling part's same-named handle
 * never answers here.
 */
function collectElementHandleDeriveReads(graph: MutableSemanticGraphArtifact): void {
	const elementBindings = new Map(
		graph.graphBindings.flatMap((binding) =>
			binding.kind === 'element' ? [[binding.id, binding] as const] : [],
		),
	);
	if (elementBindings.size === 0) return;
	const sharedNames = new Map(
		graph.sharedDefinitions.map((definition) => [definition.id, definition.name] as const),
	);

	for (const binding of graph.graphBindings) {
		if (binding.kind !== 'computed') continue;
		const declaringScope =
			binding.componentName ??
			(binding.sharedDefinitionId ? sharedNames.get(binding.sharedDefinitionId) : undefined);
		if (!declaringScope) continue;
		for (const dependency of binding.dependencies ?? []) {
			const handle = elementBindings.get(dependency.graphNodeId);
			if (!handle) continue;
			if (isRosterQueryRead(graph, binding, dependency.graphNodeId)) continue;
			graph.diagnostics.push(
				elementHandleDeriveReadDiagnostic({
					handleName: handle.name,
					source: dependency.source,
					derivedName: binding.name,
					componentName: declaringScope,
				}),
			);
		}
	}
}

/**
 * The roster of a derive already admitted as a position or a count query. Only
 * the roster node is exempt: a position's member handle is off the dependency
 * list by then, so any other handle a derive reads still reaches the refusal
 * above.
 */
function isRosterQueryRead(
	graph: MutableSemanticGraphArtifact,
	binding: SemanticGraphBinding,
	graphNodeId: string,
): boolean {
	const records = [...(graph.elementRosterPositions ?? []), ...(graph.elementRosterCounts ?? [])];
	return records.some(
		(record) =>
			record.computedGraphNodeId === binding.id &&
			record.componentName === binding.componentName &&
			record.rosterGraphNodeId === graphNodeId,
	);
}

function elementHandleAbsence(state: WalkState): { readonly absentWhen?: ElementHandleAbsence } {
	if (state.currentBranchScopeIds.length > 0) {
		const branchSiteId = state.currentBranchSiteIds.at(-1);
		const site = branchSiteId
			? state.graph.branchSites.find((candidate) => candidate.id === branchSiteId)
			: undefined;
		return {
			absentWhen: { kind: site?.kind ?? 'if', ...(branchSiteId ? { branchSiteId } : {}) },
		};
	}
	if (state.currentAsyncBoundaryId !== null) {
		const kind = (['try', 'pending', 'catch'] as const)[state.currentAsyncBoundaryArm ?? 0] ?? 'try';
		return { absentWhen: { kind, asyncBoundaryId: state.currentAsyncBoundaryId } };
	}
	if (state.currentProjectionScope)
		return {
			absentWhen: { kind: 'children', componentEdgeId: state.currentProjectionScope.componentEdgeId },
		};
	return {};
}

/**
 * A handle spelling `el=` accepts: a declared local, or one member off a shared()
 * instance. Nothing with a call, an index, or a deeper path — those do not name
 * one compiler-proven row-owned slot, which is what the row refusal protects.
 */
const HANDLE_PATH = new RegExp(`^${NAME}(?:\\.${NAME})?$`, 'u');

/**
 * The handle expressions one `el=` binds. An array LITERAL is a list of handles
 * to bind on this element; anything else is the single handle it always was.
 *
 * A hole (`[a, , b]`) is nothing at all and is skipped; a spread is kept as its
 * own entry so it reaches the handle refusal by name instead of vanishing.
 */
function elementHandleBindingExpressions(value: Node): ReadonlyArray<Node> {
	if (value.type !== 'ArrayExpression') return [value];
	return asNodes(value.elements);
}

/**
 * The handlers one event attribute binds, in authored order. The same reading of
 * an array literal `el=` takes, for the same reason: the list is the plurality,
 * and everything else is the single handler the attribute always carried.
 *
 * An attribute with no value at all stays one absent handler, which is the
 * record shape `onClick` written bare has always produced.
 */
function eventHandlerExpressions(value: Node | undefined): ReadonlyArray<Node | undefined> {
	if (value?.type !== 'ArrayExpression') return [value];
	return asNodes(value.elements);
}

/**
 * Turns the walk's pending IDREF references into records, now that every
 * `el={handle}` binding in the file is known. A reference whose handle was never
 * bound never becomes a record: it becomes an error, because an IDREF pointing
 * at nothing is invisible at runtime.
 */
function resolveElementHandleIdrefs(
	graph: MutableSemanticGraphArtifact,
	pendingIdrefs: ReadonlyArray<PendingElementHandleIdref>,
	boundByHandle: ReadonlyMap<string, SemanticElementHandleBinding>,
	boundByScopedHandle: ReadonlyMap<string, SemanticElementHandleBinding>,
	pluralHandleNames: ReadonlySet<string>,
): void {
	for (const { declaringScope, ...reference } of pendingIdrefs) {
		const bound =
			declaringScope === undefined
				? boundByHandle.get(reference.handleName)
				: boundByScopedHandle.get(`${declaringScope}\u0000${reference.handleName}`);
		if (!bound) {
			graph.diagnostics.push(unboundIdrefElementHandleDiagnostic(reference));
			continue;
		}
		// Row ownership answers first: a handle bound in a repeat is refused for the
		// reason the row refusal already names, whether or not it is also plural.
		if (bound.rowOwner || bound.keyedRepeatScopeIds.length > 0) {
			graph.diagnostics.push(rowOwnedIdrefElementHandleDiagnostic(reference));
			continue;
		}
		if (pluralHandleNames.has(bound.handleName)) {
			graph.diagnostics.push(pluralIdrefElementHandleDiagnostic(reference));
			continue;
		}
		const handleBinding = graph.graphBindings.find(
			(binding) =>
				binding.kind === 'element' &&
				binding.name === bound.handleName &&
				(declaringScope === undefined || handleDeclaringScope(binding) === declaringScope),
		);
		if (!handleBinding) {
			graph.diagnostics.push(unboundIdrefElementHandleDiagnostic(reference));
			continue;
		}
		// A page-wide factory is one graph per PAGE, so its handle names one element
		// however many widgets render; only a subtree-scoped one mints per instance.
		if (
			handleBinding.sharedDefinitionId !== undefined &&
			widgetRootComponentName(graph, handleBinding.sharedDefinitionId) === undefined
		) {
			graph.diagnostics.push(widgetRootIdrefElementHandleDiagnostic(reference));
			continue;
		}
		graph.elementHandleIdrefs.push({
			...reference,
			handleGraphNodeId: handleBinding.id,
			boundHostNodeId: bound.hostNodeId,
			order: graph.elementHandleIdrefs.length,
		});
	}
}

/**
 * The component that resolves a subtree-scoped factory first owns its nodes, so
 * its rendered instance is the widget root every other part is seeded from.
 */
function widgetRootComponentName(
	graph: MutableSemanticGraphArtifact,
	sharedDefinitionId: string,
): string | undefined {
	const definition = graph.sharedDefinitions.find(
		(candidate) => candidate.id === sharedDefinitionId,
	);
	if (definition?.scope !== 'subtree') return undefined;
	return graph.sharedInstances.find(
		(instance) => instance.definitionId === sharedDefinitionId && instance.componentName,
	)?.componentName;
}

function moduleScopeElementName(message: string): string | null {
	return /^Cannot create element handle "([^"]+)"/.exec(message)?.[1] ?? null;
}

function collectAttribute(
	attribute: JSXAttributeItem,
	state: WalkState,
	walk: SemanticGraphWalk,
	hostNodeId: string | null,
	ownerTagName: string | null,
	isHostElement: boolean,
): void {
	if (isSpreadAttribute(attribute)) {
		collectSpreadAttribute(attribute, state, walk, hostNodeId);
		return;
	}

	const attributeName = getIdentifierName(attribute.name);
	if (!attributeName) return;

	const value = attribute.value;
	const expressionValue = unwrapExpressionContainer(value);

	if (attributeName === 'attach' && !isHostElement) {
		if (expressionValue) {
			state.graph.diagnostics.push(
				attachHostElementRequiredDiagnostic(ownerTagName, expressionValue, state),
			);
			collectExpressionReads(expressionValue, state);
			walk(expressionValue, state);
		}
		return;
	}

	// overlay on a component element. Unlike attach this fires even with no value,
	// because bare `overlay` is the common form. Silence here would be the worst
	// outcome: overlay cannot be prop-forwarded (a forwarded value is non-literal),
	// so <Dialog overlay /> would elevate nothing and say nothing.
	if (attributeName === 'overlay' && !isHostElement) {
		state.graph.diagnostics.push(
			overlayHostElementRequiredDiagnostic({
				ownerTagName,
				span: sourceSpan(attribute, state.filename),
			}),
		);
		if (expressionValue) {
			collectExpressionReads(expressionValue, state);
			walk(expressionValue, state);
		}
		return;
	}

	if (isCssAnchorAttribute(attributeName)) {
		state.graph.diagnostics.push(
			cssAnchorAttributeDiagnostic({
				attributeName,
				span: sourceSpan(attribute, state.filename),
			}),
		);
		if (expressionValue) walk(expressionValue, state);
		return;
	}

	// A component/part tag has no host node of its own, so nothing below this
	// point applies - but an IDREF handle written there is still this component's
	// record: the element that must carry the minted id is rendered HERE, and the
	// id crosses the edge as a value the child spreads onto its own markup.
	if (!hostNodeId) {
		collectIdrefAttribute(attributeName, expressionValue, state, walk, null);
		return;
	}

	if (isEventAttribute(attributeName)) {
		const global = globalEventAttribute(attributeName);
		if (global && !isGlobalEventType(global.target, global.type)) {
			state.graph.diagnostics.push(
				globalEventUnknownDiagnostic({
					attributeName,
					...global,
					tagName: ownerTagName ?? '',
					span: sourceSpan(attribute.name, state.filename),
				}),
			);
			if (expressionValue) walk(expressionValue, state);
			return;
		}
		if (global && state.currentKeyedRepeatScopeIds.length > 0)
			state.graph.diagnostics.push(
				globalEventInRowDiagnostic({
					attributeName,
					target: global.target,
					span: sourceSpan(attribute.name, state.filename),
				}),
			);
		// `onClick={[a, b]}` runs both handlers on one event, in the order they are
		// written. Each entry is analyzed on its own — its own reads, writes and
		// sync policy — so nothing about being second changes what a handler is.
		for (const entry of eventHandlerExpressions(expressionValue)) {
			const invalidHandler =
				invalidEventHandlerExpression(attributeName, entry, state) ??
				stateMethodHandlerDiagnostic(attributeName, entry, state);
			if (invalidHandler) {
				state.graph.diagnostics.push(invalidHandler);
				continue;
			}

			const named = entry ? namedHandler(entry, state, attributeName) : null;
			if (named?.kind === 'unroutable') {
				state.graph.diagnostics.push(
					handlerReadsRenderLocalDiagnostic({
						handlerLabel: attributeName,
						localName: expressionSource(entry!, state.source) ?? '',
						handler: entry!,
						filename: state.filename,
						unroutable: named,
					}),
				);
				continue;
			}
			const handler =
				named?.kind === 'function'
					? {
							node: named.node,
							source: expressionSource(named.node, state.source),
							span: sourceSpan(named.node, state.filename),
						}
					: named?.kind === 'factory'
						? {
								node: named.returned,
								source: expressionSource(entry!, state.source),
								span: sourceSpan(entry!, state.filename),
							}
						: eventHandlerExpression(entry, state);
			const factoryCall = named?.kind === 'factory' ? entry : undefined;
			const moduleCall =
				named?.kind === 'function' && named.moduleName
					? moduleHandlerCall(named.moduleName, 1)
					: undefined;
			const syncPolicy = extractSyncPolicy(handler?.node, state);
			const hasSyncPolicyCandidate = handler
				? hasSyncEventPolicyCandidate(handler.node) ||
					Boolean(firstDetachedSyncPolicyReference(handler.node))
				: false;
			if (hasSyncPolicyCandidate && !syncPolicy) {
				state.graph.diagnostics.push(
					unextractableSyncPolicyDiagnostic(
						attributeName,
						value ?? undefined,
						handler ? [handler.node] : [],
						state,
					),
				);
			}
			if (
				global &&
				syncPolicy &&
				PROTOCOL_PASSIVE_GLOBAL_EVENT_TYPES.includes(global.type) &&
				syncPolicyBranches(syncPolicy).some((branch) => branch.actions.includes('preventDefault'))
			)
				state.graph.diagnostics.push(
					globalEventPassivePreventDiagnostic({
						attributeName,
						type: global.type,
						span: handler?.span,
					}),
				);
			const strayCancel = syncPolicy ? uncoveredSyncPolicyCall(attributeName, handler?.node, state) : null;
			if (strayCancel) {
				state.graph.diagnostics.push(
					secondSyncPolicyCancelDiagnostic(attributeName, strayCancel, state),
				);
			}
			const relayed =
				handler && !factoryCall ? receivedHandlerRelay(handler.node, state) : undefined;
			const factory = factoryCall
				? factoryHandlerSource(
						factoryCall,
						isFunctionNode(handler!.node) ? handler!.node.params.length : 0,
						state,
						attributeName,
					)
				: null;
			const inlined = factoryCall
				? factory
				: handler && !relayed && !moduleCall
					? inlineHandlerRenderLocals(handler.node, state, attributeName)
					: null;
			// A handler named by a body function reads at its definition, which the attribute walk never visits.
			if (handler && !relayed && !factoryCall && !moduleCall && handler.node !== entry)
				collectDefinitionReads(handler.node, state);
			state.graph.events.push({
				id: `event:${state.nextEventId++}`,
				hostNodeId,
				eventName: normalizeEventName(attributeName),
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				...(state.currentKeyedRepeatScopeIds.length > 0 ? { inKeyedRow: true as const } : {}),
				...(handler
					? {
							handlerSource: moduleCall?.source ?? relayed?.source ?? inlined?.source ?? handler.source,
							handlerSpan: handler.span,
						}
					: {}),
				...(inlined?.definitionSpans.length
					? { handlerDefinitionSpans: inlined.definitionSpans }
					: {}),
				...(inlined?.catchResets.size
					? {
							handlerCatchResets: [...inlined.catchResets].map(([name, boundaryId]) => ({
								name,
								boundaryId,
							})),
						}
					: {}),
				...(handler && isFunctionNode(handler.node) && handler.node.async === true
					? { handlerIsAsync: true as const }
					: {}),
				...(handler && !relayed && handlerMayReturnPromise(handler.node)
					? {
							handlerReturnsPromise: true as const,
							...(state.currentCatchBoundaryId
								? { handlerCatchBoundaryId: state.currentCatchBoundaryId }
								: {}),
						}
					: {}),
				...(handler && (relayed || !isFunctionNode(handler.node))
					? {
							handlerMayReject: true as const,
							...(state.currentCatchBoundaryId
								? { dispatchCatchBoundaryId: state.currentCatchBoundaryId }
								: {}),
						}
					: {}),
				...(relayed ? { relayedPropName: relayed.propName } : {}),
				handlerParameters: relayed
					? [relayed.parameter]
					: (factory ?? moduleCall)
						? (factory ?? moduleCall)!.parameters
					: handler
						? handlerParameterNames(handler.node)
						: [],
				hasSyncPolicyCandidate,
				syncPolicy,
				...eventFieldReadsField(handler?.node,normalizeEventName(attributeName), ownerTagName ?? undefined, state),
				...(NATIVE_FACTS
					? handlerStatementsField(handler && !factoryCall ? handler.node : undefined, state)
					: {}),
			});
		}
		const readsBefore = state.graph.stateReads.length;
		collectExpressionReads(expressionValue, state);
		// The behavior runtime runs this handler too, so it needs the one that can run a callback.
		if (
			state.currentComponentName &&
			normalizeEventName(attributeName) === PROTOCOL_VISIBLE_EVENT_NAME &&
			callsPropRead(expressionValue, state, readsBefore, true)
		)
			state.behaviorCallbackComponentNames.add(state.currentComponentName);
		walk(expressionValue, state);
		return;
	}

	if (attributeName === 'attach') {
		if (expressionValue) {
			if (state.currentComponentName) {
				state.attachComponentNames.add(state.currentComponentName);
				if (state.currentKeyedRepeatScopeIds.length > 0) state.rowAttachComponentNames.add(state.currentComponentName);
			}
			const readsBefore = state.graph.stateReads.length;
			collectExpressionReads(expressionValue, state);
			const behaviors = behaviorExpressions(expressionValue).map((behavior) => ({
				behavior,
				parts: behaviorSourceParts(behavior, state),
			}));
			if (state.currentComponentName && callsPropRead(expressionValue, state, readsBefore))
				state.behaviorCallbackComponentNames.add(state.currentComponentName);
			const readSources = [
				...new Set(state.graph.stateReads.slice(readsBefore).map((read) => read.source)),
			];
			for (const { behavior, parts } of behaviors) {
				const catchResets = parts.functionSpan
					? [
							...new Map(
								[...(parts.catchResets ?? []), ...catchResetUses(behavior, state)].map(
									(reset) => [reset.name, reset] as const,
								),
							).values(),
						]
					: [];
				state.graph.behaviors.push({
					hostNodeId,
					...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
					...parts,
					...(catchResets.length > 0 ? { catchResets } : {}),
					...(state.currentKeyedRepeatScopeIds.length > 0
						? { keyedRepeatScopeIds: [...state.currentKeyedRepeatScopeIds] }
						: {}),
					...(readSources.length > 0 ? { readSources } : {}),
				});
			}
			walk(expressionValue, state);
		}
		return;
	}

	if (attributeName === 'el') {
		if (expressionValue) {
			// `el={[a, b]}` binds every handle in the list on this one element, each
			// still under its own declaration's rules: a singular handle stays
			// exactly-one and IDREF-capable, an array-typed one gains a member. Each
			// entry becomes its own binding, so a non-handle in the list reaches the
			// same MARKLESS_ELEMENT_HANDLE_REQUIRED refusal a bare `el={junk}` does.
			for (const entry of elementHandleBindingExpressions(expressionValue))
				state.graph.elementHandleBindings.push({
					hostNodeId,
					handleName: expressionSource(entry, state.source),
					componentName: state.currentComponentName ?? undefined,
					sourceSpan: sourceSpan(entry, state.filename),
					keyedRepeatScopeIds: [...state.currentKeyedRepeatScopeIds],
					...elementHandleAbsence(state),
					...(NATIVE_FACTS && state.nativeFacts
						? { nativeHandle: nativeCollectors(state.nativeFacts).expression(entry) }
						: {}),
				});
		}
		return;
	}

	// Must sit above the generic attribute branch below: without it a non-literal
	// overlay falls through and becomes a real DOM attribute binding named
	// "overlay", which is exactly the silent lowering the diagnostic exists to stop.
	if (attributeName === 'overlay') {
		if (expressionValue && overlayLiteralValue(expressionValue) === null) {
			state.graph.diagnostics.push(
				overlayValueUnsupportedDiagnostic({
					source: expressionSource(expressionValue, state.source),
					carrier: 'attribute',
					span: sourceSpan(expressionValue, state.filename),
				}),
			);
			collectExpressionReads(expressionValue, state);
			walk(expressionValue, state);
			return;
		}

		// overlay={false} is the absent case: no record, no diagnostic, no attribute.
		if (overlayLiteralValue(expressionValue)) {
			state.graph.overlays.push({
				hostNodeId,
				componentName: state.currentComponentName ?? undefined,
				order: state.graph.overlays.length,
				...(state.currentKeyedRepeatScopeIds.length > 0
					? { keyedRepeatScopeIds: [...state.currentKeyedRepeatScopeIds] }
					: {}),
			});
		}
		return;
	}

	// Must sit above the generic attribute branch, or the handle falls through to
	// an ordinary value binding.
	if (collectIdrefAttribute(attributeName, expressionValue, state, walk, hostNodeId)) return;

	const conditionalClass = armRebuildsFromGraph(state)
		? null
		: conditionalClassTarget(attributeName, expressionValue, state.currentStyleScopeClass);
	if (conditionalClass && readsShadowingRowItem(conditionalClass.test, state)) {
		if (expressionValue) collectRowLocalReads(expressionValue, state);
		walk(expressionValue, state);
		return;
	}
	if (conditionalClass) {
		// A test that is not a plain graph read resolves to no graph node later, so
		// without this computed the whole record is dropped and the class never moves.
		const composite = attributeComposite(conditionalClass.test, state);
		if (expressionValue) collectRowLocalReads(expressionValue, state);
		state.graph.templateReads.push({
			...rowScope(state),
			hostNodeId,
			...templateReadSource(composite, conditionalClass.test, state),
			...(NATIVE_FACTS ? expressionField(conditionalClass.test, state) : {}),
			sourceSpan: sourceSpan(conditionalClass.test, state.filename),
			target: conditionalClass.target,
			asyncBoundaryId: state.currentAsyncBoundaryId ?? undefined,
			computedGraphNodeId: composite?.graphNodeId,
			...unroutedReadNames(conditionalClass.test, composite, state),
			componentName: state.currentComponentName ?? undefined,
		});
		walk(expressionValue, state);
		return;
	}

	if (attributeName === 'style' && expressionValue?.type === 'ObjectExpression') {
		const written = expressionValue;
		collectStyleObjectAttribute(written, written, state, walk, hostNodeId);
		return;
	}

	// style={identifier}: a same-file const object literal is substituted and
	// lowered exactly as if written inline. A named refusal fails closed here; an
	// unclaimed identifier (graph binding, string const, unknown) falls through
	// to the existing attribute handling below.
	if (attributeName === 'style' && expressionValue?.type === 'Identifier') {
		const name = getIdentifierName(expressionValue);
		const resolved = name
			? styleConstResolver(state).resolveObject(name, expressionValue.start ?? 0)
			: null;
		if (resolved?.object) {
			collectStyleObjectAttribute(resolved.object, expressionValue, state, walk, hostNodeId);
			return;
		}
		if (resolved?.reason !== undefined) {
			state.graph.diagnostics.push(
				styleObjectUnsupportedDiagnostic({
					valueSource: expressionSource(expressionValue, state.source),
					reason: resolved.reason,
					node: expressionValue,
					filename: state.filename,
				}),
			);
			walk(expressionValue, state);
			return;
		}
	}

	if (expressionValue && expressionValue.type !== 'Literal') {
		if (readsShadowingRowItem(expressionValue, state)) {
			collectRowLocalReads(expressionValue, state);
			walk(expressionValue, state);
			return;
		}
		const attributeDiagnostic = attributeValueDiagnostic(attributeName, expressionValue, state);
		if (attributeDiagnostic) state.graph.diagnostics.push(attributeDiagnostic);
		// A refused style object owes no update record: writing one would bind the
		// object itself into the attribute, which is the "[object Object]" the
		// diagnostic exists to stop.
		if (attributeDiagnostic?.code === 'MARKLESS_STYLE_OBJECT_UNSUPPORTED') {
			walk(expressionValue, state);
			return;
		}
		// A recombined value resolves to no graph node, so without this nothing subscribes it.
		const composite = attributeComposite(expressionValue, state);
		if (
			!composite &&
			refuseUnroutedExpression(expressionValue, `Attribute \`${attributeName}\``, state)
		) {
			walk(expressionValue, state);
			return;
		}
		collectRowLocalReads(expressionValue, state);
		state.graph.templateReads.push({
			...rowScope(state),
			hostNodeId,
			...templateReadSource(composite, expressionValue, state),
			...(NATIVE_FACTS ? expressionField(expressionValue, state) : {}),
			sourceSpan: sourceSpan(expressionValue, state.filename),
			target: bindingTargetForAttribute(attributeName, state.currentStyleScopeClass, ownerTagName ?? ''),
			asyncBoundaryId: state.currentAsyncBoundaryId ?? undefined,
			computedGraphNodeId: composite?.graphNodeId,
			...unroutedReadNames(expressionValue, composite, state),
			componentName: state.currentComponentName ?? undefined,
		});
		walk(expressionValue, state);
	}
}

function attributeComposite(value: Node, state: WalkState) {
	return (
		collectCompositeTemplateExpression(value, state, TEMPLATE_READ_OPTIONS) ??
		liftArmModuleValue(value, state) ??
		liftArmShownValue(value, state) ??
		liftRenderLocalComposite(value, state, TEMPLATE_READ_OPTIONS)
	);
}

/**
 * Lowers `style={{ ... }}`. A literal-only object leaves no record at all - the
 * markup pass writes its CSS text straight into the template - while an object
 * with reactive values becomes one recombined CSS-text expression behind a
 * single synthetic computed, so the server text and the live update are the
 * same expression.
 */
function collectStyleObjectAttribute(
	objectNode: ObjectExpression,
	usage: Node,
	state: WalkState,
	walk: SemanticGraphWalk,
	hostNodeId: string,
): void {
	// A row renders from its item alone, so its consts stay for the row template to splice.
	const definitions: Node[] = [];
	const inlinedNames = new Set<string>();
	const inlineLocals = state.currentKeyedRepeatScopeIds.length === 0;
	const usageNode = usage;
	const lowering = lowerStyleObject(objectNode, state.source, {
		resolver: styleConstResolver(state),
		usagePos: usage.start,
		referenced: objectNode !== usage,
		...(inlineLocals && {
			valueSource: (value: Node) => {
				const inlined = inlineRenderLocals(value, state, {
					leaveCaptureOwned: true,
					leaveRowItems: true,
				});
				if (inlined.kind !== 'inlined' || inlined.definitions.length === 0) return null;
				definitions.push(...inlined.definitions);
				for (const name of inlined.names) inlinedNames.add(name);
				return inlined.source;
			},
		}),
	});
	if (lowering.kind === 'static') return;

	const composite =
		lowering.kind === 'dynamic'
			? mintStyleObjectComputed(lowering, definitions, inlinedNames, state)
			: null;
	if (composite)
		for (const definition of new Set(definitions)) collectDefinitionReads(definition, state);
	if (
		lowering.kind === 'dynamic' &&
		(composite || lowering.valueExpressions.every((value) => rendersStyleValue(value, state)))
	) {
		state.graph.templateReads.push({
			...rowScope(state),
			hostNodeId,
			source: expressionSource(usageNode, state.source),
			sourceSpan: sourceSpan(usageNode, state.filename),
			target: bindingTargetForAttribute('style', state.currentStyleScopeClass, ''),
			asyncBoundaryId: state.currentAsyncBoundaryId ?? undefined,
			computedGraphNodeId: composite?.graphNodeId,
			...unroutedReadNames(usageNode, composite, state),
			componentName: state.currentComponentName ?? undefined,
		});
		walk(usageNode, state);
		return;
	}

	state.graph.diagnostics.push(
		styleObjectUnsupportedDiagnostic({
			valueSource: expressionSource(usageNode, state.source),
			reason:
				lowering.kind === 'unsupported'
					? lowering.reason
					: 'a value that calls a function or reads state in a way the compiler cannot follow',
			node: usageNode,
			filename: state.filename,
		}),
	);
	walk(usageNode, state);
}

// A row's template rewrites its values; elsewhere a pure value must read nothing that changes before a re-render.
function rendersStyleValue(value: Node, state: WalkState): boolean {
	if (!pureCompositeReadSources(value, state, TEMPLATE_READ_OPTIONS)) return false;
	return (
		state.currentKeyedRepeatScopeIds.length > 0 ||
		!readsUnroutedGraphCell(
			value,
			state,
			{
				bindings: graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
				aliases: semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
			},
			TEMPLATE_READ_OPTIONS,
			true,
		)
	);
}

function styleConstResolver(state: WalkState): StyleConstResolver {
	state.styleConstResolver ??= createStyleConstResolver(state.source, state.filename);
	return state.styleConstResolver;
}

function mintStyleObjectComputed(
	lowering: Extract<StyleObjectLowering, { readonly kind: 'dynamic' }>,
	definitions: ReadonlyArray<Node>,
	inlinedNames: ReadonlySet<string>,
	state: WalkState,
): { readonly graphNodeId: string } | null {
	const readSources = joinReadSources(
		lowering.valueExpressions.map((value) =>
			pureCompositeReadSources(value, state, TEMPLATE_READ_OPTIONS),
		),
	);
	if (!readSources) return null;
	// An inlined const's definition reads stand in for the const itself.
	const sources = joinReadSources([
		readSources.filter((read) => !inlinedNames.has(read.local?.name ?? '')),
		...definitions.map((definition) => collectGraphDependencies(definition, state)),
	])!;
	if (sources.length === 0) return null;

	return mintTemplateExpressionComputed(
		lowering.expressionSource,
		sources,
		state,
		undefined,
		false,
		undefined,
		false,
		false,
		undefined,
		definitions.length === 0 && inlinedNames.size === 0 ? lowering.pieces : undefined,
	);
}

function collectDuplicateAttributeDiagnostics(
	node: JSXElement,
	state: WalkState,
	tagName: string | null,
	isHostElement: boolean,
): void {
	if (!isHostElement) return;
	const seen = new Map<string, JSXAttribute>();
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name);
		// overlay is deliberately absent from this skip list: <div overlay overlay>
		// is still a duplicate attribute and should keep firing MARKLESS_ATTRIBUTE_DUPLICATE.
		if (!name || isEventAttribute(name) || name === 'attach' || name === 'el') continue;
		const previous = seen.get(name);
		if (previous) {
			state.graph.diagnostics.push(
				duplicateAttributeDiagnostic({
					tagName,
					attributeName: name,
					spellings: [previous, attribute].map(({ name: written }) =>
						state.source.slice(written.start, written.end),
					),
					duplicate: attribute,
					filename: state.filename,
				}),
			);
			continue;
		}
		seen.set(name, attribute);
	}
}

function collectAuthoredAriaMarks(
	node: JSXElement,
	tagName: string | null | undefined,
	hostNodeId: string,
	state: WalkState,
): void {
	const submits = submitsItsForm(node, tagName);
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name);
		if (name === 'aria-busy')
			state.authoredAriaBusy.push({ hostNodeId, sourceSpan: sourceSpan(attribute, state.filename) });
		else if (name === 'aria-disabled' && submits)
			state.authoredSubmitAriaDisabled.push({
				hostNodeId,
				sourceSpan: sourceSpan(attribute, state.filename),
			});
	}
}

// A written method of "post", or one an expression decides at render; a spread may hide the method, so it is left to the browser.
// What a form's written method may be when it is sent: undefined when a spread may hide it. A missing or unknown method is get.
function formMethods(node: JSXElement): { readonly mayPost: boolean; readonly mayGet: boolean } | undefined {
	let methods = { mayPost: false, mayGet: true };
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) return undefined;
		if (getIdentifierName(attribute.name) !== 'method') continue;
		const literal = unwrapExpressionContainer(attribute.value);
		if (literal?.type !== 'Literal') {
			methods = { mayPost: !!literal, mayGet: true };
			continue;
		}
		const written = typeof literal.value === 'string' ? literal.value.toLowerCase() : '';
		methods = { mayPost: written === 'post', mayGet: written !== 'post' && written !== 'dialog' };
	}
	return methods;
}

function hasWrittenAttribute(node: JSXElement,name: string): boolean {
	return getElementAttributes(node).some(
		(attribute) =>
			!isSpreadAttribute(attribute) && getIdentifierName(attribute.name) === name,
	);
}

// The form's own attributes send it elsewhere: a target, rel="external", or an action on another site.
function formLeavesByDesign(node: JSXElement): boolean {
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name);
		if (name === 'target') return true;
		if (name !== 'rel' && name !== 'action') continue;
		const literal = unwrapExpressionContainer(attribute.value);
		if (literal?.type !== 'Literal' || typeof literal.value !== 'string') continue;
		if (name === 'rel' && literal.value.split(/\s+/).includes('external')) return true;
		if (name === 'action' && (URL.canParse(literal.value) || literal.value.startsWith('//'))) return true;
	}
	return false;
}

// Only a control whose written attributes make it submit its enclosing form: a static submit type, no form= and no spread.
function submitsItsForm(node: JSXElement,tagName: string | null | undefined): boolean {
	if (tagName !== 'button' && tagName !== 'input') return false;
	let type: unknown = tagName === 'button' ? 'submit' : 'text';
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) return false;
		const name = getIdentifierName(attribute.name);
		if (name === 'form') return false;
		if (name !== 'type') continue;
		const literal = unwrapExpressionContainer(attribute.value);
		if (literal?.type !== 'Literal') return false;
		type = typeof literal.value === 'string' ? literal.value.toLowerCase() : literal.value;
	}
	return type === 'submit' || (tagName === 'input' && type === 'image');
}

// A spread never replaces an attribute the element writes itself.
function writtenInputType(node: JSXElement): string {
	const attributes = getElementAttributes(node);
	const type = attributes.find((attribute) => !isSpreadAttribute(attribute) && getIdentifierName(attribute.name) === 'type');
	if (!type || isSpreadAttribute(type)) return attributes.some(isSpreadAttribute) ? 'unknown' : 'text';
	const literal = unwrapExpressionContainer(type.value);
	return literal?.type === 'Literal' && typeof literal.value === 'string' ? literal.value.toLowerCase() : 'unknown';
}

function isWrittenReadonly(node: JSXElement): boolean {
	return getElementAttributes(node).some((attribute) => {
		if (isSpreadAttribute(attribute) || getIdentifierName(attribute.name)?.toLowerCase() !== 'readonly') return false;
		const literal = unwrapExpressionContainer(attribute.value);
		return !attribute.value || (literal?.type === 'Literal' && literal.value === true);
	});
}

// A hidden input or a button carries its value attribute as its value, which a form reset never changes.
function resetLeavesValue(node: JSXElement,tagName: string | null | undefined): boolean {
	if (tagName === 'button') return true;
	if (tagName !== 'input') return false;
	const type = writtenInputType(node);
	return type === 'hidden' || type === 'submit' || type === 'reset' || type === 'button' || type === 'image';
}

function collectSpreadAttribute(
	{ argument }: JSXSpreadAttribute,
	state: WalkState,
	walk: SemanticGraphWalk,
	hostNodeId: string | null,
): void {
	if (!hostNodeId) {
		walk(argument, state);
		return;
	}

	const spreadSource = expressionSource(argument, state.source);
	const objectKeys = staticObjectKeys(resolveStaticObjectExpression(argument, state));
	const eventKeys = objectKeys.filter(isSpreadEventKey);
	if (eventKeys.length > 0) {
		state.graph.diagnostics.push(
			eventSpreadUnsupportedDiagnostic({
				spreadSource,
				keys: eventKeys,
				node: argument,
				filename: state.filename,
			}),
		);
		walk(argument, state);
		return;
	}

	// Separate from isSpreadEventKey on purpose: that key set feeds an
	// event-specific diagnostic. A spread can never carry overlay, because the
	// mark has to be readable as a literal on the element itself.
	if (objectKeys.includes('overlay')) {
		state.graph.diagnostics.push(
			overlayValueUnsupportedDiagnostic({
				source: spreadSource,
				carrier: 'spread',
				span: sourceSpan(argument, state.filename),
			}),
		);
		walk(argument, state);
		return;
	}

	const resolved = resolveGraphPath(
		spreadSource,
		graphBindingMap(state.graph),
		semanticAliasMap(state.graph),
	);
	if (resolved?.binding.kind === 'state' || resolved?.binding.kind === 'computed') {
		state.graph.diagnostics.push(
			spreadStaticSnapshotDiagnostic({
				spreadSource,
				node: argument,
				filename: state.filename,
			}),
		);
	}
	walk(argument, state);
}

function attributeValueDiagnostic(
	attributeName: string,
	expressionValue: Node,
	state: WalkState,
): SemanticGraphDiagnostic | null {
	const valueSource = expressionSource(expressionValue, state.source);
	if (isLowercaseEventAttributeName(attributeName) && isFunctionExpressionNode(expressionValue)) {
		return attributeObjectValueDiagnostic({
			attributeName,
			valueSource,
			node: expressionValue,
			filename: state.filename,
			eventSuggestion: eventAttributeSuggestion(attributeName),
		});
	}

	const resolved = resolveGraphPath(
		valueSource,
		graphBindingMap(state.graph),
		semanticAliasMap(state.graph),
	);
	const isObjectValue =
		expressionValue.type === 'ObjectExpression' ||
		expressionValue.type === 'ArrayExpression' ||
		(resolved?.path.length === 0 &&
			(resolved.binding.valueKind === 'object' || resolved.binding.valueKind === 'array'));
	if (!isObjectValue) return null;
	if (attributeName === 'style') {
		return styleObjectUnsupportedDiagnostic({
			valueSource,
			reason:
				expressionValue.type === 'ArrayExpression' ||
				resolved?.binding.valueKind === 'array'
					? 'an array of styles'
					: 'a whole object held in state and passed as the style value — the object lives in the graph at runtime, so the compiler cannot freeze it into CSS text',
			node: expressionValue,
			filename: state.filename,
		});
	}
	return attributeObjectValueDiagnostic({
		attributeName,
		valueSource,
		node: expressionValue,
		filename: state.filename,
	});
}

/**
 * Name lookup scoped to the component a binding was authored in. Two components
 * in one module routinely share a name — a page's `element()` local and a
 * sibling part's destructured prop of the same name — and a module-wide map
 * answers with whichever was collected last, so the page's handle is lost.
 */
function componentGraphScopes(
	graph: MutableSemanticGraphArtifact,
	moduleWide: {
		readonly bindings: ReadonlyMap<string, SemanticGraphBinding>;
		readonly aliases: ReturnType<typeof semanticAliasMap>;
	},
): (componentName: string | undefined) => typeof moduleWide {
	const cache = new Map<string, typeof moduleWide>();

	return (componentName) => {
		if (componentName === undefined) return moduleWide;
		const cached = cache.get(componentName);
		if (cached) return cached;

		const scope = {
			bindings: graphBindingMap(graph, undefined, componentName),
			aliases: semanticAliasMap(graph, undefined, componentName),
		};
		cache.set(componentName, scope);
		return scope;
	};
}

function resolvePropForwardedElementHandle(
	binding: SemanticElementHandleBinding,
	resolved: {
		readonly binding: SemanticGraphBinding;
		readonly path: ReadonlyArray<string>;
	},
	graph: MutableSemanticGraphArtifact,
): { readonly name: string; readonly handle: SemanticGraphBinding } | null {
	if (resolved.binding.kind !== 'prop' || !binding.componentName) return null;

	const propName = resolved.path[0];
	if (!propName || resolved.path.length !== 1) return null;

	const handle = propForwardedElementHandle(binding.componentName, propName, graph, new Set());
	return handle ? { name: handle.name, handle } : null;
}

// Follows a prop up through every caller in this module, through any number of
// components that pass it on, to the one element() handle all of them hand down.
export function propForwardedElementHandle(
	componentName: string,
	propName: string,
	graph: Pick<SemanticGraphArtifact, 'componentEdges' | 'graphBindings'>,
	visiting = new Set<string>(),
): SemanticGraphBinding | null {
	const key = `${componentName}\u0000${propName}`;
	if (visiting.has(key)) return null;
	visiting.add(key);
	let found: SemanticGraphBinding | null = null;
	for (const edge of graph.componentEdges) {
		if (edge.childComponentName !== componentName) continue;
		const prop = edge.props.find(
			(candidate): candidate is Extract<SemanticComponentPropBinding, { kind: 'graph-reference' }> =>
				candidate.name === propName && candidate.kind === 'graph-reference',
		);
		if (!prop) continue;
		let handle: SemanticGraphBinding | null = null;
		if (prop.graphBindingKind === 'element' && prop.path.length === 0) {
			handle =
				graph.graphBindings.find(
					(candidate) =>
						candidate.kind === 'element' &&
						candidate.id === prop.graphNodeId &&
						candidate.componentName === edge.parentComponentName,
				) ??
				graph.graphBindings.find(
					(candidate) => candidate.kind === 'element' && candidate.id === prop.graphNodeId,
				) ??
				null;
		} else if (prop.graphBindingKind === 'prop' && prop.path.length === 1) {
			handle = propForwardedElementHandle(
				edge.parentComponentName,
				prop.path[0]!,
				graph,
				visiting,
			);
		}
		if (!handle) continue;
		if (found && found !== handle) return null;
		found = handle;
	}
	visiting.delete(key);
	return found;
}

type IdrefValueClassification =
	| { readonly kind: 'handle'; readonly handleName: string; readonly scope: string }
	| {
			readonly kind: 'handle-list';
			readonly handleNames: ReadonlyArray<string>;
			readonly scopes: ReadonlyArray<string>;
	  }
	| { readonly kind: 'composite' };

/**
 * Classifies an IDREF attribute value. `handle` is one element() handle written
 * directly. `handle-list` is a static array literal whose every entry is one,
 * recorded where the platform defines the attribute as a list of ids.
 * `composite` is any other expression that mentions a handle without being one -
 * a join, a choice, an array the compiler cannot read - which is refused rather
 * than lowered. `null` is everything else, including an ordinary id string,
 * which keeps its existing templateRead.
 */
/**
 * An element() handle in an IDREF position is identity, not a value. Left to
 * fall through it becomes an ordinary binding that writes a DOM element into a
 * string attribute - the page renders, the relationship does not exist, and
 * nothing says so. Non-handle values in these same attributes are untouched.
 *
 * `hostNodeId` is null when the attribute sits on a component/part tag, which
 * changes only who writes the attribute, not who owns the record. Returns
 * whether this attribute was claimed.
 */
function collectIdrefAttribute(
	attributeName: string,
	expressionValue: Node | undefined,
	state: WalkState,
	walk: SemanticGraphWalk,
	hostNodeId: string | null,
): boolean {
	if (!expressionValue || !isIdrefAttribute(attributeName)) return false;
	const classified = classifyIdrefValue(expressionValue, state);
	if (!classified) return false;
	const source = expressionSource(expressionValue, state.source);
	const refuse = (reason?: 'single-valued' | 'component-edge') => {
		state.graph.diagnostics.push(
			compositeIdrefElementHandleDiagnostic({
				attributeName,
				source,
				span: sourceSpan(expressionValue, state.filename),
				...(reason ? { reason } : {}),
			}),
		);
		walk(expressionValue, state);
		return true;
	};
	if (classified.kind === 'composite') return refuse();

	const handleNames =
		classified.kind === 'handle' ? [classified.handleName] : [...classified.handleNames];
	const scopes = classified.kind === 'handle' ? [classified.scope] : [...classified.scopes];
	if (handleNames.length > 1) {
		if (!acceptsIdrefList(attributeName)) return refuse('single-valued');
		// The child writes the attribute from ONE prop value, so a list has no
		// transport across the edge.
		if (hostNodeId === null) return refuse('component-edge');
	}
	// No templateRead and no boundHostNodeId yet: whether these handles are ever
	// bound is not knowable until the whole file has been walked.
	for (const [index, handleName] of handleNames.entries()) {
		state.pendingElementHandleIdrefs.push({
			hostNodeId,
			attributeName,
			handleName,
			declaringScope: scopes[index] ?? '',
			source,
			componentName: state.currentComponentName ?? undefined,
			sourceSpan: sourceSpan(expressionValue, state.filename),
			...(state.currentKeyedRepeatScopeIds.length > 0
				? { keyedRepeatScopeIds: [...state.currentKeyedRepeatScopeIds] }
				: {}),
			...(state.currentAsyncBoundaryId
				? { asyncBoundaryId: state.currentAsyncBoundaryId }
				: {}),
		});
	}
	return true;
}

function classifyIdrefValue(
	expression: Node,
	state: WalkState,
): IdrefValueClassification | null {
	const handle = resolvedElementHandle(expression, state);
	if (handle)
		return { kind: 'handle', handleName: handle.name, scope: handleDeclaringScope(handle) };
	const handles = staticHandleList(expression, state);
	if (handles) {
		return {
			kind: 'handle-list',
			handleNames: handles.map((entry) => entry.name),
			scopes: handles.map(handleDeclaringScope),
		};
	}
	return mentionsElementHandle(expression, state) ? { kind: 'composite' } : null;
}

/**
 * The handles a static array literal names, in authored order, or null when the
 * expression is not one. Every entry must itself be a handle written directly: a
 * hole, a spread, or anything the compiler cannot resolve to one handle makes the
 * whole value composite, because the list would then be a guess about order.
 */
function staticHandleList(
	expression: Node,
	state: WalkState,
): ReadonlyArray<SemanticGraphBinding> | null {
	if (expression.type !== 'ArrayExpression') return null;
	const handles: SemanticGraphBinding[] = [];
	for (const entry of expression.elements) {
		const handle = entry && resolvedElementHandle(entry, state);
		if (!handle) return null;
		handles.push(handle);
	}
	return handles.length > 0 ? handles : null;
}

/** The handle's identity scope, as the duplicate check keys it: its factory, else its component. */
function handleDeclaringScope(binding: SemanticGraphBinding): string {
	return binding.sharedDefinitionId ?? binding.componentName ?? '';
}

// A resolution is an element() handle only when it lands on an element node
// with nothing left of the path; anything else is a value read.
function elementHandlePath(
	resolved: ReturnType<typeof resolveGraphPath>,
): ReturnType<typeof resolveGraphPath> {
	if (!resolved || resolved.binding.kind !== 'element' || resolved.path.length > 0) return null;
	return resolved;
}

function resolvedElementHandleName(expression: Node, state: WalkState): string | null {
	return resolvedElementHandle(expression, state)?.name ?? null;
}

function resolvedElementHandle(expression: Node, state: WalkState): SemanticGraphBinding | null {
	const source = expressionSource(expression, state.source);
	if (!source) return null;
	// `checkbox.triggerEl` names a handle the shared factory declared; the same
	// two-route lookup the el= path uses, so one form does not silently become a
	// value read while the other records a relationship.
	const resolved =
		elementHandlePath(
			resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName),
		) ??
		// A member path such as `label.id` is a render-time DOM read, not identity;
		// it keeps falling through to MARKLESS_ELEMENT_HANDLE_RENDER_READ.
		elementHandlePath(
			resolveGraphPath(source, graphBindingMap(state.graph), semanticAliasMap(state.graph)),
		);
	return resolved?.binding ?? null;
}

function mentionsElementHandle(expression: Node, state: WalkState): boolean {
	let found = false;
	walkNode(expression, (node) => {
		if (found || node.type !== 'Identifier') return;
		if (resolvedElementHandleName(node, state)) found = true;
	});
	return found;
}

// The runtime writes the whole class attribute, so a scoped module's arms carry
// the scope class the markup pass put in the served HTML - without it the first
// toggle strips the scope and every scoped rule stops matching.
function conditionalClassTarget(
	attributeName: string,
	expressionValue: Node | undefined,
	styleScopeClass: string | null,
): {
	readonly test: Node;
	readonly target: SemanticTemplateBindingTarget;
} | null {
	if (attributeName !== 'class' || expressionValue?.type !== 'ConditionalExpression') {
		return null;
	}

	const trueValue = stringLiteral(expressionValue.consequent);
	const falseValue = stringLiteral(expressionValue.alternate);
	if (trueValue === null || falseValue === null) return null;

	return {
		test: expressionValue.test,
		target: {
			kind: 'class',
			trueValue: scopedClassValue(trueValue, styleScopeClass),
			falseValue: scopedClassValue(falseValue, styleScopeClass),
		},
	};
}

export function scopedClassValue(value: string, styleScopeClass: string | null): string {
	if (!styleScopeClass) return value;
	return value ? `${value} ${styleScopeClass}` : styleScopeClass;
}

const stringLiteral = (node: Node): string | null => (is.StringLiteral(node) ? node.value : null);

function sameHostStaticTextBranch(
	node: Node | null,
	state: WalkState,
): {
	readonly hostNodeId: string;
	readonly tagName: string;
	readonly staticAttributesKey: string;
	readonly text: string;
} | null {
	const root = branchSingleOutput(node);
	if (root?.type !== 'JSXElement') return null;

	const tagName = getElementTagName(root);
	if (!tagName || !isHostTagName(tagName)) return null;

	const hostNodeId = state.hostIds.get(root);
	const text = singleStaticTextChild(root);
	const staticAttributesKey = staticAttributeKey(root);
	if (!hostNodeId || text === null || staticAttributesKey === null) return null;

	return {
		hostNodeId,
		tagName,
		staticAttributesKey,
		text,
	};
}

function branchSingleOutput(node: Node | null): Node | null {
	if (node?.type === 'BlockStatement') {
		const outputs = node.body.filter((child) => !isIgnorableJsxTextNode(child));
		return outputs.length === 1 ? branchSingleOutput(outputs[0]!) : null;
	}
	return node?.type === 'ExpressionStatement' ? branchSingleOutput(node.expression) : node;
}

function singleStaticTextChild(node: JSXElement): string | null {
	const children = renderedChildren(node);
	if (children.length !== 1) return null;
	const child = children[0]!;
	const text = trimmedStaticTextValue(child);
	return text === '' ? null : text;
}

// The whole value grammar for overlay: bare (true), {true}, {false}. Anything
// else - identifier, member access, call, template, non-boolean literal - is a
// null return, which the caller turns into MARKLESS_OVERLAY_VALUE_UNSUPPORTED.
// No overlay case here on purpose: bare `overlay` already keys as
// ["overlay","true"] via the !value branch, and overlay={true} keys identically
// via the expression branch, so @if arm merging already treats the two spellings
// as the same arm shape. Skipping overlay would instead merge an elevated arm
// with a non-elevated one.
function staticAttributeKey(node: JSXElement): string | null {
	const attributes: Array<readonly [string, string]> = [];
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) return null;
		const name = getIdentifierName(attribute.name);
		if (!name || isEventAttribute(name) || name === 'attach' || name === 'el') return null;

		const value = unwrapExpressionContainer(attribute.value);
		if (!value) attributes.push([name, 'true']);
		else if (value.type === 'Literal' && typeof value.value !== 'object')
			attributes.push([name, String(value.value)]);
		else return null;
	}
	return JSON.stringify(attributes);
}

function bindingTargetForAttribute(
	attributeName: string,
	styleScopeClass: string | null,
	tagName: string,
): SemanticTemplateBindingTarget {
	// The runtime writes the whole class attribute, so a scoped module hands the
	// writers its scope class to compose back in.
	if (attributeName === 'class')
		return styleScopeClass
			? { kind: 'class', constantClass: styleScopeClass }
			: { kind: 'class' };
	if (attributeName === 'style') return { kind: 'style' };

	if (isDomPropertyBinding(attributeName, tagName)) {
		return {
			kind: 'property',
			name: attributeName,
		};
	}

	return {
		kind: 'attribute',
		name: attributeName,
	};
}

/**
 * Source offset of the declaration an identifier use actually refers to.
 *
 * The question is asked of yuku's resolved references rather than of a name,
 * because two components can each declare `attrs`, and a nested block can
 * shadow one written above it. A search for the first declarator carrying the
 * name answers with whichever one the file happens to write first, which is the
 * right answer only by luck.
 */
function resolvedDeclaration(node: Node | undefined, state: WalkState): Node | null {
	if (!node || !getIdentifierName(node)) return null;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, node.start);
	return symbolId === null ? null : (semantic.bindings[symbolId]!.declarations[0] ?? null);
}

function resolveStaticObjectExpression(node: Node, state: WalkState): ObjectExpression | null {
	if (node.type === 'ObjectExpression') return node;
	const declaration = resolvedDeclaration(node, state);
	const value = declaration && declaredValue(declaration, state.semantic());
	return value?.type === 'ObjectExpression' ? value : null;
}

const staticObjectKeys = (node: ObjectExpression | null): string[] =>
	(node?.properties ?? []).flatMap((property) =>
		property.type === 'Property' ? (propertyKey(property) ?? []) : [],
	);

function isSpreadEventKey(key: string): boolean {
	return /^on[A-Z]/.test(key) || key === 'attach' || key === 'el';
}

function isLowercaseEventAttributeName(attributeName: string): boolean {
	return /^on[a-z]/.test(attributeName);
}

function eventAttributeSuggestion(attributeName: string): string {
	return `on${attributeName.slice(2, 3).toUpperCase()}${attributeName.slice(3)}`;
}

type EventHandlerExpression = {
	readonly node: Node;
	readonly source: string;
	readonly span?: SourceSpan;
};

function behaviorExpressions(node: Node): Node[] {
	if (node.type === 'ArrayExpression') return asNodes(node.elements);
	return [node];
}

function callsPropRead(
	expression: Node | undefined,
	state: WalkState,
	readsFrom: number,
	// A prop given by name is itself the handler, so it is called without a call written here.
	givenByName = false,
): boolean {
	if (!expression) return false;
	const props = new Set(
		state.graph.stateReads
			.slice(readsFrom)
			.flatMap((read) =>
				state.graph.componentPropBindings.some((prop) => prop.bindingId === read.bindingId)
					? [read.source]
					: [],
			),
	);
	if (props.size === 0) return false;
	let calls = false;
	const isProp = (node: Node) => props.has(expressionSource(node, state.source));
	if (givenByName && isProp(expression)) return true;
	for (const behavior of behaviorExpressions(expression).filter(isFunctionExpressionNode))
		walkNode(behavior, (node) => {
			if (node.type !== 'CallExpression' && node.type !== 'NewExpression') return;
			calls ||= isProp(node.callee) || asNodes(node.arguments).some(isProp);
		});
	return calls;
}

function behaviorSourceParts(
	node: Node,
	state: WalkState,
): Omit<SemanticBehavior, 'hostNodeId'> {
	const behaviorSource = expressionSource(node, state.source);

	if (node.type !== 'CallExpression') {
		const local = carriableLocalFunction(node, state);
		const fn = local ?? (isFunctionExpressionNode(node) ? node : undefined);
		// Only an inline behavior lowers its own reads; a named one carries like a factory.
		const carried = fn ? carriedBehaviorFunction(fn, state, fn === node) : null;
		const span = fn === node ? sourceSpan(node, state.filename) : undefined;
		const declared = carried?.source ?? localFunctionDeclarationSource(node, state);
		return {
			source: behaviorSource,
			functionSource: declared ?? behaviorSource,
			inputSources: [],
			...(declared === null && namesModuleScopeDeclaration(node, state)
				? { moduleScopeFactory: true as const }
				: {}),
			...(span ? { functionSpan: span, functionParameters: handlerParameterNames(fn!) } : {}),
			...(NATIVE_FACTS && span ? behaviorStatementsField(fn, state) : {}),
			...(carried ? { carriesBodyFunctions: true as const } : {}),
			...(carried && carried.catchResets.length > 0 ? { catchResets: carried.catchResets } : {}),
		};
	}

	const callee = node.callee;
	const calleeSource = callee ? expressionSource(callee, state.source) : behaviorSource;
	const localFactory = carriableLocalFunction(callee, state);
	const carriedFactory = localFactory
		? carriedBehaviorFunction(localFactory, state, false)
		: null;

	const inputs = asNodes(node.arguments).map((argument) => unwrapTypeAssertion(argument) ?? argument);
	const rowItemInputs = behaviorRowItemInputs(inputs, state);
	const constantInputs = inputs.flatMap((argument, inputIndex) => {
		const constant = constantPropValue(argument, state).value;
		return constant.ok && constant.value !== undefined
			? [{ inputIndex, value: constant.value }]
			: [];
	});
	const derivedInputs = inputs.flatMap((argument, inputIndex) => {
		if (constantInputs.some((constant) => constant.inputIndex === inputIndex)) return [];
		if (rowItemInputs.some((input) => input.inputIndex === inputIndex)) return [];
		const lifted =
			collectCompositeTemplateExpression(argument, state, BEHAVIOR_INPUT_READ_OPTIONS) ??
			collectLiteralTemplateExpression(argument, state, BEHAVIOR_INPUT_READ_OPTIONS) ??
			liftBodyConstInput(argument, state);
		return lifted ? [{ inputIndex, graphNodeId: lifted.graphNodeId }] : [];
	});
	const declaredFactory = carriedFactory?.source ?? localFunctionDeclarationSource(callee, state);
	return {
		source: behaviorSource,
		functionSource: declaredFactory ?? calleeSource,
		inputSources: inputs.map((argument) => expressionSource(argument, state.source)),
		...(declaredFactory === null && namesModuleScopeDeclaration(callee, state)
			? { moduleScopeFactory: true as const }
			: {}),
		...(constantInputs.length > 0 ? { constantInputs } : {}),
		...(derivedInputs.length > 0 ? { derivedInputs } : {}),
		...(rowItemInputs.length > 0 ? { rowItemInputs } : {}),
		...(carriedFactory ? { carriesBodyFunctions: true as const } : {}),
		callsFactory: true,
	};
}

// A behavior runs with no component body, so an argument naming a body const is worked out from that const's definition.
function liftBodyConstInput(
	argument: Node,
	state: WalkState,
): { readonly graphNodeId: string } | null {
	if (state.currentSharedDefinitionId) return null;
	const inlined = inlineRenderLocals(argument, state);
	if (inlined.kind !== 'inlined' || inlined.definitions.length === 0) return null;
	const parts = [argument, ...inlined.definitions];
	let holdsFunction = false;
	for (const part of parts)
		walkNode(part, (child) => {
			holdsFunction ||= isFunctionNode(child);
		});
	if (holdsFunction) return null;
	const reads = parts.flatMap((part) => collectGraphDependencies(part, state));
	const elementIds = new Set(
		state.graph.graphBindings.flatMap((binding) => (binding.kind === 'element' ? [binding.id] : [])),
	);
	if (reads.some((read) => elementIds.has(read.graphNodeId))) return null;
	const lifted = mintTemplateExpressionComputed(`(${inlined.source})`, joinReadSources([reads])!, state, undefined, true);
	if (lifted) for (const definition of new Set(inlined.definitions)) collectDefinitionReads(definition, state);
	return lifted;
}

// An argument in a @for row is the innermost row's item or a field path in it, or reads no row at all; any other row read is refused.
function behaviorRowItemInputs(
	inputs: ReadonlyArray<Node>,
	state: WalkState,
): Array<{ readonly inputIndex: number; readonly path: ReadonlyArray<string> }> {
	const innermost = state.currentKeyedRepeatScopeIds.at(-1);
	if (innermost === undefined) return [];
	return inputs.flatMap((argument, inputIndex) => {
		const read = rowItemRead(argument, state);
		if (read && !read.index && read.repeatId === innermost) return [{ inputIndex, path: read.path }];
		if (readsRowItem(argument, state)) state.graph.diagnostics.push(rowBehaviorInputUnsupportedDiagnostic(argument, state));
		return [];
	});
}

// A behavior runs as a browser symbol with no component body, so the body functions it calls travel inside it, as a handler's do.
// Graph reads are lowered only in the behavior's own span, so a factory or a spliced definition that reads the graph stays the capture pass's to refuse.
function carriedBehaviorFunction(
	fn: FunctionNode,
	state: WalkState,
	ownReadsLower: boolean,
): {
	readonly source: string;
	readonly catchResets: ReadonlyArray<{ readonly name: string; readonly boundaryId: string }>;
} | null {
	if (state.currentSharedDefinitionId) return null;
	const inlined = inlineRenderLocals(fn, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineFunctions: true,
		refuseLets: true,
	});
	if (inlined.kind !== 'inlined') {
		if (ownReadsLower) refuseBehaviorRenderLocal(fn, inlined.name, state);
		return null;
	}
	// A reset binds only through a lowered span, which a factory does not have.
	if (!ownReadsLower && inlined.catchResets.size > 0) return null;
	const unlowered = ownReadsLower ? inlined.definitions : [fn, ...inlined.definitions];
	if (unlowered.some((definition) => collectGraphDependencies(definition, state).length > 0)) {
		const derived = [...new Set(inlined.definitions)].findIndex(
			(definition) =>
				!isFunctionNode(definition) && collectGraphDependencies(definition, state).length > 0,
		);
		if (ownReadsLower && derived >= 0)
			refuseBehaviorRenderLocal(fn, [...inlined.names][derived]!, state);
		return null;
	}
	// Only the behavior's own body lowers, so every other source it carries must name no state or prop.
	const unloweredSources = [
		...unlowered.map((definition) => expressionSource(definition, state.source)),
		...(ownReadsLower
			? [`(${fn.params.map((parameter) => expressionSource(parameter, state.source)).join(', ')}) => 0`]
			: []),
	];
	if (unloweredSources.some((source) => namesGraphBinding(source, state))) return null;
	return {
		source: inlined.source,
		catchResets: [...inlined.catchResets].map(([name, boundaryId]) => ({ name, boundaryId })),
	};
}

function refuseBehaviorRenderLocal(fn: Node,localName: string, state: WalkState): void {
	state.graph.diagnostics.push(
		handlerReadsRenderLocalDiagnostic({
			handlerLabel: 'attach',
			localName,
			handler: fn,
			filename: state.filename,
			unroutable: {
				why: 'An attach function runs in the browser from graph reads, props, and module values. A `const` local built only from module values is recomputed in place; any other local has no value the browser can reach.',
				rewrite: `Declare \`${localName}\` inside the attach function when only this element uses it, or make it state when the page shows it: \`const ${localName} = state(...)\`.`,
			},
		}),
	);
}

// A name declared once and never written stands for its initializer; any other binding's value at the attach is unknown.
function carriableLocalFunction(node: Node, state: WalkState): FunctionNode | undefined {
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, node.start);
	const binding = symbolId === null ? undefined : semantic.bindings[symbolId];
	if (!binding || binding.declarations.length !== 1) return undefined;
	if (binding.references.some((reference) => reference.isWrite)) return undefined;
	return localFunctionValueSource(node, state)?.node;
}

// A factory the file declares at module scope by a name, not imported: its declaration travels with the behavior module.
function namesModuleScopeDeclaration(node: Node | undefined, state: WalkState): boolean {
	if (!node || node.type !== 'Identifier' || typeof node.start !== 'number') return false;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, node.start);
	const binding = symbolId === null ? undefined : semantic.bindings[symbolId];
	if (!binding || binding.import || binding.scope.kind !== 'module') return false;
	// A reassigned binding's value at the attach is not its declaration.
	return binding.declarations.length === 1 && !binding.references.some((reference) => reference.isWrite);
}

function namesGraphBinding(source: string, state: WalkState): boolean {
	const free = statementFreeNames(source);
	if (!free) return true;
	const names = new Set([
		...graphBindingMap(state.graph, null, state.currentComponentName).keys(),
		...semanticAliasMap(state.graph, null, state.currentComponentName).keys(),
	]);
	return [...free].some((name) => names.has(name));
}

function localFunctionDeclarationSource(
	node: Node | undefined,
	state: WalkState,
): string | null {
	const name = getIdentifierName(node);
	if (!name) return null;

	const declaration = state.helperFunctions.get(name);
	if (declaration) return expressionSource(declaration, state.source);

	return localFunctionValueSource(node, state)?.source ?? null;
}

function eventHandlerExpression(
	node: Node | undefined,
	state: WalkState,
): EventHandlerExpression | null {
	if (!node) return null;

	const resolved = localFunctionValueSource(node, state);
	if (!resolved) {
		return {
			node,
			source: expressionSource(node, state.source),
			span: sourceSpan(node, state.filename),
		};
	}

	return { node: resolved.node, source: resolved.source, span: resolved.span };
}

function expressionField(
	expression: Node | undefined,
	state: WalkState,
): Pick<SemanticTemplateRead, 'expression'> {
	return expression && state.nativeFacts
		? { expression: nativeCollectors(state.nativeFacts).expression(expression) }
		: {};
}

// The cleanup a behavior hands back is the function it returns last, or its whole body when that is a function.
function behaviorStatementsField(
	node: Node | undefined,
	state: WalkState,
): Pick<SemanticBehavior, 'statements' | 'cleanupStatements'> {
	const statements = handlerStatementsField(node, state).handlerStatements;
	if (!statements) return {};
	const body = isFunctionNode(node) ? node.body : undefined;
	const returned = body?.type === 'BlockStatement' ? body.body.at(-1) : undefined;
	const cleanup =
		returned?.type === 'ReturnStatement'
			? returned.argument
			: body?.type !== 'BlockStatement'
				? body
				: undefined;
	const cleanupStatements =
		isFunctionExpressionNode(cleanup)
			? handlerStatementsField(cleanup, state).handlerStatements
			: undefined;
	if (!cleanupStatements) return { statements };
	// The behavior's own statements stop before the return that hands the cleanup back.
	return { statements: body?.type === 'BlockStatement' ? statements.slice(0, -1) : [], cleanupStatements };
}

function handlerStatementsField(
	node: Node | undefined,
	state: WalkState,
): Pick<SemanticEvent, 'handlerStatements'> {
	const handlerStatements = node && state.nativeFacts && nativeCollectors(state.nativeFacts).handlerStatements(node);
	return handlerStatements ? { handlerStatements } : {};
}

function handlerParameterNames(node: Node): string[] {
	return isFunctionNode(node)
		? node.params.flatMap((parameter) => getIdentifierName(parameter) ?? [])
		: [];
}

function invalidEventHandlerExpression(
	attributeName: string,
	node: Node | undefined,
	state: WalkState,
): SemanticGraphDiagnostic | null {
	const invalid = firstInvalidEventHandlerExpression(node);
	if (!invalid) return null;

	const source = expressionSource(invalid, state.source);
	return {
		code: 'MARKLESS_EVENT_HANDLER_NOT_A_FUNCTION',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Event props need a function',
		primarySpan: sourceSpan(invalid, state.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		message: `\`${attributeName}={${source}}\` passes the result of \`${source}\`, not a function. The expression would run once while rendering, and the click would receive a number.`,
		why: 'An event prop compiles to a lazy handler symbol that runs on the browser event; only a function can be that handler.',
		suggestions: [
			{ message: `Wrap it in a function, for example ${attributeName}={() => ${source}}.` },
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_EVENT_HANDLER_NOT_A_FUNCTION',
	};
}

// `onClick={cart.add}` where `cart` holds a class instance: the method crosses to the browser as nothing.
function stateMethodHandlerDiagnostic(
	attributeName: string,
	node: Node | undefined,
	state: WalkState,
): SemanticGraphDiagnostic | null {
	const reference = unwrapTypeAssertion(
		node?.type === 'ChainExpression' ? (node.expression) : node,
	);
	if (reference?.type !== 'MemberExpression') return null;
	const held = stateClassValueAt(reference, state);
	if (!held || held.member.length === 0) return null;
	return stateClassMethodUnboundDiagnostic({
		attributeName,
		stateName: held.binding.name,
		referenceSource: expressionSource(reference, state.source),
		sourceSpan: sourceSpan(reference, state.filename),
	});
}

function firstInvalidEventHandlerExpression(node: Node | undefined): Node | null {
	if (!node || isFunctionNode(node) || getIdentifierName(node)) return null;
	return node.type === 'MemberExpression' ? null : node;
}

/**
 * The function value a handler identifier names, when it names a local one.
 *
 * The local binding is looked up by the declaration site the reference resolves
 * to, not by name: `onClick={handler}` in one component must not pick up the
 * `handler` another component declares above it.
 */
function localFunctionValueSource(
	node: Node | undefined,
	state: WalkState,
): { readonly node: FunctionNode; readonly source: string; readonly span: SourceSpan } | null {
	const declaration = resolvedDeclaration(node, state);
	const binding =
		declaration &&
		state.graph.localBindings.find(
			(item) => item.sourceSpan?.start === declaration.start && item.kind === 'function',
		);
	const valueNode = binding && declaredValue(declaration, state.semantic());
	if (!isFunctionNode(valueNode)) return null;

	return {
		node: valueNode,
		source: expressionSource(valueNode, state.source),
		span: sourceSpan(valueNode, state.filename),
	};
}

function syncPolicyBranches(policy: SemanticSyncPolicy): ReadonlyArray<SemanticSyncPolicyBranch> {
	return 'branches' in policy ? policy.branches : [policy];
}
