import { DEVICE_MODULE, targetConstants } from '@markless/serializer/native-device';
import { PLATFORM_PIECES_NAMESPACE } from '@markless/serializer/native-view';
import type { JSXIfExpression } from '@markless/yuku';
import {
	walk,
	type CallExpression,
	type FunctionDeclaration,
	type JSXMemberExpression,
	type MemberExpression,
	type Node,
	type Program,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { getIdentifierName, memberKey } from '../../ast/nodes.ts';
import { isEventAttribute } from '../../ast/events.ts';
import { expressionSource } from '../../ast/source.ts';
import { declarationOf, unwrapExpressionContainer } from '../../ast/tsrx.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { armStatements, ifChainOf } from './if-chain.ts';
import { applyWebDeviceEdits } from './web-device-edits.ts';
import type { DeviceTargetFacts, SemanticDeviceObject } from '../../artifacts.ts';
import type { WalkState } from './types.ts';

// What `@markless/device` and `platform` are at build time for the target being built: an `@if` they decide keeps one
// arm, and on the web a feature is absent from the output.

export type TargetValue =
	| { readonly known: true; readonly value: unknown }
	| { readonly known: false };

const UNKNOWN: TargetValue = { known: false };

/** The export of `@markless/device` an identifier names, when it resolves to that module-scope import. */
export function deviceExportOf(node: Node, state: WalkState): string | null {
	if (node.type !== 'Identifier' && node.type !== 'JSXIdentifier') return null;
	const semantic = state.semantic();
	const symbol = resolvedSymbolAt(semantic, node.start);
	if (symbol !== null && semantic.scopes[semantic.bindings[symbol]!.scope.id]!.kind !== 'module')
		return null;
	const entry = state.graph.moduleImports.find(
		(item) => item.localName === node.name && !item.typeOnly,
	);
	return entry?.source === DEVICE_MODULE && entry.importedName ? entry.importedName : null;
}

/** Whether this module imports `@markless/device`: when it does not, nothing here has anything to fold or remove. */
const importsDevice = (state: WalkState): boolean =>
	state.graph.moduleImports.some((entry) => entry.source === DEVICE_MODULE && !entry.typeOnly);

/** The root identifier of a member chain or call (`network` in `network.online`, `haptics` in `haptics.tap()`). */
export function deviceRootOf(node: Node): Node {
	if (node.type === 'MemberExpression') return deviceRootOf(node.object);
	if (node.type === 'CallExpression') return deviceRootOf(node.callee);
	return node.type === 'ChainExpression' ? deviceRootOf(node.expression) : node;
}

/** The value of an expression on the build's target, when only literals and target constants decide it. */
export function targetValue(node: Node, state: WalkState): TargetValue {
	if (is.Wrapper(node)) return targetValue(node.expression, state);
	switch (node.type) {
		case 'ChainExpression':
			return targetValue(node.expression, state);
		case 'Literal':
			return typeof node.value === 'object' && node.value !== null
				? UNKNOWN
				: { known: true, value: node.value };
		case 'MemberExpression': {
			const property = memberKey(node);
			const exported = deviceExportOf(node.object, state);
			if (property === null || exported === null) return UNKNOWN;
			const fields = targetConstants(state.target)[exported];
			return fields && Object.hasOwn(fields, property)
				? { known: true, value: fields[property] }
				: UNKNOWN;
		}
		case 'UnaryExpression': {
			const operand = targetValue(node.argument, state);
			return node.operator === '!' && operand.known
				? { known: true, value: !operand.value }
				: UNKNOWN;
		}
		case 'LogicalExpression': {
			const left = targetValue(node.left, state);
			if (!left.known) return UNKNOWN;
			const decided =
				node.operator === '&&'
					? !left.value
					: node.operator === '||'
						? !!left.value
						: left.value != null;
			return decided ? left : targetValue(node.right, state);
		}
		case 'BinaryExpression': {
			if (node.operator !== '===' && node.operator !== '!==') return UNKNOWN;
			const left = targetValue(node.left, state);
			const right = targetValue(node.right, state);
			if (!left.known || !right.known) return UNKNOWN;
			return {
				known: true,
				value: (left.value === right.value) === (node.operator === '==='),
			};
		}
		case 'ConditionalExpression': {
			const test = targetValue(node.test, state);
			return test.known
				? targetValue(test.value ? node.consequent : node.alternate, state)
				: UNKNOWN;
		}
		default:
			return UNKNOWN;
	}
}

/** True when an expression reads a `@markless/device` constant: only those fold, so literal-only tests keep today's meaning. */
export function readsTargetConstant(node: Node, state: WalkState): boolean {
	let reads = false;
	walk(node, {
		MemberExpression({ object }, path) {
			if (deviceExportOf(object, state) === null) return;
			reads = true;
			path.stop();
		},
	});
	return reads;
}

/**
 * The arm an `@if` chain shows on this target when target constants decide it (null: none), recorded so markup
 * collection folds the same sites; undefined when the chain stays a live branch.
 */
export function foldedIfArm(node: JSXIfExpression, state: WalkState): number | null | undefined {
	if (state.foldedIfs.has(node)) return state.foldedIfs.get(node);
	if (!importsDevice(state)) return undefined;
	const chain = ifChainOf(node);
	if (!chain.tests.some((test) => readsTargetConstant(test, state))) return undefined;
	let chosen: number | null | undefined;
	for (const [index, test] of chain.tests.entries()) {
		const value = targetValue(test, state);
		if (!value.known) return undefined;
		if (value.value) {
			chosen = index;
			break;
		}
	}
	if (chosen === undefined) chosen = chain.arms[chain.tests.length] ? chain.tests.length : null;
	state.foldedIfs.set(node, chosen);
	return chosen;
}

/** A change a web build makes to authored handler code: remove a device call, or write a constant in place of a read. */
export type WebDeviceEdit = { readonly start: number; readonly end: number; readonly text: string };

const isDeviceCallOf = (node: Node, state: WalkState): boolean =>
	node.type === 'CallExpression' && deviceExportOf(deviceRootOf(node), state) !== null;

/** True when a statement always leaves its block (`return`, `throw`, or a block ending in one). */
const exits = (node: Node | null | undefined): boolean =>
	node?.type === 'BlockStatement'
		? exits(node.body.at(-1))
		: node?.type === 'ReturnStatement' || node?.type === 'ThrowStatement';

/**
 * On the web every `@markless/device` feature is absent. Walks the module as the web will run it (skipping what a
 * `platform` check rules out) and records: a device call whose result nothing uses is removed; a read of a target
 * constant is written as that constant; anything else needs an answer the web cannot give and is refused with
 * `MARKLESS_DEVICE_WEB_ABSENT`.
 */
export function collectWebDeviceAbsence(program: Program, state: WalkState): WebDeviceEdit[] {
	const edits: WebDeviceEdit[] = [];
	if (!importsDevice(state)) return edits;
	const write = ({ start, end }: Node, text: string) => edits.push({ start, end, text });
	// Names the kept code mentions: a module function only they name runs on the web at all.
	const named = new Set<string>();
	const visitStatements = (statements: ReadonlyArray<Node>) => {
		for (const statement of statements) {
			visit(statement);
			if (statement.type !== 'IfStatement') continue;
			const test = targetValue(statement.test, state);
			if (test.known && exits(test.value ? statement.consequent : statement.alternate)) return;
		}
	};
	/** Records what one node needs on the web; true when that answers for everything inside it. */
	const settles = (node: Node): boolean => {
		switch (node.type) {
			case 'ImportDeclaration':
				return true;
			case 'Identifier':
			case 'JSXIdentifier':
				named.add(node.name);
				return true;
			case 'JSXElement': {
				const tag = node.openingElement.name;
				if (
					tag.type !== 'JSXMemberExpression' ||
					deviceExportOf(tag.object, state) !== PLATFORM_PIECES_NAMESPACE
				)
					return false;
				refuseNativeOnWeb(tag, state);
				return true;
			}
			case 'JSXIfExpression': {
				const folded = state.foldedIfs.get(node);
				if (folded === undefined) return false;
				if (folded !== null) visitStatements(armStatements(ifChainOf(node).arms[folded]));
				return true;
			}
			case 'JSXExpressionContainer':
				return state.foldedTexts.has(node);
			case 'BlockStatement':
			case 'Program':
				visitStatements(node.body);
				return true;
			case 'IfStatement':
			case 'ConditionalExpression': {
				const test = targetValue(node.test, state);
				if (!test.known) return false;
				write(node.test, JSON.stringify(test.value));
				const taken = test.value ? node.consequent : node.alternate;
				if (taken) visit(taken);
				return true;
			}
			case 'ExpressionStatement': {
				const { expression } = node;
				const call = expression.type === 'AwaitExpression' ? expression.argument : expression;
				if (!isDeviceCallOf(call, state)) return false;
				write(node, ';');
				return true;
			}
			case 'JSXAttribute': {
				// An event handler's result is never used, so `onClick={() => haptics.tap()}` loses its call.
				const name = getIdentifierName(node.name);
				const handler = unwrapExpressionContainer(node.value);
				if (
					!name ||
					!isEventAttribute(name) ||
					handler?.type !== 'ArrowFunctionExpression' ||
					!isDeviceCallOf(handler.body, state)
				)
					return false;
				write(handler.body, 'void 0');
				return true;
			}
			case 'MemberExpression':
			case 'CallExpression': {
				if (deviceExportOf(deviceRootOf(node), state) === null) return false;
				const value = targetValue(node, state);
				if (value.known) write(node, JSON.stringify(value.value));
				else refuseOnWeb(node, state);
				return true;
			}
			default:
				return false;
		}
	};
	const visit = (from: Node): void =>
		walk(from, {
			enter(node, path) {
				if (settles(node)) path.skip();
			},
		});
	visitNamedFunctions(program, named, visit);
	return edits;
}

/**
 * Visits a module's statements, and each of its functions once `named` holds its name: one nothing names never runs.
 * Returns the functions left out.
 */
function visitNamedFunctions(
	program: Program,
	named: ReadonlySet<string>,
	visit: (node: Node) => void,
): string[] {
	const waiting = new Map<string, FunctionDeclaration>();
	for (const statement of program.body) {
		if (statement.type === 'FunctionDeclaration' && statement.id)
			waiting.set(statement.id.name, statement);
		else visit(statement);
	}
	for (let changed = true; changed;) {
		changed = false;
		for (const [name, declaration] of waiting) {
			if (!named.has(name)) continue;
			waiting.delete(name);
			changed = true;
			visit(declaration);
		}
	}
	return [...waiting.keys()];
}

/** Every `native.*` element: the platform's own piece, which a web build does not have. */
function refuseNativeOnWeb(tag: JSXMemberExpression, state: WalkState): void {
	const name = expressionSource(tag, state.source);
	state.graph.diagnostics.push({
		code: 'MARKLESS_DEVICE_WEB_ABSENT',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A native element does not exist on the web',
		message: [
			`\`<${name}>\` does not exist on the web: everything under \`native.*\` is drawn by iOS or Android. Guard it in the component that renders it, and draw the web's version with \`drawer\` from @markless/ui:`,
			'',
			'\t@if (!platform.web) {',
			`\t\t<${name} …>…</${name}>`,
			'\t} @else {',
			'\t\t<drawer.root …>…</drawer.root>',
			'\t}',
			'',
			"`platform` comes from @markless/device. `modal` or a plain `<dialog>` also work for the web.",
		].join('\n'),
		why: 'Everything under native.* is drawn by iOS or Android; a web build removes a guarded use and has nothing to draw for any other.',
		primarySpan: { filename: state.filename, start: tag.start, end: tag.end },
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					"Wrap it in @if (!platform.web) { … } @else { <drawer.root …>…</drawer.root> }, with platform imported from @markless/device.",
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_DEVICE_WEB_ABSENT',
	});
}

function refuseOnWeb(node: MemberExpression | CallExpression, state: WalkState): void {
	const { start, end } = node;
	if (
		state.graph.diagnostics.some(
			(d) => d.code === 'MARKLESS_DEVICE_WEB_ABSENT' && d.primarySpan?.start === start,
		)
	)
		return;
	const name = deviceExportOf(deviceRootOf(node), state) ?? 'a device feature';
	state.graph.diagnostics.push({
		code: 'MARKLESS_DEVICE_WEB_ABSENT',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A device feature is absent on the web',
		message: `\`${expressionSource(node, state.source)}\` needs an answer from \`${name}\`, which a web build does not have; put it inside a \`platform\` check, such as \`@if (!platform.web)\`, in the component that uses it (a check in a parent in another file does not cover it)`,
		why: 'On the web, @markless/device features are absent: there is no value to show or wait for.',
		primarySpan: { filename: state.filename, start, end },
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Wrap the use in @if (!platform.web) { ... } in the markup of the component that uses it, or start the handler with if (platform.web) return;',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_DEVICE_WEB_ABSENT',
	});
}

/**
 * Components this target never renders: not exported, never named by code the target keeps, and named by an arm the
 * target's constants removed. The analysis skips them, so no output carries their markup or code.
 */
export function componentsAbsentOnTarget(program: Program, state: WalkState): ReadonlySet<string> {
	if (!importsDevice(state)) return new Set();
	const kept = new Set<string>();
	const removed = new Set<string>();
	const names = (from: Node, into: Set<string>): void =>
		walk(from, {
			enter(node, path) {
				if (node.type === 'ImportDeclaration') path.skip();
				if (node.type === 'Identifier' || node.type === 'JSXIdentifier') into.add(node.name);
				if (node.type !== 'JSXIfExpression' || into !== kept) return;
				const folded = foldedIfArm(node, state);
				if (folded === undefined) return;
				const chain = ifChainOf(node);
				for (const [index, arm] of chain.arms.entries())
					if (arm) names(arm, index === folded ? kept : removed);
				for (const test of chain.tests) names(test, kept);
				path.skip();
			},
		});
	const unnamed = visitNamedFunctions(program, kept, (node) => names(node, kept));
	return new Set(unnamed.filter((name) => removed.has(name)));
}

/** True when an assignment target is a field of a device object a component made (`cam.facing`). */
function writesDeviceObject(target: Node, state: WalkState): boolean {
	const objects = state.graph.deviceObjects;
	if (!objects?.length || target.type !== 'MemberExpression') return false;
	let root: Node = target;
	while (root.type === 'MemberExpression') root = root.object;
	if (root.type !== 'Identifier') return false;
	const semantic = state.semantic();
	const symbol = resolvedSymbolAt(semantic, root.start);
	const declared = symbol === null ? undefined : semantic.bindings[symbol]?.declarations[0]?.start;
	return declared !== undefined && objects.some((object) => object.bindingStart === declared);
}

/** What a Node build passes as `deviceTargetFacts`; the browser's in-page compiler does not, so it never bundles this. */
export const DEVICE_TARGET_FACTS: DeviceTargetFacts = {
	foldedIfArm,
	foldedText({ expression }, state) {
		if (!importsDevice(state)) return undefined;
		const value = targetValue(expression, state);
		return value.known && readsTargetConstant(expression, state)
			? String(value.value ?? '')
			: undefined;
	},
	componentsAbsentOnTarget,
	collectWebDeviceAbsence,
	deviceObjectOf,
	collectDeviceObjects,
	writesDeviceObject,
	applyWebDeviceEdits,
};

/** The device export a declarator's initializer calls to make a device object, or null. */
export function deviceObjectOf(init: Node | null, state: WalkState): string | null {
	return init?.type === 'CallExpression' && init.callee.type === 'Identifier'
		? deviceExportOf(init.callee, state)
		: null;
}

/** Every component's device objects, from its body's `const name = device()` declarations. */
export function collectDeviceObjects(program: Program, state: WalkState): SemanticDeviceObject[] {
	const facts: SemanticDeviceObject[] = [];
	if (!importsDevice(state)) return facts;
	for (const statement of program.body) {
		const declaration =
			statement.type === 'ExportDefaultDeclaration'
				? statement.declaration
				: declarationOf(statement);
		if (declaration.type !== 'FunctionDeclaration' || !declaration.id) continue;
		const componentName = declaration.id.name;
		for (const inner of declaration.body?.body ?? []) {
			if (inner.type !== 'VariableDeclaration' || inner.kind !== 'const') continue;
			for (const { id, init } of inner.declarations) {
				const device = deviceObjectOf(init, state);
				if (device && id.type === 'Identifier')
					facts.push({ name: id.name, componentName, device, bindingStart: id.start });
			}
		}
	}
	return facts;
}
