import type { JSXCodeBlock } from '@markless/yuku';
import type { FunctionParameter, JSXSpreadAttribute, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { componentExportedAs, componentExportPath, componentImport, linkedComponentTarget } from '../link/component-target.ts';
import { isEventAttribute, normalizeEventName } from '../../ast/events.ts';
import { plainValue } from '../../ast/markup-values.ts';
import { asNodes, getIdentifierName, isFunctionNode, unwrapTypeAssertion } from '../../ast/nodes.ts';
import {
	expressionSource,
	expressionSourceOrFallback,
	parameterBindingSource,
	sourceSpan,
} from '../../ast/source.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import type {
	SemanticAsyncArmPlacement,
	SemanticComponentEdge,
	SemanticComponentPropBinding,
	SemanticExpression,
	SemanticHandlerStatement,
} from '../../artifacts.ts';
import {
	getComponentFunction,
	getElementAttributes,
	getElementTagName,
	getElementTagNode,
	isHostTagName,
	isIgnorableJsxTextNode,
	isMemberTagName,
	isSpreadAttribute,
	memberTagPropertyPath,
	memberTagRootName,
	unwrapExpressionContainer,
	type ElementNode,
	type ModuleComponent,
} from '../../ast/tsrx.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { collectExpressionReads, resolvedSymbolAt } from './collect-expressions.ts';
import { collectObjectPatternAliases } from './collect-aliases.ts';
import { getFrameworkApiForCall } from './imports.ts';
import { constantPropValue } from './constant-props.ts';
import { repeatRowBindsName } from './collect-repeat.ts';
import { readsRowItem, readsRowKeyOnly, rowItemRead } from './row-item-read.ts';
import { collectRowLocalReads } from './row-local-reads.ts';
import { tagRenderedProp } from './prop-tag.ts';
import { tagNamesValue, tagTarget } from './tag-target.ts';
import { resolveSharedInstanceGraphPath } from './collect-shared.ts';
import {
	type CompositeReadOptions,
	type GraphReadScope,
	collectCompositeTemplateExpression,
	collectLiteralTemplateExpression,
	liftArmModuleValue,
	memberReadPath,
	mintTemplateExpressionComputed,
	pureCompositeReadSources,
	readsUnroutedGraphCell,
} from './composite-reads.ts';
import { scopedClassValue } from './collect-elements.ts';
import { fixedPropValue } from './fixed-prop-value.ts';
import { catchErrorPropScope, computedReads } from './catch-error-cell.ts';
import {
	callbackPropArityUnsupportedDiagnostic,
	componentPropExpressionUnsupportedDiagnostic,
	componentSpreadUnsupportedDiagnostic,
	handlerReadsRenderLocalDiagnostic,
	memberTagNestedPartDiagnostic,
	memberTagPartMissingDiagnostic,
	memberTagUnresolvedDiagnostic,
	componentTagUnresolvedDiagnostic,
	componentPickedTagDiagnostic,
	componentValueTagDiagnostic,
	componentPropTagDiagnostic,
} from './diagnostics.ts';
import type { SemanticGraphWalk, WalkState } from './types.ts';
import { isIdrefAttribute } from './idref-attributes.ts';
import { propsRestSignature } from './spread-event-guard.ts';
import { moduleHandlerCall, namedHandler, sharedMethodCall } from './named-handler.ts';
import { eventFieldReadsField } from './event-field-reads.ts';
import { refillField } from './page-only-handlers.ts';
import { handlerMayReturnPromise } from './handler-returns-promise.ts';
import {
	bodyLocalReads,
	collectDefinitionReads,
	factoryHandlerSource,
	holdsMarkupOrWrite,
	inlineHandlerRenderLocals,
	liftArmRenderLocalValue,
	liftRenderLocalComposite,
	resetRelay,
	rowConstsWritten,
	rowConstValue,
	rowHandlerValue,
} from './render-local-inline.ts';
import { childHandlerProps, EVERY_PROP } from './handler-props.ts';
import {
	extractSyncPolicy,
	firstDetachedSyncPolicyReference,
	hasSyncEventPolicyCandidate,
	secondSyncPolicyCancelDiagnostic,
	uncoveredSyncPolicyCall,
	unextractableSyncPolicyDiagnostic,
} from './collect-sync-policy.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';

export function collectComponentProps(component: ModuleComponent, state: WalkState): void {
	const [firstParam] = component.node.params;
	if (!firstParam || !state.currentComponentId || !state.currentComponentName) return;
	const span = sourceSpan(firstParam, state.filename);
	const bindingId = `binding:${span.start}:${span.end}`;

	if (firstParam.type === 'Identifier') {
		const { name } = firstParam;

		state.graph.graphBindings.push({
			id: 'prop:props',
			name,
			kind: 'prop',
			bindingId,
			componentId: state.currentComponentId,
			componentName: state.currentComponentName,
			sourceSpan: span,
			declarationKind: 'const',
			writable: false,
			valueKind: 'object',
		});
		state.graph.componentPropBindings.push({
			componentId: state.currentComponentId,
			componentName: state.currentComponentName,
			bindingId,
			localName: name,
			propPath: [],
			sourceSpan: span,
		});
		return;
	}

	if (firstParam.type !== 'ObjectPattern') return;

	state.graph.graphBindings.push({
		id: 'prop:props',
		name: 'marklessProps',
		kind: 'prop',
		bindingId,
		componentId: state.currentComponentId,
		componentName: state.currentComponentName,
		sourceSpan: span,
		declarationKind: 'const',
		writable: false,
		valueKind: 'object',
	});
	collectObjectPatternAliases(firstParam, 'marklessProps', 'const', state, {
		componentId: state.currentComponentId,
		componentName: state.currentComponentName,
		propPath: [],
		bodyMaterializedReads: bodyMaterializedReads(component.block, state),
	});
}

