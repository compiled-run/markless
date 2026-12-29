import type { Expression, Node, VariableDeclarator } from '@markless/yuku/yuku';
import { jsonSourceWithNonFiniteNumbers, STORAGE_RENDER_CONTEXT_READER } from '@markless/serializer';
import type {
	PublicRenderModuleInput,
	SemanticElementRosterCount,
	SemanticElementRosterPosition,
} from '../../artifacts.ts';
import { leadingName, namesIn } from '../../artifact-helpers/names.ts';
import { childNodes, getIdentifierName, walkNode, type FunctionNode } from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { expressionSource } from '../../ast/source.ts';
import { authoredPlace, definitionPlace } from './authored-place.ts';
import {
	stripAuthoredExpression,
	stripAuthoredStatements,
	strippedExpressionSource,
} from './authored-strip.ts';
import { codeBlockOf, isIgnorableJsxTextNode as isIgnorableTextNode } from '../../ast/tsrx.ts';
import {
	findSharedInstance,
	resolveSharedInstanceGraphPath,
	sharedCallbackSlotGraphNodeId,
	sharedDefinitionIdOf,
	sharedInstanceVisibleFrom,
} from '../semantic-graph/collect-shared.ts';
import { sharedInstanceValuesMapSource } from './shared-seed-pass.ts';
import { splitStaticGraphPath } from '../../artifact-helpers/graph-paths.ts';
import { sharedInstanceBodyLines, sharedInstancePreludeLines } from './residue-reader.ts';
import type { PublicRenderRoot } from './types.ts';
import { isRootStatement } from './template.ts';

type GraphBinding = PublicRenderModuleInput['semanticGraph']['graphBindings'][number];
const loweredFrameworkCalls = new Set(['computed', 'element', 'handler', 'storage']);

// Same-named cells in sibling parts are distinct bindings, so a rendering
// component only ever sees its own declaration plus the module-scope ones, never
// what a shared() factory declares inside itself.
function componentBindingMap(
	input: PublicRenderModuleInput,
	kind: GraphBinding['kind'],
	componentName: string,
): Map<string, GraphBinding> {
	const bindings = new Map<string, GraphBinding>();
	for (const binding of input.semanticGraph.graphBindings) {
		if (binding.kind !== kind || binding.sharedDefinitionId !== undefined) continue;
		if (binding.componentName !== undefined && binding.componentName !== componentName) continue;
		bindings.set(binding.name, binding);
	}
	return bindings;
}

export type BodySharedComputed = {
	readonly graphNodeIds: ReadonlyArray<string>;
	readonly lines: ReadonlyArray<string>;
	/** A `computed()` in the body reads one, so all derive above it and not with the render lines. */
	readonly readByComputed: boolean;
};

