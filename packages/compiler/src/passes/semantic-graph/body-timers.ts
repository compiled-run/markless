import type { Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { isFunctionNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import { isGlobalObject, unresolvedReferences } from '../../js-ast.ts';
import { timerInBodyDiagnostic } from './diagnostics.ts';
import type { ModuleSemantics } from './shared-ast.ts';

const TIMERS = { setInterval: 'clearInterval', setTimeout: 'clearTimeout' } as const;

type TimerName = keyof typeof TIMERS;

const isTimerName = (name: string): name is TimerName => Object.hasOwn(TIMERS, name);

/** The timers a component's own body starts, rather than a function written inside it. */
export function collectBodyTimers(
	component: Node,
	semantics: ModuleSemantics,
	filename: string,
): SemanticGraphDiagnostic[] {
	return unresolvedReferences(semantics).flatMap(({ node, inTypePosition }) => {
		if (inTypePosition) return [];
		const timer = timerRead(node, semantics);
		if (!timer) return [];
		const call = semantics.parentOf(timer.callee);
		if (call?.type !== 'CallExpression' || call.callee !== timer.callee) return [];
		if (!runsInBodyOf(component, call, semantics)) return [];
		return [
			timerInBodyDiagnostic({
				timer: timer.name,
				clear: TIMERS[timer.name],
				span: sourceSpan(call, filename),
			}),
		];
	});
}

function timerRead(
	node: Node,
	semantics: ModuleSemantics,
): { readonly name: TimerName; readonly callee: Node } | null {
	if (node.type !== 'Identifier') return null;
	if (isTimerName(node.name)) return { name: node.name, callee: node };
	const member = semantics.parentOf(node);
	return member &&
		is.StaticMemberExpression(member) &&
		isGlobalObject(semantics, member.object) &&
		isTimerName(member.property.name)
		? { name: member.property.name, callee: member }
		: null;
}

function runsInBodyOf(component: Node, call: Node, semantics: ModuleSemantics): boolean {
	for (let node = semantics.parentOf(call); node; node = semantics.parentOf(node)) {
		// The analysis holds its own tree of the module, so the component is matched by its place.
		if (isFunctionNode(node)) return node.start === component.start && node.end === component.end;
		if (node.type === 'ClassBody' || node.type === 'JSXExpressionContainer') return false;
	}
	return false;
}
