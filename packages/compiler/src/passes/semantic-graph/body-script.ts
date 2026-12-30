import type { Node } from '@markless/yuku/yuku';
import { getIdentifierName, hasNode, isFunctionNode } from '../../ast/nodes.ts';
import { callsFillingMethod, changesOwnValue, rebuiltLocalWrite } from './rebuilt-local-writes.ts';
import type { ModuleBinding, ModuleSemantics } from './shared-ast.ts';

type Uses = { readonly reads: Set<ModuleBinding>; readonly changes: Set<ModuleBinding> };

type Statement = {
	readonly node: Node;
	readonly declares: ReadonlySet<ModuleBinding>;
	/** What it reads and changes as it runs, and what a function it declares does when called. */
	readonly running: Uses;
	readonly called: Uses;
	readonly runsOnlyInBody: boolean;
	/** Values from elsewhere that it changes. */
	readonly foreign: ReadonlySet<ModuleBinding>;
	readonly statesSet: ReadonlySet<ModuleBinding>;
	readonly statesRead: ReadonlySet<ModuleBinding>;
};

export type BodyScript = {
	readonly declares: ReadonlyArray<ModuleBinding>;
	readonly statements: ReadonlyArray<Node>;
	/** States the statements set and never read: a second run sets a local of that name instead. */
	readonly setsAside: ReadonlyArray<ModuleBinding>;
};

export type BodyReading = {
	readonly scripts: ReadonlyArray<BodyScript>;
	/** The statements that change a local after its declaration, with those they can only run beside. */
	readonly changes: ReadonlyMap<ModuleBinding, BodyChange>;
};

export type BodyChange = {
	readonly statement: Node;
	readonly beside: ReadonlyArray<Node>;
	/** The local holds a value from elsewhere, such as what a call returned. */
	readonly foreign: boolean;
};

/** One expression that runs the statements and gives an object of the names they declare. */
export const bodyScriptSource = (
	{ declares, statements, setsAside }: BodyScript,
	sourceOf: (statement: Node) => string,
): string =>
	`(()=>{${setsAside.length ? `let ${setsAside.map(({ name }) => name).join(',')};` : ''}${statements.map(sourceOf).join('\n')}\nreturn {${declares.map(({ name }) => name).join(',')}};})()`;

/**
 * The body statements behind each local that changes after it is declared, in their order.
 * Locals that change together share one script, so every statement runs once.
 */
export const bodyScripts = (
	body: ReadonlyArray<Node>,
	semantics: ModuleSemantics,
): ReadonlyArray<BodyScript> => readBody(body, semantics).scripts;

type StateChanges = {
	/** The statements behind each state the body itself changes, with the states as plain locals. */
	readonly scripts: ReadonlyArray<BodyScript>;
	readonly changes: ReadonlyArray<{ readonly statement: Node; readonly states: ReadonlyArray<ModuleBinding> }>;
	readonly firstChanges: BodyReading['changes'];
};

export function readStateChanges(body: ReadonlyArray<Node>, semantics: ModuleSemantics): StateChanges {
	const isState = (binding: ModuleBinding) => isStateBinding(binding, semantics);
	const { scripts, statements, changes } = readBody(
		body.filter((node) => !callsFramework(node, semantics)),
		semantics,
		true,
	);
	return {
		firstChanges: changes,
		scripts: scripts.filter(({ declares }) => declares.some(isState)),
		changes: statements.flatMap(({ node, running, foreign }) => {
			const states = [...new Set([...running.changes, ...foreign])].filter(isState);
			return states.length > 0 ? [{ statement: node, states }] : [];
		}),
	};
}

