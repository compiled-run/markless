import { jsonSourceWithNonFiniteNumbers, STORAGE_RENDER_CONTEXT_READER } from '@markless/serializer';
import type {
	PublicRenderModuleInput,
	SemanticElementRosterCount,
	SemanticElementRosterPosition,
} from '../../artifacts.ts';
import { leadingName, namesIn } from '../../artifact-helpers/names.ts';
import { asNodes, childNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import {
	stripAuthoredExpression,
	stripAuthoredStatements,
	strippedExpressionSource,
} from './authored-strip.ts';
import { isIgnorableJsxTextNode as isIgnorableTextNode } from '../../ast/tsrx.ts';
import {
	findSharedInstance,
	resolveSharedInstanceGraphPath,
	sharedCallbackSlotGraphNodeId,
	sharedDefinitionIdOf,
	sharedInstanceVisibleFrom,
} from '../semantic-graph/collect-shared.ts';
import { patternIdentifiers } from '../semantic-graph/collect-aliases.ts';
import { sharedInstanceValuesMapSource } from './shared-seed-pass.ts';
import { splitStaticGraphPath } from '../../artifact-helpers/graph-paths.ts';
import { sharedInstancePreludeLines } from './residue-reader.ts';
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

export function renderBodyLines(
	input: PublicRenderModuleInput,
	rootInfo: PublicRenderRoot,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	rootLines: ReadonlyArray<string>,
	bodySharedComputedLines: ReadonlyArray<string> = [],
): string[] {
	const stateBindings = componentBindingMap(input, 'state', rootInfo.componentName);
	const body = rootInfo.component.body as AnyNode | undefined;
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
	let emittedRoot = false;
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
	for (const statement of childNodes(body)) {
		if (isIgnorableTextNode(statement)) continue;
		if (responseStatementStarts.has(statement.start as number)) continue;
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
			input.source.filename,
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
			input.source.filename,
		);
		if (helperLine) {
			lines.push(helperLine);
			continue;
		}
		const computedLine = computedDeclarationLine(
			statement,
			computedBindings,
			input,
			stateValuesName,
			rootInfo.componentName,
		);
		if (computedLine) {
			// The local is evaluated here, so a factory computed it reads has to be
			// derived above it — the render lines run too late for this read.
			if (!derivedSharedComputed) {
				lines.push(...bodySharedComputedLines);
				derivedSharedComputed = true;
			}
			lines.push(computedLine);
			continue;
		}
		if (isLoweredFrameworkDeclaration(statement)) continue;
		if (isSharedInstanceDeclaration(statement, sharedInstanceNames)) continue;
		if (
			isSharedInstancePathAliasDeclaration(
				statement,
				input.semanticGraph.aliases ?? [],
				sharedInstanceNames,
				rootInfo.componentName,
			)
		)
			continue;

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

		const source = expressionSource(statement, input.source.source);
		if (source)
			lines.push(
				stripAuthoredStatements(source, {
					filename: input.source.filename,
					what: 'a component-body statement carried into the SSR module',
				}),
			);
	}
	if (!emittedRoot) {
		if (!derivedSharedComputed) lines.push(...bodySharedComputedLines);
		lines.push(...rootLines);
	}
	return indentLines(lines);
}

// `s.disabled = disabled` in a component body seeds the widget's shared
// instance: the assigned value replaces the factory initial for this render, so
// the emitted body sets the graph node instead of an absent local.
function sharedStateSeedLine(
	statement: AnyNode,
	input: PublicRenderModuleInput,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	componentName: string,
): string | null {
	if (statement.type !== 'ExpressionStatement') return null;
	const assignment = statement.expression as AnyNode | undefined;
	if (assignment?.type !== 'AssignmentExpression' || assignment.operator !== '=') return null;

	const target = expressionSource(assignment.left as AnyNode, input.source.source);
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

	const value = strippedExpressionSource(assignment.right as AnyNode, input.source.source, {
		filename: input.source.filename,
		what: 'a shared-state seed value',
	});
	const read = `${stateValuesName}.get(${JSON.stringify(resolved.binding.id)})`;
	// The seed writes the served payload too: resume never re-runs the body, so a
	// payload left holding the factory initial resumes a value nobody rendered.
	// An assignment always assigns: an omitted prop with no destructuring default
	// writes undefined, exactly as the same statement would in plain JavaScript.
	const id = JSON.stringify(resolved.binding.id);
	return `{ const marklessSharedSeed = (${value}); ${stateValueFunctionName}(${stateValuesName}, ${statePayloadName}, ${id}, ${seedValueSource(read, resolved.path, 'marklessSharedSeed')});${descendantSeedPublishSource(input, resolved.binding.id, id, read)} }`;
}