// Body code that runs only while the page renders, where the destructured local already holds the default: seeds and state() initializers.
function bodyMaterializedReads(block: JSXCodeBlock, state: WalkState): ReadonlyArray<SourceSpan> {
	return block.body.flatMap((statement) => {
		if (statement.type === 'VariableDeclaration')
			return statement.declarations.flatMap(({ init }) => {
				const api = getFrameworkApiForCall(init, state.frameworkApiImports);
				return init && (api === 'state' || api === 'storage')
					? [sourceSpan(init, state.filename)]
					: [];
			});
		const expression = statement.type === 'ExpressionStatement' ? statement.expression : null;
		return expression?.type === 'AssignmentExpression' &&
			expression.operator === '=' &&
			expression.left.type === 'MemberExpression'
			? [sourceSpan(expression.right, state.filename)]
			: [];
	});
}

// Whether the analyzer binds the tag's name to a declaration in this file (an import, a component, a prop).
const tagNamesBinding = (node: ElementNode, state: WalkState): boolean =>
	resolvedSymbolAt(state.semantic(), getElementTagNode(node).start) !== null;

/** Whether the tag names a constant of the module. */
function moduleValueTag(node: ElementNode, state: WalkState): boolean {
	const tagName = getElementTagName(node);
	const module = state.semantic();
	const declared = tagName ? module.rootScope.find(tagName)?.id : undefined;
	return declared !== undefined && resolvedSymbolAt(module, getElementTagNode(node).start) === declared;
}

/** Records the edge a component tag opens and returns its id; null for a host tag. */
export function collectComponentEdge(
	node: ElementNode,
	state: WalkState,
	walk: SemanticGraphWalk,
): string | null {
	const tagName = getElementTagName(node);
	if (!tagName || isHostTagName(tagName)) return null;
	if (!state.currentComponentName) return null;

	// A member tag off a local object names that object's component directly.
	const localTarget = tagTarget(node, tagName, state);
	const link = resolveImportedChildComponent(localTarget, state);
	const childComponentName = link.childComponentName;
	const importSource = link.importSource;
	const renderedProp = importSource.importSource ? undefined : tagRenderedProp(getElementTagNode(node), state);
	if (isMemberTagName(childComponentName) && !importSource.importSource) {
		state.graph.diagnostics.push(
			memberTagUnresolvedDiagnostic({
				tagName,
				rootName: memberTagRootName(tagName),
				node,
				filename: state.filename,
			}),
		);
	} else if (!isMemberTagName(tagName) && !importSource.importSource && !tagNamesBinding(node, state)) {
		state.graph.diagnostics.push(
			componentTagUnresolvedDiagnostic({ tagName, node, filename: state.filename }),
		);
	} else if (!importSource.importSource && state.componentsWithoutBlock?.has(tagName)) {
		// Already refused where it is written.
	} else if (!importSource.importSource && !renderedProp && tagNamesValue(node, state)) {
		state.graph.diagnostics.push(
			moduleValueTag(node, state)
				? componentValueTagDiagnostic({ tagName, node, filename: state.filename })
				: componentPickedTagDiagnostic({ tagName, node, filename: state.filename }),
		);
	} else if (link.missingPart && (isMemberTagName(localTarget) || link.missingPart.certain)) {
		state.graph.diagnostics.push(
			memberTagPartMissingDiagnostic({
				tagName,
				partName: link.missingPart.partName,
				importSource: link.missingPart.importSource,
				served: link.missingPart.served,
				isOtherValue: link.missingPart.isOtherValue,
				node,
				filename: state.filename,
			}),
		);
	} else if (isMemberTagName(localTarget) && link.nestedPart) {
		state.graph.diagnostics.push(
			memberTagNestedPartDiagnostic({
				tagName,
				surfacePath: link.nestedPart.surfacePath,
				importSource: link.nestedPart.importSource,
				served: link.nestedPart.served,
				node,
				filename: state.filename,
			}),
		);
	}

	if (renderedProp?.[0] !== undefined)
		state.graph.diagnostics.push(
			componentPropTagDiagnostic({
				tagName,
				componentName: state.currentComponentName,
				propName: renderedProp[0],
				node,
				filename: state.filename,
			}),
		);

	const props = componentPropBindings(node, state, tagName, {
		childComponentName,
		importSource: importSource.importSource,
	});
	const edgeId = `component-edge:${state.nextComponentEdgeId++}`;
	if (state.currentHostNodeId) state.edgeHosts.set(edgeId, state.currentHostNodeId);
	state.graph.componentEdges.push({
		id: edgeId,
		parentComponentName: state.currentComponentName,
		childComponentName,
		...asyncArmPlacement(state),
		...(state.currentCatchBoundaryId ? { catchBoundaryId: state.currentCatchBoundaryId } : {}),
		...importSource,
		sourceSpan: sourceSpan(node, state.filename),
		props,
		children: {
			childCount: componentChildCount(node),
		},
		branchScopeIds: [...state.currentBranchScopeIds],
		branchSiteIds: [...state.currentBranchSiteIds],
		...(state.currentBranchArms.length > 0 ? { branchArms: [...state.currentBranchArms] } : {}),
		keyedRepeatScopeIds: [...state.currentKeyedRepeatScopeIds],
	});

	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const expression = unwrapExpressionContainer(attribute.value);
		if (!expression) continue;

		collectExpressionReads(expression, state);
		walk(expression, state);
	}

	return edgeId;
}