export function readBody(
	body: ReadonlyArray<Node>,
	semantics: ModuleSemantics,
	statesAreLocals = false,
): BodyReading & { readonly statements: ReadonlyArray<Statement> } {
	const statements = readStatements(body, semantics, localsOf(body, semantics), statesAreLocals);
	const scripts: Set<Statement>[] = [];
	// Two states run in one script when one is worked out from the other, so each sees the value of its own moment.
	const changedStates = new Set(
		statesAreLocals
			? statements.flatMap(({ running, foreign }) => [...running.changes, ...foreign]).filter((name) => isStateBinding(name, semantics))
			: [],
	);
	for (const changing of statements) {
		if (changing.running.changes.size === 0) continue;
		const script = new Set([changing]);
		grow(script, statements, changedStates);
		const joined = scripts.filter((other) =>
			[...other].some((statement) => script.has(statement)),
		);
		for (const other of joined) {
			for (const statement of other) script.add(statement);
			scripts.splice(scripts.indexOf(other), 1);
		}
		grow(script, statements, changedStates);
		scripts.push(script);
	}
	const changes = new Map<ModuleBinding, BodyChange>();
	for (const statement of statements) {
		const beside = [...(scripts.find((script) => script.has(statement)) ?? [statement])];
		for (const [foreign, names] of [[false, statement.running.changes], [true, statement.foreign]] as const)
			for (const name of names)
				if (!changes.has(name))
					changes.set(name, { statement: statement.node, beside: beside.map(({ node }) => node), foreign });
	}
	return {
		statements,
		changes,
		scripts: scripts.flatMap((script) => {
			const ordered = statements.filter((statement) => script.has(statement));
			const declares = ordered.flatMap((statement) => [...statement.declares]);
			const setsAside = [...new Set(ordered.flatMap(({ statesSet }) => [...statesSet]))];
			const runnable = ordered.every(
				({ runsOnlyInBody, statesRead }) =>
					!runsOnlyInBody && !setsAside.some((name) => statesRead.has(name)),
			);
			return runnable && declares.length > 0
				? [{ declares, statements: ordered.map(({ node }) => node), setsAside }]
				: [];
		}),
	};
}

function localsOf(body: ReadonlyArray<Node>, semantics: ModuleSemantics): ReadonlySet<ModuleBinding> {
	return new Set(
		semantics.bindings.filter(({ declarations }) =>
			declarations.some((id) => body.some((node) => declaresAt(node, id))),
		),
	);
}

function readStatements(
	body: ReadonlyArray<Node>,
	semantics: ModuleSemantics,
	locals: ReadonlySet<ModuleBinding>,
	statesAreLocals: boolean,
): ReadonlyArray<Statement> {
	const statements = body.map((node) => readStatement(node, semantics, locals, statesAreLocals));
	const declaring = (names: ReadonlySet<ModuleBinding>) =>
		statements.filter(({ declares }) => [...declares].some((name) => names.has(name)));
	for (let grew = true; grew;) {
		grew = false;
		for (const statement of statements)
			for (const uses of [statement.called, statement.running])
				for (const { called } of declaring(uses.reads))
					for (const name of called.changes)
						if (!uses.changes.has(name)) {
							uses.changes.add(name);
							grew = true;
						}
	}
	return statements;
}

/** Adds what the script needs in its own order: declarations, other changes, and readers that run in between. */
function grow(
	script: Set<Statement>,
	statements: ReadonlyArray<Statement>,
	changedStates: ReadonlySet<ModuleBinding>,
): void {
	for (let size = -1; size !== script.size;) {
		size = script.size;
		const held = new Set(
			[...script].flatMap((statement) => [
				...statement.running.changes,
				...statement.declares,
			]),
		);
		const last = Math.max(...[...script].map((statement) => statements.indexOf(statement)));
		const read = new Set(
			[...script].flatMap(({ running, called }) => [...running.reads, ...called.reads]),
		);
		const touches = (names: ReadonlySet<ModuleBinding>) =>
			[...names].some((name) => held.has(name));
		for (const [index, statement] of statements.entries()) {
			const isRead = [...statement.declares].some((name) => read.has(name));
			if (
				touches(statement.declares) ||
				touches(statement.running.changes) ||
				[...statement.declares].some((name) => read.has(name) && changedStates.has(name)) ||
				(statement.declares.size > 0 &&
					(touches(statement.running.reads) || touches(statement.called.reads)) &&
					(index < last || (isRead && statement.node.type === 'FunctionDeclaration')))
			)
				script.add(statement);
		}
	}
}