// Every later render of the request, a sibling's included, reads the seeded node through the map its enclosing body opened.
function descendantSeedPublishSource(
	input: PublicRenderModuleInput,
	graphNodeId: string,
	idSource: string,
	readSource: string,
): string {
	const definitionId = sharedDefinitionIdOf(graphNodeId);
	const definition = input.semanticGraph.sharedDefinitions.find((item) => item.id === definitionId);
	if (!definition || definition.scope === 'subtree') return '';
	return ` ${sharedInstanceValuesMapSource()}.set(${idSource}, ${readSource});`;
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
	statement: AnyNode,
	input: PublicRenderModuleInput,
	sharedInstanceNames: ReadonlySet<string>,
): boolean {
	if (statement.type !== 'ExpressionStatement' || sharedInstanceNames.size === 0) return false;
	const assignment = statement.expression as AnyNode | undefined;
	if (assignment?.type !== 'AssignmentExpression') return false;

	const target = expressionSource(assignment.left as AnyNode, input.source.source) ?? '';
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

function computedDeclarationLine(
	statement: AnyNode,
	computedBindings: ReadonlyMap<string, GraphBinding>,
	input: PublicRenderModuleInput,
	stateValuesName: string,
	componentName: string,
): string | null {
	if (statement.type !== 'VariableDeclaration') return null;
	const declarations = asNodes(statement.declarations);
	if (declarations.length !== 1) return null;
	const declaration = declarations[0]!;
	const name = getIdentifierName(declaration.id as AnyNode | undefined);
	const binding = name ? computedBindings.get(name) : undefined;
	if (
		!binding ||
		binding.async === true ||
		binding.asyncCapable === true ||
		!binding.functionSource ||
		!isFrameworkCall(declaration.init as AnyNode | undefined, 'computed')
	) {
		return null;
	}

	const declarationKind = binding.declarationKind ?? 'const';
	const roster = (input.semanticGraph.elementRosterPositions ?? []).find(
		(record) =>
			record.computedGraphNodeId === binding.id && record.componentName === componentName,
	);
	if (roster) return rosterPositionDeclarationLine(declarationKind, binding.name, roster);
	const count = (input.semanticGraph.elementRosterCounts ?? []).find(
		(record) =>
			record.computedGraphNodeId === binding.id && record.componentName === componentName,
	);
	if (count) return rosterCountDeclarationLine(declarationKind, binding.name, count);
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
	});
	if (prelude.length === 0) {
		return `${declarationKind} ${binding.name} = (${derive})();`;
	}

	return `${declarationKind} ${binding.name} = (() => { ${prelude.join(' ')} return (${derive})(); })();`;
}

/**
 * The server-render half of a roster position: the same two ids the resume
 * derive passes, asked of the render context, which answers from the order this
 * widget instance emitted its parts in. It does not answer it yet - an
 * unanswered position throws by name rather than standing in as a number,
 * because every part would otherwise silently render position 0.
 */
function rosterPositionDeclarationLine(
	declarationKind: string,
	name: string,
	record: SemanticElementRosterPosition,
): string {
	const unanswered = `(()=>{throw new Error(${JSON.stringify(
		`MARKLESS_SSR_ROSTER_POSITION_UNANSWERED: ${record.computedGraphNodeId}`,
	)});})`;
	return `${declarationKind} ${name} = (marklessSsrRenderContext?.rosterPosition ?? ${unanswered})(${JSON.stringify(
		record.rosterGraphNodeId,
	)}, ${JSON.stringify(record.handleGraphNodeId)});`;
}

/**
 * The server-render half of a roster count, asked and unanswered on the same
 * terms as the position: standing in as a number would make every family render
 * a count of zero and say nothing about it.
 */
function rosterCountDeclarationLine(
	declarationKind: string,
	name: string,
	record: SemanticElementRosterCount,
): string {
	const unanswered = `(()=>{throw new Error(${JSON.stringify(
		`MARKLESS_SSR_ROSTER_COUNT_UNANSWERED: ${record.computedGraphNodeId}`,
	)});})`;
	return `${declarationKind} ${name} = (marklessSsrRenderContext?.rosterCount ?? ${unanswered})(${JSON.stringify(
		record.rosterGraphNodeId,
	)});`;
}

