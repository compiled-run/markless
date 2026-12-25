import { isEventAttribute } from '../../ast/events.ts';
import { childNodes, getIdentifierName, unwrapTypeAssertion, type AnyNode } from '../../ast/nodes.ts';
import { ownedModuleAst } from './shared-ast.ts';
import type { WalkState } from './types.ts';

const WINDOW_NAMES = new Set(['window', 'self', 'globalThis']);
const BROWSER_OBJECTS = new Set([
	...WINDOW_NAMES,
	'document',
	'location',
	'history',
	'navigator',
	'screen',
	'localStorage',
	'sessionStorage',
]);

type Use = { readonly start: number; readonly path: ReadonlyArray<string>; readonly written: boolean };

/** Marks each write into a browser object, such as `document.cookie`, that no code able to show it reads back. */
export function markUnshownBrowserWrites(state: WalkState): void {
	const semantic = state.semantic();
	const roots = new Set<number>();
	for (const reference of semantic.references)
		if (!reference.binding && !reference.inTypePosition && BROWSER_OBJECTS.has(reference.name))
			roots.add(reference.node.start);
	const rootOf = (span: { readonly start: number; readonly end: number } | undefined) =>
		span && [...roots].find((start) => start >= span.start && start < span.end);
	const writes = state.graph.stateWrites;
	if (roots.size === 0 || !writes.some((write) => rootOf(write.targetSpan) !== undefined)) return;

	const uses: Use[] = [];
	const ancestors: AnyNode[] = [];
	const visit = (node: AnyNode): void => {
		if (node.type === 'Identifier' && roots.has(node.start as number)) {
			const use = browserUse(node, ancestors);
			// What runs on an event or on attach shows nothing by itself.
			if (use.written || !ancestors.some(runsOnEvent)) uses.push(use);
			return;
		}
		ancestors.push(node);
		const opening = node.openingElement as AnyNode | undefined;
		if (opening) visit(opening);
		for (const child of childNodes(node)) visit(child);
		ancestors.pop();
	};
	visit(ownedModuleAst(state, state.source, state.filename));

	const reads = uses.filter((use) => !use.written);
	state.graph.stateWrites = writes.map((write) => {
		const start = rootOf(write.targetSpan);
		const use = uses.find((candidate) => candidate.start === start && candidate.written);
		return use && !reads.some((read) => overlaps(read.path, use.path))
			? { ...write, unshownBrowserObject: true as const }
			: write;
	});
}

function runsOnEvent(node: AnyNode): boolean {
	if (node.type !== 'JSXAttribute') return false;
	const name = getIdentifierName(node.name as AnyNode | undefined);
	return name !== null && (name === 'attach' || isEventAttribute(name));
}

/** The member path a browser object is used at, `window.` left out, and whether that use is a write. */
function browserUse(root: AnyNode, ancestors: ReadonlyArray<AnyNode>): Use {
	const name = getIdentifierName(root)!;
	const path = WINDOW_NAMES.has(name) ? [] : [name];
	let node = root;
	let index = ancestors.length - 1;
	for (; index >= 0; index--) {
		const parent = ancestors[index]!;
		if (parent.type === 'MemberExpression' && parent.object === node && parent.computed !== true) {
			const property = getIdentifierName(parent.property as AnyNode | undefined);
			if (!property) break;
			path.push(property);
		} else if (unwrapTypeAssertion(parent) !== unwrapTypeAssertion(node)) break;
		node = parent;
	}
	// `list[key] = value` writes below the path that can be named.
	const parent = ancestors[index];
	const target =
		parent?.type === 'MemberExpression' && parent.object === node && parent.computed === true
			? { node: parent, parent: ancestors[index - 1] }
			: { node, parent };
	const written =
		(target.parent?.type === 'AssignmentExpression' && target.parent.left === target.node) ||
		target.parent?.type === 'UpdateExpression' ||
		(target.parent?.type === 'UnaryExpression' && target.parent.operator === 'delete');
	return { start: root.start as number, path, written };
}

function overlaps(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
	return left.slice(0, right.length).every((part, index) => part === right[index]);
}