function readStatement(
	node: Node,
	semantics: ModuleSemantics,
	locals: ReadonlySet<ModuleBinding>,
	statesAreLocals: boolean,
): Statement {
	const declares = new Set(
		[...locals].filter(({ declarations }) =>
			declarations.some((id) => declaresAt(node, id)),
		),
	);
	const running: Uses = { reads: new Set(), changes: new Set() };
	const called: Uses = { reads: new Set(), changes: new Set() };
	const foreign = new Set<ModuleBinding>();
	const statesSet = new Set<ModuleBinding>();
	const statesRead = new Set<ModuleBinding>();
	let runsOnlyInBody = leavesBody(node) || (statesAreLocals && hasNode(node, startsLater));
	for (const reference of semantics.references) {
		if (reference.node.start < node.start || reference.node.end > node.end) continue;
		const { binding } = reference;
		if (
			binding?.import?.specifier.startsWith('@markless/') &&
			!(statesAreLocals && isStateImport(binding))
		)
			runsOnlyInBody = true;
		if (!binding || !locals.has(binding)) continue;
		const ancestors: Node[] = [];
		for (
			let at = semantics.parentOf(reference.node);
			at && at.start >= node.start && at.end <= node.end;
			at = semantics.parentOf(at)
		)
			ancestors.unshift(at);
		const isDeclared = (ancestor: Node, depth: number) =>
			isFunctionNode(ancestor) &&
			(ancestor.type === 'FunctionDeclaration'
				? depth === 0
				: (ancestors[depth - 1]?.type === 'VariableDeclarator' && depth === 2) ||
					(statesAreLocals && ancestors[depth - 1]?.type === 'Property'));
		const inFunction = ancestors.some(isDeclared);
		if (
			statesAreLocals &&
			ancestors.some(
				(ancestor, depth) =>
					isFunctionNode(ancestor) &&
					!isDeclared(ancestor, depth) &&
					!runsAtOnce(ancestor, ancestors[depth - 1]),
			)
		)
			continue;
		if (!statesAreLocals && isStateBinding(binding, semantics)) {
			if (reference.isWrite && !inFunction) {
				statesSet.add(binding);
				const write = ancestors.at(-1);
				if (write?.type === 'UpdateExpression' || (write?.type === 'AssignmentExpression' && write.operator !== '='))
					statesRead.add(binding);
				continue;
			}
			statesRead.add(binding);
		}
		// `const alias = add;` runs nothing until the alias is called.
		const isAlias = statesAreLocals && ancestors.at(-1)?.type === 'VariableDeclarator';
		const uses = inFunction || isAlias ? called : running;
		uses.reads.add(binding);
		const change = changeTo(reference, ancestors, binding, semantics);
		if (change === 'own') uses.changes.add(binding);
		if (change === 'foreign') {
			runsOnlyInBody = true;
			if (!inFunction) foreign.add(binding);
		}
		if (change === null && !inFunction && mightFill(reference.node, ancestors, binding, semantics))
			foreign.add(binding);
	}
	return { node, declares, running, called, runsOnlyInBody, foreign, statesSet, statesRead };
}

function isStateBinding(binding: ModuleBinding, semantics: ModuleSemantics): boolean {
	const declarator = binding.declarations[0] && semantics.parentOf(binding.declarations[0]);
	const callee =
		declarator?.type === 'VariableDeclarator' && declarator.init?.type === 'CallExpression'
			? declarator.init.callee
			: null;
	return callee?.type === 'Identifier' && isStateImport(semantics.referenceOf(callee)?.binding);
}

const isStateImport = (binding: ModuleBinding | null | undefined): boolean =>
	binding?.import?.specifier === '@markless/core' && binding.import.name === 'state';