export function renderBodyLines(
	input: PublicRenderModuleInput,
	rootInfo: PublicRenderRoot,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	rootLines: ReadonlyArray<string>,
	sharedComputed?: BodySharedComputed,
): string[] {
	const stateBindings = componentBindingMap(input, 'state', rootInfo.componentName);
	const body = codeBlockOf(rootInfo.component);
	const bodyNames = new Set(body ? childNodes(body).flatMap(declaredNames) : []);
	// A module-scope storage() cell is read per request, so each render shadows the module's fallback local.
	const moduleStorageLines = [
		...[...stateBindings.values()].flatMap((binding) =>
			binding.storage &&
			binding.componentName === undefined &&
			binding.sharedDefinitionId === undefined &&
			!bodyNames.has(binding.name)
				? [
						`let ${binding.name} = ${stateValueFunctionName}(${stateValuesName}, ${statePayloadName}, ${JSON.stringify(binding.id)}, ${storageInitializerSource(binding)});`,
					]
				: [],
		),
		// A shared() factory's storage() cell is reached only through the instance, so it binds no local.
		...[
			...new Map(
				input.semanticGraph.graphBindings.flatMap((binding) =>
					binding.storage && binding.sharedDefinitionId !== undefined
						? [[binding.id, binding] as const]
						: [],
				),
			).values(),
		].map(
			(binding) =>
				`${stateValueFunctionName}(${stateValuesName}, ${statePayloadName}, ${JSON.stringify(binding.id)}, ${storageInitializerSource(binding)});`,
		),
	];
	if (!body) return indentLines([...moduleStorageLines, ...rootLines]);

	const computedBindings = componentBindingMap(input, 'computed', rootInfo.componentName);
	const sharedInstanceNames = sharedInstanceLocalNames(input.semanticGraph, rootInfo.componentName);
	const lines: string[] = [...moduleStorageLines];
	const carried: Node[] = [];
	const dropped: Array<{ readonly at: number; readonly names: ReadonlyArray<string> }> = [];
	const stateChanges = (input.semanticGraph.bodyStateChanges ?? []).filter(
		({ componentName }) => componentName === rootInfo.componentName,
	);
	const derived: { readonly binding: GraphBinding; readonly value: string }[] = [];
	let emittedRoot = false;
	const bodySharedComputedLines = sharedComputed?.readByComputed ? sharedComputed.lines : [];
	let derivedSharedComputed = bodySharedComputedLines.length === 0;
	const rootStatements = childNodes(body).filter((statement) =>
		isRootStatement(rootInfo.component, rootInfo.root, statement),
	);
	// The render runs these once their async values settle, after the async registry exists.
	const responseStatementStarts = new Set(
		(input.semanticGraph.responseStatements ?? []).flatMap((statement) =>
			statement.componentName === rootInfo.componentName ? [statement.sourceSpan.start] : [],
		),
	);
	const asyncParts = input.semanticGraph.asyncPartDeclarators ?? [];
	for (const written of childNodes(body)) {
		const statement = withoutAsyncParts(written, asyncParts);
		if (!statement || isIgnorableTextNode(statement)) continue;
		if (responseStatementStarts.has(statement.start)) continue;
		if (rootStatements.includes(statement)) {
			if (statement !== rootStatements.at(-1)) continue;
			if (!derivedSharedComputed) {
				lines.push(...bodySharedComputedLines);
				derivedSharedComputed = true;
			}
			lines.push(...rootLines);
			emittedRoot = true;
			continue;
		}

		const stateLine = stateDeclarationLine(
			statement,
			stateBindings,
			stateValueFunctionName,
			stateValuesName,
			statePayloadName,
			input,
		);
		if (stateLine) {
			lines.push(stateLine);
			continue;
		}
		const helperLine = helperStateDeclarationLine(
			statement,
			rootInfo.componentName,
			input.semanticGraph.aliases ?? [],
			stateBindings,
			stateValueFunctionName,
			stateValuesName,
			statePayloadName,
			input,
		);
		if (helperLine) {
			lines.push(helperLine);
			continue;
		}
		const computed = computedDeclaration(
			statement,
			computedBindings,
			input,
			stateValuesName,
			rootInfo.componentName,
		);
		if (computed) {
			// The local is evaluated here, so a factory computed it reads has to be
			// derived above it — the render lines run too late for this read.
			if (!derivedSharedComputed) {
				lines.push(...bodySharedComputedLines);
				derivedSharedComputed = true;
			}
			const { binding, value } = computed;
			derived.push(computed);
			const kind = stateChanges.length > 0 ? 'let' : (binding.declarationKind ?? 'const');
			lines.push(`${kind} ${binding.name} = ${value};`);
			continue;
		}
		if (isLoweredFrameworkDeclaration(statement)) continue;
		if (
			isSharedInstanceDeclaration(statement, sharedInstanceNames) ||
			isSharedInstancePathAliasDeclaration(
				statement,
				input.semanticGraph.aliases ?? [],
				sharedInstanceNames,
				rootInfo.componentName,
			)
		) {
			dropped.push({ at: lines.length, names: boundNames(statement) });
			continue;
		}

		const seedLine = sharedStateSeedLine(
			statement,
			input,
			stateValueFunctionName,
			stateValuesName,
			statePayloadName,
			rootInfo.componentName,
		);
		if (seedLine) {
			lines.push(seedLine);
			continue;
		}
		// The instance local is gone here; state-lowering already failed the compile.
		if (isSharedInstanceAssignment(statement, input, sharedInstanceNames)) continue;

		const source =
			statement === written || statement.type !== 'VariableDeclaration'
				? expressionSource(statement, input.source.source)
				: `${statement.kind} ${statement.declarations.map((each) => expressionSource(each, input.source.source)).join(', ')};`;
		if (source) {
			carried.push(statement);
			lines.push(
				stripAuthoredStatements(source, {
					filename: input.source.filename,
					what: 'a component-body statement carried into the SSR module',
					...authoredPlace(input, statement.start),
				}),
			);
		}
		const change = stateChanges.find(({ start }) => start === statement.start);
		if (change) lines.push(...derivedAgainLines(derived, change.graphNodeIds));
	}
	if (!emittedRoot) {
		if (!derivedSharedComputed) lines.push(...bodySharedComputedLines);
		lines.push(...rootLines);
	}
	const taken = new Set([...calledNames(carried), ...carried.flatMap(boundNames)]);
	const shared = sharedInstanceBodyLines(
		input.semanticGraph,
		rootInfo.componentName,
		carried.map((statement) => expressionSource(statement, input.source.source)).join('\n'),
		(graphNodeId, path) =>
			`marklessSsrReadPublicPath(${stateValuesName}.get(${JSON.stringify(graphNodeId)}), ${JSON.stringify(path)})`,
	).filter(({ name }) => !taken.has(name));
	const readsComputed = new Set(
		shared.flatMap(({ name, graphNodeId }) =>
			graphNodeId !== undefined && sharedComputed?.graphNodeIds.includes(graphNodeId) ? [name] : [],
		),
	);
	const firstComputedRead = dropped.find(({ names }) => names.some((name) => readsComputed.has(name)));
	for (const place of [...dropped].reverse())
		lines.splice(
			place.at,
			0,
			...(place === firstComputedRead ? (sharedComputed?.lines ?? []) : []),
			...shared.flatMap(({ name, line }) => (place.names.includes(name) ? [line] : [])),
		);
	const declared = new Set(dropped.flatMap(({ names }) => names));
	// A definition read under its own name has no declaration in the body.
	lines.splice(
		moduleStorageLines.length,
		0,
		...shared.flatMap(({ name, line }) => (declared.has(name) ? [] : [line])),
	);
	return indentLines(lines);
}