function componentPropBindings(
	node: ElementNode,
	state: WalkState,
	childComponentName: string,
	link?: { readonly childComponentName: string; readonly importSource?: string },
): ReadonlyArray<SemanticComponentPropBinding> {
	// Component-body scope: an unscoped map resolves `checklist` to the shared
	// factory's own local of the same name, which is a different node.
	const scope = componentBodyScope(state);
	const props: SemanticComponentPropBinding[] = [];

	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) {
			const spread = spreadPropBinding(attribute, state, scope, childComponentName);
			if (spread) props.push(spread);
			continue;
		}
		const name = getIdentifierName(attribute.name);
		if (!name) continue;

		const value = attribute.value;
		// `id={selected!}` hands the child the same value as `id={selected}`.
		let expression = plainValue(unwrapExpressionContainer(value));
		let source = expression
			? expressionSource(expression, state.source)
			: expressionSourceOrFallback(value ?? undefined, state.source, 'true');
		const span = expression
			? sourceSpan(expression, state.filename)
			: value
				? sourceSpan(value, state.filename)
				: sourceSpan(attribute, state.filename);
		const expressionSpan = expression ? sourceSpan(expression, state.filename) : undefined;
		const localBindingId = expressionSpan
			? state.resolvedComponentLocalBindingsBySpan.get(
					`${expressionSpan.start}:${expressionSpan.end}`,
				)
			: undefined;
		const localBinding = localBindingId
			? state.componentLocalBindings.get(localBindingId)
			: undefined;
		const named =
			expression && localBinding && isEventAttribute(name)
				? namedHandler(expression, state, name)
				: localBinding?.declaration.writeCount === 1 && localBinding.initializerNode
					? { kind: 'function' as const, node: localBinding.initializerNode }
					: null;
		if (named?.kind === 'unroutable') {
			if (expression && childSpreadsProp(name, link, state, childComponentName))
				state.graph.diagnostics.push(
					handlerReadsRenderLocalDiagnostic({
						handlerLabel: name,
						localName: source,
						handler: expression,
						filename: state.filename,
						unroutable: named,
					}),
				);
			props.push({
				name,
				source,
				kind: 'opaque',
				sourceSpan: span,
				unroutableHandler: { why: named.why, rewrite: named.rewrite },
			});
			continue;
		}
		const factoryCall = named?.kind === 'factory' ? expression : undefined;
		const inRow = state.currentKeyedRepeatScopeIds.length > 0;
		const rowValue = expression && inRow ? rowConstValue(expression, state) : expression;
		const callback =
			rowValue && isFunctionNode(rowValue)
				? rowValue
				: named?.kind === 'function'
					? named.node
					: named?.kind === 'factory'
						? named.returned
						: undefined;

		// `onRetry={reset}` names no local function, so it becomes a callback whose source is `reset`.
		if (!callback && expression) {
			const relayedReset = resetRelay(expression, state);
			if (relayedReset) {
				props.push({
					name,
					source: relayedReset.name,
					kind: 'callback',
					parameters: [],
					sourceSpan: span,
					catchResets: [{ name: relayedReset.name, boundaryId: relayedReset.boundaryId }],
				});
				continue;
			}
		}

		if (callback && isFunctionNode(callback)) {
			const parameterNodes = callback.params;
			const unsupportedParameterReason = callbackParameterUnsupportedReason(parameterNodes);
			if (unsupportedParameterReason) {
				state.graph.diagnostics.push(
					callbackPropArityUnsupportedDiagnostic({
						propName: name,
						parameterCount: parameterNodes.length,
						reason: unsupportedParameterReason,
						callback,
						filename: state.filename,
					}),
				);
				continue;
			}

			// An event callback the child spreads onto its own element becomes a
			// real event record there, so a preventDefault inside it is exactly as
			// browser-critical as one written on a host element - and just as late
			// if it waits for the lazy symbol. Extract it here, refuse it here.
			const syncPolicy = isEventAttribute(name)
				? extractSyncPolicy(callback, state)
				: undefined;
			const hasSyncPolicyCandidate = isEventAttribute(name)
				? hasSyncEventPolicyCandidate(callback) ||
					Boolean(firstDetachedSyncPolicyReference(callback))
				: false;
			const strayCancel = syncPolicy ? uncoveredSyncPolicyCall(name, callback, state) : null;
			const misplacedCancel =
				hasSyncPolicyCandidate && !syncPolicy
					? unextractableSyncPolicyDiagnostic(name, callback, [callback], state)
					: strayCancel
						? secondSyncPolicyCancelDiagnostic(name, strayCancel, state)
						: null;
			if (misplacedCancel && spreadForwardsProp(name, link, state, childComponentName))
				state.graph.diagnostics.push(misplacedCancel);
			else if (misplacedCancel)
				state.relayCancelRefusals.push({
					childComponentName: link?.childComponentName || childComponentName,
					...(link?.importSource ? { importSource: link.importSource } : {}),
					propName: name,
					diagnostic: misplacedCancel,
				});

			const factory = factoryCall
				? factoryHandlerSource(factoryCall, parameterNodes.length, state, name)
				: null;
			if (factoryCall && !factory) continue;
			const moduleCall =
				named?.kind === 'function' && 'moduleName' in named && named.moduleName
					? moduleHandlerCall(named.moduleName, parameterNodes.length)
					: undefined;
			const inlined = factory ?? (moduleCall ? null : inlineHandlerRenderLocals(callback, state, name));
			// A callback named by a body function reads at its definition, which the prop walk never visits.
			if (callback !== expression && !factoryCall && !moduleCall) collectDefinitionReads(callback, state);
			props.push({
				name,
				source: moduleCall?.source ?? inlined?.source ?? expressionSource(callback, state.source),
				kind: 'callback',
				...(NATIVE_FACTS ? nativeStatementsOf(factoryCall ? undefined : callback, state) : {}),
				...(NATIVE_FACTS && !factory
					? {
							nativeParameters: parameterNodes.map(
								(parameter) => getIdentifierName(parameter) ?? '',
							),
						}
					: {}),
				...(inlined?.definitionSpans.length
					? { definitionSpans: inlined.definitionSpans }
					: {}),
				...(inlined?.spellings ? { spellings: inlined.spellings } : {}),
				parameters: (factory ?? moduleCall)
					? (factory ?? moduleCall)!.parameters
					: parameterNodes.map((parameter) => parameterBindingSource(parameter, state.source)),
				sourceSpan: sourceSpan(factoryCall ?? callback, state.filename),
				...(hasSyncPolicyCandidate ? { hasSyncPolicyCandidate } : {}),
				...(syncPolicy ? { syncPolicy } : {}),
				...eventFieldReadsField(
					callback,
					isEventAttribute(name) ? normalizeEventName(name) : '',
					undefined,
					state,
				),
				...(isEventAttribute(name) ? refillField(factoryCall ? undefined : callback, normalizeEventName(name), null, state) : {}),
				...(handlerMayReturnPromise(callback)
					? {
							returnsPromise: true as const,
							...(state.currentCatchBoundaryId
								? { catchBoundaryId: state.currentCatchBoundaryId }
								: {}),
						}
					: {}),
				...(inlined?.catchResets.size
					? {
							catchResets: [...inlined.catchResets].map(
								([resetName, boundaryId]) => ({
									name: resetName,
									boundaryId,
								}),
							),
						}
					: {}),
			});
			continue;
		}

		// A received handler handed on as is (`onClick={onPress}`) runs as this instance's `(event) => onPress?.(event)` would.
		const relayed =
			expression && isEventAttribute(name)
				? relayedHandlerSource(expression, scope, state)
				: undefined;
		if (relayed && childSpreadsProp(name, link, state, childComponentName)) {
			props.push({
				name,
				source: relayed.source,
				kind: 'callback',
				parameters: [relayed.parameter],
				relays: relayed.propName,
				sourceSpan: span,
			});
			continue;
		}

		// The child's element hands a method given this way the event alone.
		const method =
			expression && isEventAttribute(name) && childSpreadsProp(name, link, state, childComponentName)
				? sharedMethodCall(expression, 1, state)
				: null;
		if (method) {
			props.push({
				name,
				...method,
				kind: 'callback',
				sourceSpan: span,
				returnsPromise: true,
				...(state.currentCatchBoundaryId ? { catchBoundaryId: state.currentCatchBoundaryId } : {}),
			});
			continue;
		}

		const authored = expression;
		if (rowValue && rowValue !== authored) {
			expression = rowValue;
			source = expressionSource(rowValue, state.source);
		}

		// A class on a child tag reaches the DOM through the child's rest spread, so
		// the caller's scoped selectors match it only if the scope crosses the edge.
		if (name === 'class' && state.currentStyleScopeClass) {
			const scoped = scopedCallSiteClass(expression, source, state, scope);
			if (scoped) {
				props.push({ ...scoped, sourceSpan: span });
				continue;
			}
		}

		// The enclosing family's instance answers through its own return map, so
		// `checklist.allChecked` reaches the computed rather than a state member.
		// An enclosing `@for` row binding goes first, the way markup residues
		// already read it: the row owns that name, so neither resolver may answer
		// for it. Without this a loop item named like some widget local resolves
		// to that local's cell, and every row sends the same value to its child.
		// The instance local must be THIS component's: a same-named local declared
		// in a sibling component is not in scope here (defect 46).
		const caught = expression ? catchErrorPropScope(expression, scope, state) : null;
		const propScope = caught?.scope ?? scope;
		const readSource = memberReadPath(expression) ?? source;
		const graph = repeatRowBindsName(readSource, state)
			? null
			: (resolveGraphPath(readSource, propScope.bindings, propScope.aliases) ??
				resolveSharedInstanceGraphPath(readSource, state.graph, state.currentComponentName));
		if (graph) {
			if (
				caught &&
				!caught.keep(
					[
						{
							node: expression!,
							reads: [{ graphNodeId: graph.binding.id, path: graph.path }],
							instanceofs: caught.instanceofs,
							fields: caught.fields,
						},
					],
					childComponentName,
				)
			)
				continue;
			// `aria-labelledby={headingEl}` names an element the PARENT renders, so
			// what crosses the edge is the id minted for it, not the handle. Sent as
			// an ordinary graph reference the child receives a DOM object and writes
			// an IDREF that names nothing. The matching record - and the mint on the
			// referenced element - is collected in collect-elements.
			if (
				isIdrefAttribute(name) &&
				graph.binding.kind === 'element' &&
				graph.path.length === 0
			) {
				props.push({
					name,
					source,
					kind: 'element-handle-id',
					graphNodeId: graph.binding.id,
					path: [],
					sourceSpan: span,
				});
				continue;
			}
			props.push({
				name,
				// Later passes resolve this spelling again: as authored (`a?.b`), they would find no path in it.
				source: readSource,
				kind: 'graph-reference',
				graphNodeId: graph.binding.id,
				graphBindingKind: graph.binding.kind,
				path: graph.path,
				sourceSpan: span,
				...(NATIVE_FACTS ? nativeExpressionOf(expression, state) : {}),
			});
			continue;
		}

		// A recombined expression at the edge - `list.value.includes(item.value)` -
		// resolves to no single node, so without a computed of its own the child is
		// seeded once and never hears about the group again; a props-only one (`depth - 1`)
		// moves when the parent's value does. `!board.wide` is the same recombination behind one operator, and leaving it
		// out sent it to the refusal below instead of the route it already had.
		// A scoped class joins its value with the scope, so an array or object there stays opaque.
		const scopedClass = name === 'class' && !!state.currentStyleScopeClass;
		const options = { ...PROP_READ_OPTIONS, literalBranches: !scopedClass };
		const composite = expression
			? (collectCompositeTemplateExpression(expression, state, { scope: propScope, ...options }) ??
				(scopedClass || holdsFunctionValue(expression)
					? null
					: (collectLiteralTemplateExpression(expression, state, options) ??
						liftRenderLocalComposite(expression, state, options, true))))
			: null;
		if (composite) {
			if (
				caught &&
				!caught.keep(
					[
						{
							node: expression!,
							reads: computedReads(composite.graphNodeId, state),
							instanceofs: caught.instanceofs,
							fields: caught.fields,
						},
					],
					childComponentName,
				)
			)
				continue;
			props.push({
				name,
				source,
				kind: 'graph-reference',
				graphNodeId: composite.graphNodeId,
				graphBindingKind: 'computed',
				path: [],
				sourceSpan: span,
				...(NATIVE_FACTS ? nativeExpressionOf(expression, state) : {}),
			});
			continue;
		}

		const literal = serializableLiteralValue(expression);
		const written = expression && !literal.known ? rowConstsWritten(expression, state) : undefined;
		const definitions = written?.definitions ?? [];
		// A function handed over is only read when it runs.
		const locals =
			!expression || expression.type === 'Identifier' || isFunctionNode(expression)
				? 'first-value'
				: bodyLocalReads(expression, state);
		const unrouted =
			!literal.known &&
			expression &&
			name !== 'attach' &&
			(locals === 'live' ||
				readsUnroutedGraphCell(expression, state, scope, options, locals !== 'first-value') ||
				definitions.some((definition) => readsUnroutedGraphCell(definition, state, scope, options, true)));
		const rowFollows =
			expression && !literal.known && !caught && name !== 'attach'
				? rowFollowing(expression, definitions, state, unrouted === true)
				: undefined;
		if (expression && ((inRow && written === null) || (unrouted && !rowFollows))) {
			state.graph.diagnostics.push(
				componentPropExpressionUnsupportedDiagnostic({
					propName: name,
					source: expressionSource(authored!, state.source),
					childComponentName,
					node: authored!,
					filename: state.filename,
				}),
			);
			continue;
		}
		if (written) source = written.source;
		// A class no computed could carry - a `@for` row read, a local the graph
		// does not own - still owes the scope, so it rides the expression itself.
		const opaqueSource =
			name === 'class' && state.currentStyleScopeClass
				? scopedClassSource(source, state.currentStyleScopeClass)
				: source;
		if (literal.known) {
			props.push({
				name,
				source,
				kind: 'serializable',
				value: literal.value,
				sourceSpan: span,
			});
			continue;
		}
		const constant =
			expression && opaqueSource === source ? constantPropValue(expression as Node, state) : null;
		const lifted =
			expression && opaqueSource === source && !constant?.value.ok
				? (liftArmModuleValue(expression, state) ??
					liftArmRenderLocalValue(expression, state))
				: null;
		if (lifted) {
			props.push({
				name,
				source,
				kind: 'graph-reference',
				graphNodeId: lifted.graphNodeId,
				graphBindingKind: 'computed',
				path: [],
				sourceSpan: span,
				...(NATIVE_FACTS ? nativeExpressionOf(expression, state) : {}),
			});
			continue;
		}
		const rowRead =
			expression && opaqueSource === source ? rowItemRead(expression as Node, state) : null;
		const fixedValue =
			!rowRead && !rowFollows && !constant?.value.ok && expression ? fixedPropValue(expression, state) : null;
		const handled = rowFollows && childHandlerProps(state, childComponentName, link?.importSource);
		const handlerValue =
			expression && (handled?.has(name) || handled?.has(EVERY_PROP)) ? rowHandlerValue(expression, state) : null;
		props.push({
			name,
			source: opaqueSource,
			kind: 'opaque',
			sourceSpan: span,
			...(rowRead ? { rowRead } : {}),
			...(!rowRead && expression && [expression, ...definitions].some((read) => readsRowItem(read, state))
				? { readsRow: true as const }
				: {}),
			...(rowFollows ? { rowFollows } : {}),
			...(expression && opaqueSource === source && readsRowKeyOnly(expression as Node, state)
				? { rowKeyText: true as const }
				: {}),
			...(handlerValue ? { handlerValue } : {}),
			...(fixedValue ? { fixedValue: true as const, ...fixedValue } : {}),
			...(NATIVE_FACTS ? nativeExpressionOf(expression, state) : {}),
			...(constant?.value.ok ? { buildTimeValue: { value: constant.value.value } } : {}),
			...(constant && constant.importedConstants.length > 0
				? { importedConstants: constant.importedConstants }
				: {}),
		});
	}

	return props;
}

