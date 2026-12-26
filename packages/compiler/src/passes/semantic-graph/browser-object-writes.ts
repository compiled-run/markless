import type { Identifier, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { isEventAttribute } from '../../ast/events.ts';
import { getIdentifierName } from '../../ast/nodes.ts';
import { usedAs, type ModuleSemantics } from './shared-ast.ts';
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
	const roots = semantic.references.flatMap(({ node, name, binding, inTypePosition }) =>
		!binding && !inTypePosition && BROWSER_OBJECTS.has(name) && node.type === 'Identifier'
			? [node]
			: [],
	);
	const rootOf = (span: { readonly start: number; readonly end: number } | undefined) =>
		span && roots.find(({ start }) => start >= span.start && start < span.end)?.start;
	const writes = state.graph.stateWrites;
	if (!writes.some((write) => rootOf(write.targetSpan) !== undefined)) return;

	// What runs on an event or on attach shows nothing by itself.
	const uses = roots
		.map((root) => ({ root, use: browserUse(root, semantic) }))
		.flatMap(({ root, use }) => (use.written || !runsOnEvent(root, semantic) ? [use] : []));

	const reads = uses.filter((use) => !use.written);
	state.graph.stateWrites = writes.map((write) => {
		const start = rootOf(write.targetSpan);
		const use = uses.find((candidate) => candidate.start === start && candidate.written);
		return use && !reads.some((read) => overlaps(read.path, use.path))
			? { ...write, unshownBrowserObject: true as const }
			: write;
	});
}

function runsOnEvent(root: Node, semantic: ModuleSemantics): boolean {
	for (let node = semantic.parentOf(root); node; node = semantic.parentOf(node)) {
		if (node.type !== 'JSXAttribute') continue;
		const name = getIdentifierName(node.name);
		if (name !== null && (name === 'attach' || isEventAttribute(name))) return true;
	}
	return false;
}

/** The member path a browser object is used at, `window.` left out, and whether that use is a write. */
function browserUse(root: Identifier, semantic: ModuleSemantics): Use {
	const path = WINDOW_NAMES.has(root.name) ? [] : [root.name];
	let { value, parent } = usedAs(semantic, root);
	while (is.StaticMemberExpression(parent) && parent.object === value) {
		path.push(parent.property.name);
		({ value, parent } = usedAs(semantic, parent));
	}
	// `list[key] = value` writes below the path that can be named.
	if (parent?.type === 'MemberExpression' && parent.object === value) {
		value = parent;
		parent = semantic.parentOf(value);
	}
	const written =
		(parent?.type === 'AssignmentExpression' && parent.left === value) ||
		parent?.type === 'UpdateExpression' ||
		(parent?.type === 'UnaryExpression' && parent.operator === 'delete');
	return { start: root.start, path, written };
}

function overlaps(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
	return left.slice(0, right.length).every((part, index) => part === right[index]);
}