// A body constant that names a part of an async value has nothing to name while the body runs.
function withoutAsyncParts(statement: Node, parts: ReadonlyArray<number>): Node | null {
	if (statement.type !== 'VariableDeclaration') return statement;
	const declarations = statement.declarations.filter(({ start }) => !parts.includes(start));
	if (declarations.length === statement.declarations.length) return statement;
	return declarations.length > 0 ? { ...statement, declarations } : null;
}

function boundNames(statement: Node): string[] {
	return statement.type === 'VariableDeclaration'
		? statement.declarations.flatMap(({ id }) => patternIdentifiers(id).map(({ name }) => name))
		: [];
}

function calledNames(statements: ReadonlyArray<Node>): ReadonlySet<string> {
	const names = new Set<string>();
	for (const statement of statements)
		walkNode(statement, (node) => {
			if (node.type === 'CallExpression' && node.callee.type === 'Identifier') names.add(node.callee.name);
		});
	return names;
}

// `s.disabled = disabled` in a component body seeds the widget's shared
// instance: the assigned value replaces the factory initial for this render, so
// the emitted body sets the graph node instead of an absent local.
function sharedStateSeedLine(
	statement: Node,
	input: PublicRenderModuleInput,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	componentName: string,
): string | null {
	if (statement.type !== 'ExpressionStatement') return null;
	const assignment = statement.expression;
	if (assignment.type !== 'AssignmentExpression' || assignment.operator !== '=') return null;

	const target = expressionSource(assignment.left, input.source.source);
	const resolved = resolveSharedInstanceGraphPath(target, input.semanticGraph, componentName);
	if (!resolved) {
		return callbackSlotSeedLine(
			target,
			input,
			stateValueFunctionName,
			stateValuesName,
			statePayloadName,
			componentName,
		);
	}

	const value = strippedExpressionSource(assignment.right,input.source.source, {
		filename: input.source.filename,
		what: 'a shared-state seed value',
		...authoredPlace(input, assignment.right.start),
	});
	const read = `${stateValuesName}.get(${JSON.stringify(resolved.binding.id)})`;
	// The seed writes the served payload too: resume never re-runs the body, so a
	// payload left holding the factory initial resumes a value nobody rendered.
	// An assignment always assigns: an omitted prop with no destructuring default
	// writes undefined, exactly as the same statement would in plain JavaScript.
	const id = JSON.stringify(resolved.binding.id);
	return `{ const marklessSharedSeed = (${value}); ${stateValueFunctionName}(${stateValuesName}, ${statePayloadName}, ${id}, ${seedValueSource(read, resolved.path, 'marklessSharedSeed')});${appWideSeedSource(input, resolved.binding.id, id, read, statePayloadName)} }`;
}