/** The `@for` whose rows are drawn again when this value of theirs (`selectedId === item.id`) changes, if its record can say so. */
function rowFollowing(
	expression: Node,
	definitions: ReadonlyArray<Node>,
	state: WalkState,
	readsState: boolean,
): { readonly repeatId: string; readonly readsState?: true } | undefined {
	const repeatId = state.currentKeyedRepeatScopeIds.at(-1);
	if (!repeatId || (NATIVE_FACTS && state.nativeFacts)) return undefined;
	const read = [expression, ...definitions];
	if (rowItemRead(expression, state) || !read.some((node) => readsRowItem(node, state))) return undefined;
	if (read.some((node) => holdsFunctionValue(node) || holdsMarkupOrWrite(node))) return undefined;
	for (const node of read) collectRowLocalReads(node, state, 'component-prop');
	return { repeatId, ...(readsState ? { readsState: true } : {}) };
}

const PROP_READ_OPTIONS: CompositeReadOptions = {
	methodCalls: true,
	unaryOperators: true,
	throughTypeAssertions: true,
	arrowArguments: true,
	workedOutMembers: true,
};

// `{ label, onPick: () => … }`: a computed's value is sent with the page, and a function cannot be.
function holdsFunctionValue(node: Node): boolean {
	const value = unwrapTypeAssertion(node);
	if (isFunctionNode(value)) return true;
	if (value.type === 'ParenthesizedExpression' || value.type === 'SpreadElement')
		return holdsFunctionValue(value.type === 'SpreadElement' ? value.argument : value.expression);
	if (value.type === 'ConditionalExpression')
		return holdsFunctionValue(value.consequent) || holdsFunctionValue(value.alternate);
	if (value.type === 'LogicalExpression') return holdsFunctionValue(value.left) || holdsFunctionValue(value.right);
	if (value.type === 'ArrayExpression') return asNodes(value.elements).some(holdsFunctionValue);
	return (
		value.type === 'ObjectExpression' &&
		value.properties.some((property) =>
			property.type === 'SpreadElement' ? holdsFunctionValue(property) : property.method || holdsFunctionValue(property.value),
		)
	);
}

