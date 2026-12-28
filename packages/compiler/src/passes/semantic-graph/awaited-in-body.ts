import type { Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { getIdentifierName, hasNode, isFunctionNode, childNodes } from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type { AwaitedInBody } from '../../artifacts.ts';
import { getFrameworkApiForCall } from './imports.ts';
import type { WalkState } from './types.ts';

/** The values a component's own code waits for as it renders; code the browser runs again cannot wait for them. */
export function collectAwaitedInBody(block: Node, state: WalkState): AwaitedInBody[] {
	const semantics = state.semantic();
	const found: AwaitedInBody[] = [];
	const isRead = (id: Node) =>
		semantics.bindings.some(
			({ declarations, references }) =>
				declarations.some(({ start }) => start === id.start) && references.some(({ isWrite }) => !isWrite),
		);
	const add = (value: Node, names: ReadonlyArray<string>, stateName?: string) => {
		const awaited = firstAwait(value)!;
		const name = names.length === 1 ? names[0]! : undefined;
		const asked = expressionSource(awaited, state.source);
		found.push({
			componentName: state.currentComponentName ?? undefined,
			...(stateName ? { stateName } : {}),
			diagnostic: {
				code: 'MARKLESS_AWAITED_VALUE_IN_BODY',
				severity: 'error',
				phase: 'semantic-graph',
				title: 'The browser cannot wait for a value in a component body',
				message: `${name ? `Make \`${name}\` a \`computed(async () => ...)\`` : `Move \`${asked}\` into a \`computed(async () => ...)\``} and show it inside a \`@try\`. The browser works this value out again from the component body, and a body cannot wait there.`,
				why: 'The server can wait while it renders a component. The browser has no such pause: when it draws the component, or needs one of its values for a press or a changing part, it runs that code at once. A computed() may be async, and a @try shows something else until its value is there.',
				primarySpan: sourceSpan(awaited, state.filename),
				passId: 'tsrx-semantic-graph',
				artifactKeys: ['semanticGraph'],
				source: asked,
				suggestions: [
					{
						message: `Write \`const ${name ?? 'value'} = computed(async () => ${expressionSource(value, state.source)});\` and put the elements that show it in \`@try { ... } @pending { ... }\`.`,
					},
				],
				docsUrl: 'https://markless.dev/errors/MARKLESS_AWAITED_VALUE_IN_BODY',
			},
		});
	};
	const visit = (node: Node): void => {
		if (isFunctionNode(node)) return;
		if (node.type === 'VariableDeclarator' && node.init && firstAwait(node.init)) {
			const init = node.init;
			const isState = getFrameworkApiForCall(init, state.frameworkApiImports) === 'state';
			const value = isState && init.type === 'CallExpression' ? (init.arguments[0] ?? init) : init;
			const ids = patternIdentifiers(node.id);
			const stateName = isState ? (getIdentifierName(node.id) ?? undefined) : undefined;
			if (stateName || ids.some(isRead)) add(value, ids.map(({ name }) => name), stateName);
			return;
		}
		if (is.JSXExpressionContainer(node) && firstAwait(node.expression)) {
			add(node.expression, []);
			return;
		}
		for (const child of childNodes(node)) visit(child);
	};
	visit(block);
	return found;
}

function firstAwait(value: Node): Node | null {
	let found: Node | null = null;
	hasNode(
		value,
		(node) => {
			if (node.type === 'AwaitExpression') found ??= node;
			return found !== null;
		},
		isFunctionNode,
	);
	return found;
}