// Every later render of the request, a sibling's included, reads the seeded node through the map its enclosing body opened, and the page keeps its value.
function appWideSeedSource(
	input: PublicRenderModuleInput,
	graphNodeId: string,
	idSource: string,
	readSource: string,
	statePayloadName: string,
): string {
	const definitionId = sharedDefinitionIdOf(graphNodeId);
	const definition = input.semanticGraph.sharedDefinitions.find((item) => item.id === definitionId);
	if (!definition || definition.scope === 'subtree') return '';
	return ` ${sharedInstanceValuesMapSource()}.set(${idSource}, ${readSource}); marklessSetByComponent(${statePayloadName}, ${idSource}, ${readSource});`;
}

/**
 * `checkbox.onChange = onChange` fills a callback slot. The value that reaches
 * the browser is not the closure but the id of the symbol this prop was compiled
 * into, which the composing edge already hands this root; writing it into the
 * slot's node is what lets a part's dispatch find the consumer's handler.
 */
function callbackSlotSeedLine(
	target: string,
	input: PublicRenderModuleInput,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	componentName: string,
): string | null {
	void stateValueFunctionName;
	void stateValuesName;
	const [localName, slotName, ...rest] = target.split('.');
	if (!localName || !slotName || rest.length > 0) return null;

	const instance = findSharedInstance(localName, input.semanticGraph, componentName);
	if (!instance) return null;

	const binding = (input.semanticGraph.sharedCallbackBindings ?? []).find(
		(candidate) =>
			candidate.definitionId === instance.definition.id && candidate.slotName === slotName,
	);
	if (!binding) return null;

	return `marklessSsrCallbackSlot(${statePayloadName}, ${JSON.stringify(
		sharedCallbackSlotGraphNodeId(binding.definitionId, binding.slotName),
	)}, marklessSsrCallbackSymbol(marklessSsrProps, ${JSON.stringify([binding.propName])}));`;
}