/**
 * The call-site `class` with the calling component's hash class composed in.
 * A literal composes at build time; a dynamic value is only known at runtime, so
 * the scope rides in a computed of its own - a graph-reference prop carries a
 * node id and nothing beside it. Null when neither shape fits, and the caller
 * keeps the unscoped binding rather than dropping the prop.
 */
function scopedCallSiteClass(
	valueNode: Node | undefined,
	source: string,
	state: WalkState,
	scope: GraphReadScope,
): SemanticComponentPropBinding | null {
	const styleScopeClass = state.currentStyleScopeClass;
	if (!valueNode || !styleScopeClass) return null;

	if (valueNode.type === 'Literal') {
		if (typeof valueNode.value !== 'string') return null;
		const value = scopedClassValue(valueNode.value, styleScopeClass);
		return { name: 'class', source: JSON.stringify(value), kind: 'serializable', value };
	}

	const readSources = pureCompositeReadSources(valueNode, state, { methodCalls: true });
	if (!readSources) return null;
	const composed = mintTemplateExpressionComputed(
		scopedClassSource(source, styleScopeClass),
		readSources,
		state,
		scope,
	);
	if (!composed) return null;
	return {
		name: 'class',
		source,
		kind: 'graph-reference',
		graphNodeId: composed.graphNodeId,
		graphBindingKind: 'computed',
		path: [],
	};
}

