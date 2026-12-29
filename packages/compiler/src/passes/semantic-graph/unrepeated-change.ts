import type { Identifier, Node } from '@markless/yuku/yuku';
import { hasNode, isFunctionNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import type { BodyChange } from './body-script.ts';
import { constInitializer, type ModuleSemantics } from './shared-ast.ts';

type Input = {
	readonly name: string;
	readonly init: Node | null;
	readonly change: BodyChange;
	readonly semantics: ModuleSemantics;
	readonly filename: string;
	/** `name` is a state, and `init` what it starts from. */
	readonly startsState?: boolean;
	readonly isState: (name: string) => boolean;
	readonly isComputed: (name: string) => boolean;
	readonly isElement: (name: string) => boolean;
	/** Whether running the statement again could change, through this name, a value the body did not make. */
	readonly changesOutside: (reference: Identifier, ancestors: ReadonlyArray<Node>) => boolean;
};

/** A body statement changes a local, and the browser reads that local without being able to run the statement again. */
export function bodyChangeNotRepeatedDiagnostic(input: Input): SemanticGraphDiagnostic {
	const { name, change, filename } = input;
	const { advice, because, items } = adviceFor(input);
	return {
		code: 'MARKLESS_BODY_CHANGE_NOT_REPEATED',
		severity: 'warning',
		phase: 'semantic-graph',
		title: `\`${name}\` can show without a change the component makes to it`,
		message: `${advice} ${because}, so \`${name}\` can show without ${items ? 'these items' : 'that change'}.`,
		why: 'A component body runs once. When a handler, a computed() or an element that appears later needs a value from the body, the browser works it out again from the statements behind it. A page the browser draws itself works out a state() the body changes in the same way. A statement that also changes state it reads, returns, waits, or changes a value from elsewhere cannot run a second time.',
		primarySpan: sourceSpan(change.statement, filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [{ message: advice }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_BODY_CHANGE_NOT_REPEATED',
	};
}

function adviceFor(input: Input): { readonly advice: string; readonly because: string; readonly items: boolean } {
	const { name, init, change, semantics, isElement } = input;
	const text = (node: Node) => semantics.source.slice(node.start, node.end).replace(/\s+/g, ' ').replace(/;$/, '');
	const { statement } = change;
	const items = holdsItems(init) || (change.foreign && fillingCall(input) !== null);
	const changed = items ? 'filled' : 'changed';
	const again = 'and the browser cannot run that again';
	if (change.foreign) {
		const value = init ? text(init) : name;
		const copy = { add: `new Set(${value})`, set: `new Map(${value})` }[fillingCall(input) ?? ''];
		const copied = copy ?? (items ? `[...${value}]` : `{ ...${value} }`);
		return {
			advice: `Change a copy: \`${input.startsState ? `let ${name} = state(${copied})` : `const ${name} = ${copied}`};\`.`,
			because: `\`${name}\` holds a value from elsewhere, and the browser does not change that a second time`,
			items,
		};
	}
	const outside = outsideChange(statement, input);
	if (outside)
		return {
			advice: `Write \`${text(outside)}\` in a statement of its own.`,
			because: `\`${name}\` is ${changed} in the same statement, ${again}`,
			items,
		};
	if (hasNode(statement, ({ type }) => type === 'ReturnStatement', isFunctionNode))
		return {
			advice: `Put the \`return\` in a statement before \`${name}\` is ${changed}.`,
			because: `\`${name}\` is ${changed} in the same statement, ${again}`,
			items,
		};
	const sources = withValuesBehind(statement, name, semantics);
	const callsAsync = input.startsState && change.beside.some((node) => hasNode(node, (inner) => isFunctionNode(inner) && inner.async === true));
	if (callsAsync || sources.some((node) => hasNode(node, ({ type }) => type === 'AwaitExpression', isFunctionNode)))
		return {
			advice: `Make \`${name}\` a \`computed(async () => ...)\` that does the waiting itself, and show it inside a \`@try\`.`,
			because: `\`${name}\` is ${changed} with a value the component waits for, ${again}`,
			items,
		};
	if (semantics.references.some(({ node }) => node.type === 'Identifier' && holds(statement, node) && isElement(node.name)))
		return {
			advice: `Read the element in the event handler that needs \`${name}\`, and make \`${name}\` there.`,
			because: `\`${name}\` is ${changed} with an element here, ${again}`,
			items,
		};
	if (input.startsState) {
		const read = semantics.references.find(({ node }) => node.type === 'Identifier' && holds(statement, node) && input.isComputed(node.name));
		return {
			advice: `Give \`${name}\` this value where it is declared, or make it a \`computed(() => ...)\`.`,
			because: read
				? `\`${name}\` is ${changed} with the computed \`${text(read.node)}\`, ${again}`
				: `\`${name}\` is ${changed} in a statement of its own here, ${again}`,
			items,
		};
	}
	const between = change.beside.find(
		(other) => other !== statement && other.start > (init?.end ?? 0) && other.type === 'VariableDeclaration',
	);
	if (between)
		return {
			advice: `Move \`${text(between)}\` below the last change to \`${name}\`.`,
			because: `It reads \`${name}\` while it is being ${changed}, ${again}`,
			items,
		};
	return {
		advice: `Make \`${name}\` a \`computed(() => ...)\` that creates everything it needs itself.`,
		because: `\`${name}\` is ${changed} in a statement of its own here, ${again}`,
		items,
	};
}

/** The node, and the first values of the constants it reads and of those they read in turn. */
export function withValuesBehind(statement: Node, name: string, semantics: ModuleSemantics): ReadonlyArray<Node> {
	const found = [statement];
	for (const from of found)
		for (const { node, binding } of semantics.references) {
			if (!binding || binding.name === name || !holds(from, node)) continue;
			const init = constInitializer(binding, semantics);
			if (init && !isFunctionNode(init) && !found.includes(init)) found.push(init);
		}
	return found;
}

const holdsItems = (init: Node | null): boolean =>
	init?.type === 'ArrayExpression' || (init?.type === 'NewExpression' && init.callee.type === 'Identifier');

/** The method a value from elsewhere is changed with, or null when one of its properties is set. */
function fillingCall({ name, change, semantics }: Input): string | null {
	for (const { node } of semantics.references) {
		if (node.type !== 'Identifier' || node.name !== name || !holds(change.statement, node)) continue;
		const member = semantics.parentOf(node);
		const call = member && semantics.parentOf(member);
		if (member?.type === 'MemberExpression' && call?.type === 'CallExpression' && call.callee === member)
			return member.property.type === 'Identifier' ? member.property.name : null;
	}
	return null;
}

/** The part of the statement that writes state or changes a value the body did not make. */
function outsideChange(statement: Node, { semantics, startsState, isState, changesOutside }: Input): Node | null {
	for (const { node, isWrite } of semantics.references) {
		if (node.type !== 'Identifier' || !holds(statement, node)) continue;
		const ancestors: Node[] = [];
		for (let at = semantics.parentOf(node); at && holds(statement, at); at = semantics.parentOf(at))
			ancestors.unshift(at);
		if (!(isWrite && !startsState && isState(node.name)) && !changesOutside(node, ancestors)) continue;
		return (
			ancestors.findLast(({ type }) =>
				['AssignmentExpression', 'UpdateExpression', 'CallExpression'].includes(type),
			) ?? null
		);
	}
	return null;
}

const holds = (outer: Node, inner: Node): boolean => inner.start >= outer.start && inner.end <= outer.end;