function stateDeclarationLine(
	statement: AnyNode,
	stateBindings: ReadonlyMap<string, GraphBinding>,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	filename: string,
): string | null {
	if (statement.type !== 'VariableDeclaration') return null;
	const declarations = asNodes(statement.declarations);
	if (declarations.length !== 1) return null;
	const declaration = declarations[0]!;
	const name = getIdentifierName(declaration.id as AnyNode | undefined);
	const binding = name ? stateBindings.get(name) : undefined;
	const init = declaration.init as AnyNode | undefined;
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
					filename,
					what: 'a state initializer',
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
	statement: AnyNode,
	componentName: string,
	aliases: ReadonlyArray<{ readonly name: string; readonly target: string }>,
	stateBindings: ReadonlyMap<string, GraphBinding>,
	stateValueFunctionName: string,
	stateValuesName: string,
	statePayloadName: string,
	filename: string,
): string | null {
	if (statement.type !== 'VariableDeclaration') return null;
	const declarations = asNodes(statement.declarations);
	if (declarations.length !== 1) return null;
	const declaration = declarations[0]!;
	const name = getIdentifierName(declaration.id as AnyNode | undefined);
	const init = declaration.init as AnyNode | undefined;
	const helperName = init?.type === 'CallExpression' ? frameworkCallName(init) : null;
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
			: stripAuthoredExpression(initializer, { filename, what: 'a helper state initializer' }),
	].filter((arg): arg is string => arg !== undefined);
	return `let ${binding.name} = ${stateValueFunctionName}(${args.join(', ')});`;
}

function declaredNames(statement: AnyNode): string[] {
	if (statement.type !== 'VariableDeclaration') return [];
	return asNodes(statement.declarations).flatMap((declaration) => {
		const name = getIdentifierName(declaration.id as AnyNode | undefined);
		return name ? [name] : [];
	});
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
	statement: AnyNode,
	sharedInstanceNames: ReadonlySet<string>,
): boolean {
	if (statement.type !== 'VariableDeclaration' || sharedInstanceNames.size === 0) return false;
	const declarators = asNodes(statement.declarations);
	if (declarators.length === 0) return false;
	return declarators.every((declarator) => {
		const name = getIdentifierName(declarator.id as AnyNode | undefined);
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
	statement: AnyNode,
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
	const declarators = asNodes(statement.declarations);
	if (declarators.length === 0) return false;
	return declarators.every((declarator) => {
		const names = patternIdentifiers(declarator.id as AnyNode).map((local) => local.name);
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

function isStateDeclaration(statement: AnyNode): boolean {
	return (
		statement.type === 'VariableDeclaration' &&
		asNodes(statement.declarations).some((declaration) => {
			const init = declaration.init as AnyNode | undefined;
			return isFrameworkCall(init, 'state') || isFrameworkCall(init, 'storage');
		})
	);
}

function isLoweredFrameworkDeclaration(statement: AnyNode): boolean {
	if (statement.type !== 'VariableDeclaration') return false;
	return asNodes(statement.declarations).some((declaration) => {
		const init = declaration.init as AnyNode | undefined;
		return !!frameworkCallName(init) && loweredFrameworkCalls.has(frameworkCallName(init)!);
	});
}

function isFrameworkCall(node: AnyNode | null | undefined, name: string): boolean {
	return frameworkCallName(node) === name;
}

function frameworkCallName(node: AnyNode | null | undefined): string | null {
	return node?.type === 'CallExpression'
		? getIdentifierName(node.callee as AnyNode | undefined)
		: null;
}

function indentLines(lines: ReadonlyArray<string>): string[] {
	return lines.flatMap((line) => line.split('\n').map((part) => `	${part}`));
}

export function hasExecutableBodyStatements(
	component: AnyNode,
	root: AnyNode,
	source: string,
	sharedInstanceNames: ReadonlySet<string> = new Set(),
): boolean {
	const body = component.body as AnyNode | undefined;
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
	const body = rootInfo.component.body as AnyNode | undefined;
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
					? asNodes(statement.declarations).some((declaration) => {
							const name = getIdentifierName(declaration.id as AnyNode | undefined);
							return !!name && demandedNames.has(name);
						})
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
			const declarations = asNodes(statement.declarations);
			if (declarations.length === 1) {
				const name = getIdentifierName(declarations[0]?.id as AnyNode | undefined);
				const binding = name ? stateBindings.get(name) ?? computedBindings.get(name) : undefined;
				if (binding) {
					lines.push(`${binding.declarationKind ?? 'const'} ${binding.name}=read(${JSON.stringify(binding.id)},[]);`);
					continue;
				}
			}
			if (isLoweredFrameworkDeclaration(statement)) continue;
			if (isSharedInstanceDeclaration(statement, sharedInstanceNames)) continue;
		}
		const source = expressionSource(statement, input.source.source);
		if (
			source &&
			(statement.type === 'VariableDeclaration'
				? asNodes(statement.declarations).some((declaration) => {
						const name = getIdentifierName(declaration.id as AnyNode | undefined);
						return !!name && demandedNames.has(name);
					})
				: [...demandedNames].some((name) => new RegExp(`\\b${name.replace(/[$]/g, '\\$&')}\\b`).test(source)))
		)
			lines.push(source);
	}
	return lines;
}