/** The authored class expression with the scope class joined onto its runtime value. */
function scopedClassSource(source: string, styleScopeClass: string): string {
	return `[${source}, ${JSON.stringify(styleScopeClass)}].filter(Boolean).join(' ')`;
}

/**
 * `{...rest}` written on a child COMPONENT tag. What crosses the edge is the
 * props object this component was handed, minus the names its own signature
 * destructured out of the rest binding - a build-time fact of the signature, not
 * of what any consumer passes. Anything else spread onto a component tag is
 * refused rather than dropped: the child would render without it and nothing
 * would say so.
 */
function spreadPropBinding(
	{ argument: expression }: JSXSpreadAttribute,
	state: WalkState,
	scope: GraphReadScope,
	childComponentName: string,
): SemanticComponentPropBinding | null {
	const source = expressionSource(expression, state.source);
	const span = sourceSpan(expression, state.filename);
	const resolved = resolveGraphPath(source, scope.bindings, scope.aliases);
	if (!resolved || resolved.binding.kind !== 'prop') {
		state.graph.diagnostics.push(
			componentSpreadUnsupportedDiagnostic({
				source,
				childComponentName,
				node: expression,
				filename: state.filename,
			}),
		);
		return null;
	}
	return {
		name: `...${source}`,
		source,
		kind: 'spread',
		graphNodeId: resolved.binding.id,
		path: resolved.path,
		// A rest binding excludes whole names, so only the one-segment paths name
		// something a spread could have carried.
		excludeNames: (scope.aliases.get(source)?.excludedPaths ?? []).flatMap((excluded) =>
			excluded.length === 1 && excluded[0] !== undefined ? [excluded[0]] : [],
		),
		...(span ? { sourceSpan: span } : {}),
	};
}