function isSharedInstanceAssignment(
	statement: Node,
	input: PublicRenderModuleInput,
	sharedInstanceNames: ReadonlySet<string>,
): boolean {
	if (statement.type !== 'ExpressionStatement' || sharedInstanceNames.size === 0) return false;
	const assignment = statement.expression;
	if (assignment.type !== 'AssignmentExpression') return false;

	const target = expressionSource(assignment.left, input.source.source);
	const root = leadingName(target);
	return (
		!!root &&
		sharedInstanceNames.has(root) &&
		/^\s*[.[]/.test(target.trimStart().slice(root.length))
	);
}

function seedValueSource(
	readSource: string,
	path: ReadonlyArray<string>,
	valueSource: string,
): string {
	const [head, ...rest] = path;
	if (head === undefined) return valueSource;
	const nested = seedValueSource(
		`${readSource}?.[${JSON.stringify(head)}]`,
		rest,
		valueSource,
	);
	return `{ ...${readSource}, [${JSON.stringify(head)}]: ${nested} }`;
}

function derivedAgainLines(
	derived: ReadonlyArray<{ readonly binding: GraphBinding; readonly value: string }>,
	changedIds: ReadonlyArray<string>,
): string[] {
	const changed = new Set(changedIds);
	return derived.flatMap(({ binding, value }) => {
		if (!binding.dependencies?.some(({ graphNodeId }) => changed.has(graphNodeId))) return [];
		changed.add(binding.id);
		return [`${binding.name} = ${value};`];
	});
}

function computedDeclaration(
	statement: Node,
	computedBindings: ReadonlyMap<string, GraphBinding>,
	input: PublicRenderModuleInput,
	stateValuesName: string,
	componentName: string,
): { readonly binding: GraphBinding; readonly value: string } | null {
	const declaration = soleDeclarator(statement);
	const name = getIdentifierName(declaration?.id);
	const binding = name ? computedBindings.get(name) : undefined;
	if (
		!binding ||
		binding.async === true ||
		binding.asyncCapable === true ||
		!binding.functionSource ||
		!isFrameworkCall(declaration?.init, 'computed')
	) {
		return null;
	}

	const roster = (input.semanticGraph.elementRosterPositions ?? []).find(
		(record) =>
			record.computedGraphNodeId === binding.id && record.componentName === componentName,
	);
	if (roster) return { binding, value: rosterPositionSource(roster) };
	const count = (input.semanticGraph.elementRosterCounts ?? []).find(
		(record) =>
			record.computedGraphNodeId === binding.id && record.componentName === componentName,
	);
	if (count) return { binding, value: rosterCountSource(count) };
	// No instance local exists here; rebuild it from the graph, as the residue readers do.
	const prelude = sharedInstancePreludeLines(
		input.semanticGraph,
		componentName,
		binding.functionSource,
		new Set(),
		(graphNodeId, path) =>
			`marklessSsrReadPublicPath(${stateValuesName}.get(${JSON.stringify(graphNodeId)}), ${JSON.stringify(path)})`,
	);
	const derive = stripAuthoredExpression(binding.functionSource, {
		filename: input.source.filename,
		what: 'a computed derive carried into the SSR module',
		...definitionPlace(input, binding.id),
	});
	return {
		binding,
		value:
			prelude.length === 0
				? `(${derive})()`
				: `(() => { ${prelude.join(' ')} return (${derive})(); })()`,
	};
}

/**
 * The server-render half of a roster position: the same two ids the resume
 * derive passes, asked of the render context, which answers from the order this
 * widget instance emitted its parts in. It does not answer it yet - an
 * unanswered position throws by name rather than standing in as a number,
 * because every part would otherwise silently render position 0.
 */
function rosterPositionSource(record: SemanticElementRosterPosition): string {
	const unanswered = `(()=>{throw new Error(${JSON.stringify(
		`MARKLESS_SSR_ROSTER_POSITION_UNANSWERED: ${record.computedGraphNodeId}`,
	)});})`;
	return `(marklessSsrRenderContext?.rosterPosition ?? ${unanswered})(${JSON.stringify(
		record.rosterGraphNodeId,
	)}, ${JSON.stringify(record.handleGraphNodeId)})`;
}

/**
 * The server-render half of a roster count, asked and unanswered on the same
 * terms as the position: standing in as a number would make every family render
 * a count of zero and say nothing about it.
 */
function rosterCountSource(record: SemanticElementRosterCount): string {
	const unanswered = `(()=>{throw new Error(${JSON.stringify(
		`MARKLESS_SSR_ROSTER_COUNT_UNANSWERED: ${record.computedGraphNodeId}`,
	)});})`;
	return `(marklessSsrRenderContext?.rosterCount ?? ${unanswered})(${JSON.stringify(
		record.rosterGraphNodeId,
	)})`;
}

function stateDeclarationLine(
	statement: Node,
	stateBindings: ReadonlyMap<string, GraphBinding>,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	input: PublicRenderModuleInput,
): string | null {
	const declaration = soleDeclarator(statement);
	const name = getIdentifierName(declaration?.id);
	const binding = name ? stateBindings.get(name) : undefined;
	const init = declaration?.init;
	if (
		!binding ||
		(!isFrameworkCall(init, 'state') && !(binding.storage && isFrameworkCall(init, 'storage')))
	)
		return null;
	const authoredInitializer = (binding as GraphBinding & { readonly initializerSource?: string })
		.initializerSource;
	const initializerSource = binding.storage
		? storageInitializerSource(binding)
		: authoredInitializer === undefined
			? undefined
			: stripAuthoredExpression(authoredInitializer, {
					filename: input.source.filename,
					what: 'a state initializer',
					...authoredPlace(input, firstArgumentStart(init)),
				});
	const args = [
		stateValuesName,
		statePayloadName,
		JSON.stringify(binding.id),
		initializerSource,
	].filter((arg): arg is string => arg !== undefined);
	return `let ${binding.name} = ${stateValueFunctionName}(${args.join(', ')});`;
}

// `const count = counterPair()` names the cell the helper's state() made for this
// component: the render declares that cell, and never calls the helper.
function helperStateDeclarationLine(
	statement: Node,
	componentName: string,
	aliases: ReadonlyArray<{ readonly name: string; readonly target: string }>,
	stateBindings: ReadonlyMap<string, GraphBinding>,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	input: PublicRenderModuleInput,
): string | null {
	const declaration = soleDeclarator(statement);
	const name = getIdentifierName(declaration?.id);
	const helperName = frameworkCallName(declaration?.init);
	if (!name || !helperName) return null;
	// The cell a helper call creates is named for the component, the local and the helper.
	const prefix = `${componentName}_${name}_${helperName}_`;
	const target = aliases.find(
		(alias) => alias.name === name && alias.target.startsWith(prefix),
	)?.target;
	const binding = target ? stateBindings.get(target) : undefined;
	if (!binding) return null;
	const initializer = (binding as GraphBinding & { readonly initializerSource?: string })
		.initializerSource;
	const args = [
		stateValuesName,
		statePayloadName,
		JSON.stringify(binding.id),
		initializer === undefined
			? undefined
			: stripAuthoredExpression(initializer, {
					filename: input.source.filename,
					what: 'a helper state initializer',
				}),
	].filter((arg): arg is string => arg !== undefined);
	return `let ${binding.name} = ${stateValueFunctionName}(${args.join(', ')});`;
}

function firstArgumentStart(call: Expression | null | undefined): number | undefined {
	return call?.type === 'CallExpression' ? call.arguments[0]?.start : undefined;
}

function soleDeclarator(statement: Node): VariableDeclarator | undefined {
	return statement.type === 'VariableDeclaration' && statement.declarations.length === 1
		? statement.declarations[0]
		: undefined;
}

function declaredNames(statement: Node): string[] {
	if (statement.type !== 'VariableDeclaration') return [];
	return statement.declarations.flatMap((declaration) => getIdentifierName(declaration.id) ?? []);
}

// A server render with a request, or a client render, reads the saved value; otherwise the fallback.
function storageInitializerSource(binding: GraphBinding): string {
	return `(marklessSsrRenderContext?.${STORAGE_RENDER_CONTEXT_READER}?.(${JSON.stringify(binding.storage!.key)}) ?? ${jsonSourceWithNonFiniteNumbers(binding.initialValue)})`;
}

// `const shell = session()` names a shared instance. Every read and write
// through that name is already a graph node id, so the emitted body keeps no
// local for it.
export function sharedInstanceLocalNames(
	semanticGraph: Pick<PublicRenderModuleInput['semanticGraph'], 'sharedInstances'>,
	componentName?: string,
): ReadonlySet<string> {
	return new Set(
		(semanticGraph.sharedInstances ?? []).flatMap((instance) =>
			// Another component's instance local is an ordinary name here, and
			// dropping the statement that declares it would delete real code.
			sharedInstanceVisibleFrom(instance, componentName) ? [instance.localName] : [],
		),
	);
}

export function isSharedInstanceDeclaration(
	statement: Node,
	sharedInstanceNames: ReadonlySet<string>,
): boolean {
	if (statement.type !== 'VariableDeclaration' || sharedInstanceNames.size === 0) return false;
	return statement.declarations.every((declarator) => {
		const name = getIdentifierName(declarator.id);
		return !!name && sharedInstanceNames.has(name);
	});
}

/**
 * `const days = cal.days` beside `const cal = calendarState()`. The instance
 * local is dropped from the emitted body, so a name declared from a path through
 * it would read an undeclared receiver; every read through the alias is already
 * a graph node id, so the declaration goes with it.
 */
export function isSharedInstancePathAliasDeclaration(
	statement: Node,
	aliases: ReadonlyArray<{
		readonly name: string;
		readonly target: string;
		readonly componentName?: string;
		readonly sharedDefinitionId?: string;
	}>,
	sharedInstanceNames: ReadonlySet<string>,
	componentName?: string,
): boolean {
	if (statement.type !== 'VariableDeclaration' || sharedInstanceNames.size === 0) return false;
	return statement.declarations.every((declarator) => {
		const names = patternIdentifiers(declarator.id).map((local) => local.name);
		return (
			names.length > 0 &&
			names.every((name) =>
				aliases.some(
					(alias) =>
						alias.name === name &&
						alias.sharedDefinitionId === undefined &&
						alias.componentName !== undefined &&
						alias.componentName === componentName &&
						sharedInstanceNames.has(splitStaticGraphPath(alias.target)[0] ?? ''),
				),
			)
		);
	});
}

function isStateDeclaration(statement: Node): boolean {
	return (
		statement.type === 'VariableDeclaration' &&
		statement.declarations.some(
			({ init }) => isFrameworkCall(init, 'state') || isFrameworkCall(init, 'storage'),
		)
	);
}

function isLoweredFrameworkDeclaration(statement: Node): boolean {
	return (
		statement.type === 'VariableDeclaration' &&
		statement.declarations.some(({ init }) =>
			loweredFrameworkCalls.has(frameworkCallName(init) ?? ''),
		)
	);
}

function isFrameworkCall(node: Expression | null | undefined, name: string): boolean {
	return frameworkCallName(node) === name;
}

function frameworkCallName(node: Expression | null | undefined): string | null {
	return node?.type === 'CallExpression' ? getIdentifierName(node.callee) : null;
}

// Only where a line starts: a tab inside authored code would become part of a template string that spans lines.
function indentLines(lines: ReadonlyArray<string>): string[] {
	return lines.map((line) => `	${line}`);
}

export function hasExecutableBodyStatements(
	component: FunctionNode,
	root: Node,
	source: string,
	sharedInstanceNames: ReadonlySet<string> = new Set(),
): boolean {
	const body = codeBlockOf(component);
	if (!body) return false;
	for (const statement of childNodes(body)) {
		if (isIgnorableTextNode(statement)) continue;
		if (isRootStatement(component, root, statement)) continue;
		if (isStateDeclaration(statement) || isLoweredFrameworkDeclaration(statement)) continue;
		if (isSharedInstanceDeclaration(statement, sharedInstanceNames)) continue;
		if (expressionSource(statement, source)) return true;
	}
	return false;
}

// Emits the body prefix inside a demanded render-value function. Framework
// declarations become graph reads; ordinary locals retain authored order, but
// this prefix is never evaluated unless a visible chunk slot needs one of its
// values.
export function renderValuePreludeLines(
	input: PublicRenderModuleInput,
	rootInfo: PublicRenderRoot,
	demandedSources: ReadonlyArray<string>,
): string[] {
	const body = codeBlockOf(rootInfo.component);
	if (!body) return [];
	const stateBindings = componentBindingMap(input, 'state', rootInfo.componentName);
	const computedBindings = componentBindingMap(input, 'computed', rootInfo.componentName);
	const sharedInstanceNames = sharedInstanceLocalNames(input.semanticGraph, rootInfo.componentName);
	const statements = childNodes(body).filter((statement) => {
		if (isIgnorableTextNode(statement)) return false;
		return !isRootStatement(rootInfo.component, rootInfo.root, statement);
	});
	const demandedText = new Set(demandedSources);
	const demandedNames = new Set<string>();
	const declaresDemanded = (statement: Node) =>
		declaredNames(statement).some((name) => demandedNames.has(name));
	for (const source of demandedSources)
		for (const name of namesIn(source)) demandedNames.add(name);
	let changed = true;
	while (changed) {
		changed = false;
		for (const statement of statements) {
			const source = expressionSource(statement, input.source.source);
			if (!source) continue;
			const identifiers = namesIn(source);
			const demanded =
				statement.type === 'VariableDeclaration'
					? declaresDemanded(statement)
					: identifiers.some((name) => demandedNames.has(name));
			if (!demanded || demandedText.has(source)) continue;
			demandedText.add(source);
			for (const name of identifiers) {
				if (!demandedNames.has(name)) {
					demandedNames.add(name);
					changed = true;
				}
			}
		}
	}
	const lines: string[] = [];
	for (const statement of statements) {
		if (isIgnorableTextNode(statement)) continue;
		if (statement.type === 'VariableDeclaration') {
			const name = getIdentifierName(soleDeclarator(statement)?.id);
			const binding = name ? stateBindings.get(name) ?? computedBindings.get(name) : undefined;
			if (binding) {
				lines.push(`${binding.declarationKind ?? 'const'} ${binding.name}=read(${JSON.stringify(binding.id)},[]);`);
				continue;
			}
			if (isLoweredFrameworkDeclaration(statement)) continue;
			if (isSharedInstanceDeclaration(statement, sharedInstanceNames)) continue;
		}
		const source = expressionSource(statement, input.source.source);
		if (
			source &&
			(statement.type === 'VariableDeclaration'
				? declaresDemanded(statement)
				: [...demandedNames].some((name) => new RegExp(`\\b${name.replace(/[$]/g, '\\$&')}\\b`).test(source)))
		)
			lines.push(source);
	}
	return lines;
}