// `computed(...)`, `element()`: the page keeps these itself, so no statement of a script declares one.
function callsFramework(statement: Node, semantics: ModuleSemantics): boolean {
	const calls =
		statement.type === 'VariableDeclaration'
			? statement.declarations.map(({ init }) => init)
			: [statement.type === 'ExpressionStatement' ? statement.expression : null];
	return calls.some((call) => {
		if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier') return false;
		const binding = semantics.referenceOf(call.callee)?.binding;
		return Boolean(binding?.import?.specifier.startsWith('@markless/')) && !isStateImport(binding);
	});
}

const startsLater = (node: Node): boolean => isFunctionNode(node) && node.async === true;

// `list.forEach(() => …)` and `(() => …)()`; any other function written in a statement runs later, as `setTimeout(() => …)` does.
const runsAtOnce = (node: Node, parent: Node | undefined): boolean =>
	parent?.type === 'CallExpression' &&
	(parent.callee === node ||
		(parent.callee.type === 'MemberExpression' &&
			WALKS_LIST.has(getIdentifierName(parent.callee.property) ?? '')));

const WALKS_LIST: ReadonlySet<string> = new Set([
	'every', 'filter', 'find', 'findIndex', 'flatMap', 'forEach', 'map', 'reduce', 'reduceRight', 'some', 'sort',
]);

/** What a local starts from; a state starts from what `state()` is given. */
export function startOf(binding: ModuleBinding, semantics: ModuleSemantics): Node | null {
	const declarator = binding.declarations[0] && semantics.parentOf(binding.declarations[0]);
	const init = declarator?.type === 'VariableDeclarator' ? declarator.init : null;
	return init?.type === 'CallExpression' && isStateBinding(binding, semantics)
		? (init.arguments[0] ?? null)
		: init;
}

/** `own`: the binding, or a value the body made. `foreign`: a value from elsewhere, which only the render itself may change. */
function changeTo(
	{ node, isWrite }: ModuleSemantics['references'][number],
	ancestors: ReadonlyArray<Node>,
	binding: ModuleBinding,
	semantics: ModuleSemantics,
): 'own' | 'foreign' | null {
	if (isWrite) return 'own';
	if (node.type !== 'Identifier') return null;
	const init = startOf(binding, semantics);
	if (!init || isFunctionNode(init)) return null;
	if (changesOwnValue(node, ancestors, init, semantics.source)) return 'own';
	return rebuiltLocalWrite(node, ancestors, init, semantics.source)?.call === false
		? 'foreign'
		: null;
}

// `items.push(1)` over a value of unknown kind.
function mightFill(
	node: Node,
	ancestors: ReadonlyArray<Node>,
	binding: ModuleBinding,
	semantics: ModuleSemantics,
): boolean {
	const declarator = binding.declarations[0] && semantics.parentOf(binding.declarations[0]);
	const init = declarator?.type === 'VariableDeclarator' ? declarator.init : null;
	return node.type === 'Identifier' && Boolean(init) && callsFillingMethod(node, ancestors, init!, semantics.source);
}

function declaresAt(statement: Node, id: Node): boolean {
	if (id.start < statement.start || id.end > statement.end) return false;
	if (statement.type === 'FunctionDeclaration') return statement.id?.start === id.start;
	if (statement.type !== 'VariableDeclaration') return false;
	return statement.declarations.some(
		({ id: pattern }) => pattern.start <= id.start && pattern.end >= id.end,
	);
}

// A return, an await or an element belongs to the component itself and cannot run apart from it.
const leavesBody = (statement: Node): boolean =>
	hasNode(statement, ({ type }) => LEAVES_BODY.has(type), isFunctionNode);

const LEAVES_BODY: ReadonlySet<string> = new Set([
	'AwaitExpression',
	'JSXCodeBlock',
	'JSXElement',
	'JSXFragment',
	'ReturnStatement',
]);