function componentImportSource(
	childComponentName: string,
	state: WalkState,
): Pick<SemanticComponentEdge, 'importSource' | 'importKind' | 'importedName' | 'importedMemberPath'> {
	// Member tags resolve through their root identifier (`checkbox` in `checkbox.root`).
	const localName = memberTagRootName(childComponentName);
	const imported = state.graph.moduleImports.find((item) => item.localName === localName);
	const memberPath = memberTagPropertyPath(childComponentName);
	return imported
		? {
				importSource: imported.source,
				importKind: imported.kind,
				importedName: imported.importedName,
				...(memberPath.length > 0 ? { importedMemberPath: memberPath } : {}),
			}
		: {};
}

// Maps a tag's local name (aliased import or barrel member path) to the component its module declares.
export function resolveImportedChildComponent(
	localTarget: string,
	state: WalkState,
): {
	readonly childComponentName: string;
	readonly importSource: Pick<
		SemanticComponentEdge,
		'importSource' | 'importKind' | 'importedName'
	>;
	readonly missingPart?: {
		readonly partName: string;
		readonly importSource: string;
		readonly served: ReadonlyArray<string>;
		readonly certain: boolean;
		/** The module does export this name, as a value that is not a component it declares. */
		readonly isOtherValue: boolean;
	};
	readonly nestedPart?: {
		readonly surfacePath: ReadonlyArray<string>;
		readonly importSource: string;
		readonly served: ReadonlyArray<string>;
	};
} {
	const importSource = componentImportSource(localTarget, state);
	const unresolved = { childComponentName: localTarget, importSource };
	if (!importSource.importSource) return unresolved;
	const moduleInterface = state.importedModuleInterfaces[importSource.importSource];
	if (!moduleInterface) return unresolved;

	const exportPath = componentExportPath(localTarget, importSource);
	const linked = linkedComponentTarget(localTarget, importSource, moduleInterface);
	if (linked) {
		return {
			childComponentName: linked.componentName,
			importSource: {
				importSource: linked.source,
				importKind: linked.importKind,
				...(linked.importedName ? { importedName: linked.importedName } : {}),
			},
		};
	}

	const missingPart = (partName: string) => ({
		partName,
		importSource: importSource.importSource!,
		served: servedComponentNames(moduleInterface),
		isOtherValue:
			moduleInterface.otherExports?.includes(exportPath.length > 1 ? 'default' : partName) === true,
		// A plain module can export a component this compiler never sees; one that serves components of its own cannot.
		certain:
			moduleInterface.render.components.length > 0 &&
			!moduleInterface.exports.some((entry) => entry.exportName === partName) &&
			!moduleInterface.reexports?.some((entry) => ['*', partName].includes(entry.exportName)),
	});
	if (exportPath.length !== 1) {
		// The module surface IS the default export, so a default import spends its
		// first segment reaching the surface rather than walking into it.
		const surfacePath = exportPath[0] === 'default' ? exportPath.slice(1) : exportPath;
		// A module that serves components of its own is a compiled .tsui surface,
		// and that surface is flat. A plain barrel serves none, so a path it has
		// not linked yet stays deferred instead of failing for compile order.
		if (surfacePath.length > 1 && moduleInterface.render.components.length > 0) {
			return {
				...unresolved,
				nestedPart: {
					surfacePath,
					importSource: importSource.importSource,
					served: servedComponentNames(moduleInterface),
				},
			};
		}
		// `export default { Row: Card }` stands where the surface would, and names no component to the build.
		const [partName] = surfacePath;
		return surfacePath.length === 1 && moduleInterface.otherExports?.includes('default')
			? { ...unresolved, missingPart: missingPart(partName!) }
			: unresolved;
	}
	const declared = componentExportedAs(moduleInterface, exportPath[0]!);
	if (declared)
		return {
			childComponentName: declared.componentName,
			importSource:
				declared.exportName === exportPath[0] &&
				(importSource.importKind !== 'namespace' || declared.exportName === declared.componentName)
					? importSource
					: { importSource: importSource.importSource, ...componentImport(declared) },
		};
	// The module answered and does not serve this name, so the miss is a fact
	// rather than a link that has not happened yet.
	return {
		...unresolved,
		missingPart: missingPart(exportPath[0]!),
	};
}

// True when the child writes this prop onto one of its own elements through a
// `{...rest}` spread - the only shape where a consumer callback becomes a real
// event record with no handler of the child's own around it. A same-module
// child answers `false`: its interface is built by the end of this compile, so
// the walk cannot read it yet, and a guess here would refuse working code.
function spreadForwardsProp(
	propName: string,
	link: { readonly childComponentName: string; readonly importSource?: string } | undefined,
	state: WalkState,
	fallbackChildName: string,
): boolean {
	if (!link?.importSource) return false;
	const moduleInterface = state.importedModuleInterfaces[link.importSource];
	if (!moduleInterface) return false;
	const childName = link.childComponentName || fallbackChildName;
	const spreadHosts =
		moduleInterface.render.components.find((component) => component.componentName === childName)
			?.spreadHosts ?? [];

	return spreadHosts.some(
		(spread) =>
			!spread.destructuredNames.includes(propName) && !spread.excludeNames.includes(propName),
	);
}

/** A received prop handed to an event attribute as is (`onClick={onPress}`), rewritten as the instance's `(event) => onPress?.(event)`. */
export function receivedHandlerRelay(
	expression: Node,
	state: WalkState,
): { readonly source: string; readonly parameter: string; readonly propName: string } | undefined {
	return relayedHandlerSource(expression, componentBodyScope(state), state);
}

function componentBodyScope(state: WalkState): GraphReadScope {
	return {
		bindings: graphBindingMap(
			state.graph,
			state.currentSharedDefinitionId ?? null,
			state.currentComponentName,
		),
		aliases: semanticAliasMap(
			state.graph,
			state.currentSharedDefinitionId ?? null,
			state.currentComponentName,
		),
	};
}

function relayedHandlerSource(
	expression: Node,
	scope: GraphReadScope,
	state: WalkState,
): { readonly source: string; readonly parameter: string; readonly propName: string } | undefined {
	const source =
		expression.type === 'Identifier'
			? getIdentifierName(expression)
			: staticPropsMember(expression);
	if (!source) return undefined;
	const root = source.split('.')[0]!;
	if (repeatRowBindsName(root, state)) return undefined;
	const graph = resolveGraphPath(source, scope.bindings, scope.aliases);
	if (graph?.binding.kind !== 'prop' || graph.path.length !== 1) return undefined;
	const parameter = source === 'event' ? 'domEvent' : 'event';
	return {
		source: `(${parameter}) => ${source}?.(${parameter})`,
		parameter,
		propName: graph.path[0]!,
	};
}

/** `props.onClick`: one static member read off an identifier, the props object read without destructuring. */
function staticPropsMember(expression: Node): string | undefined {
	if (!is.StaticMemberExpression(expression) || expression.optional) return undefined;
	const { object, property } = expression;
	return object.type === 'Identifier' ? `${object.name}.${property.name}` : undefined;
}

function childSpreadsProp(
	propName: string,
	link: { readonly childComponentName: string; readonly importSource?: string } | undefined,
	state: WalkState,
	fallbackChildName: string,
): boolean {
	if (link?.importSource) return spreadForwardsProp(propName, link, state, fallbackChildName);
	const childName = link?.childComponentName || fallbackChildName;
	for (const statement of state.semantic().program.body) {
		const component = getComponentFunction(statement);
		if (component?.name !== childName) continue;
		const signature = propsRestSignature(component.node);
		return Boolean(signature && !signature.destructuredNames.has(propName));
	}
	return false;
}

function servedComponentNames(
	moduleInterface: WalkState['importedModuleInterfaces'][string],
): ReadonlyArray<string> {
	return moduleInterface.render.components.flatMap((candidate) =>
		[candidate.exportName, ...(candidate.otherExportNames ?? [])].filter((name) => name !== undefined),
	);
}

function componentChildCount(node: ElementNode): number {
	return node.children.filter((child: Node) => !isIgnorableJsxTextNode(child)).length;
}

const DEFAULT_OR_REST = ['AssignmentPattern', 'RestElement'] as const;

function callbackParameterUnsupportedReason(
	parameters: ReadonlyArray<FunctionParameter>,
): string | null {
	if (parameters.length > 1) return 'it declares more than one parameter';
	const [parameter] = parameters;
	if (!parameter || parameter.type === 'Identifier') return null;
	if (parameter.type === 'ObjectPattern')
		return parameter.properties.some(
			(property) =>
				property.type === 'RestElement' || property.value.type === 'AssignmentPattern',
		)
			? 'its top-level object pattern contains a default or rest binding'
			: null;
	if (parameter.type === 'ArrayPattern')
		return parameter.elements.some((element) => is.oneOf(element, DEFAULT_OR_REST))
			? 'its top-level array pattern contains a default or rest binding'
			: null;
	return 'its parameter uses a default or rest binding';
}

function serializableLiteralValue(
	node: Node | undefined,
): { readonly known: true; readonly value: unknown } | { readonly known: false } {
	if (!node) return { known: true, value: true };
	if (node.type !== 'Literal') return { known: false };

	return { known: true, value: node.value };
}

function asyncArmPlacement(state: WalkState): SemanticAsyncArmPlacement {
	return state.currentAsyncBoundaryId
		? {
				asyncBoundaryId: state.currentAsyncBoundaryId,
				asyncBoundaryArm: state.currentAsyncBoundaryArm ?? 0,
			}
		: {};
}

function nativeExpressionOf(
	expression: Node | undefined,
	state: WalkState,
): { nativeExpression?: SemanticExpression } {
	const nativeExpression = expression && state.nativeFacts && nativeCollectors(state.nativeFacts).expression(expression);
	return nativeExpression ? { nativeExpression } : {};
}

function nativeStatementsOf(
	callback: Node | undefined,
	state: WalkState,
): { nativeStatements?: ReadonlyArray<SemanticHandlerStatement> } {
	const nativeStatements = callback && state.nativeFacts && nativeCollectors(state.nativeFacts).handlerStatements(callback);
	return nativeStatements ? { nativeStatements } : {};
}
