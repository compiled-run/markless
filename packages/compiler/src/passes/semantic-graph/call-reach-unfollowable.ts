import type { CallExpression, NewExpression, Node, Property } from '@markless/yuku/yuku';
import { unwrap } from '@markless/yuku/yuku/utils';
import type { AnalyzedModule } from '../../js-ast.ts';
import { globalMethodOf, isGlobal, keyName } from './call-reach-ast.ts';
import type { UnfollowableReason } from './call-reach-types.ts';

/** Why a call or `new` cannot be followed, or null when it can. */
export function unfollowableCall(
	module: AnalyzedModule,
	call: CallExpression | NewExpression,
): UnfollowableReason | null {
	const callee = unwrap(call.callee);
	if (isGlobal(module, callee, 'Proxy')) return 'proxy';
	if (isGlobal(module, callee, 'eval') || isGlobal(module, callee, 'Function'))
		return 'code-from-text';
	const method = globalMethodOf(module, callee);
	if (method?.global === 'Reflect') return 'reflection';
	return method?.global === 'Object' && descriptorsRunCode(method.method, call.arguments)
		? 'property-descriptor'
		: null;
}

// A prototype change, or a descriptor that can run code: a getter or setter, or one the analysis cannot read.
function descriptorsRunCode(method: string, args: ReadonlyArray<Node>): boolean {
	switch (method) {
		case 'setPrototypeOf':
			return true;
		case 'defineProperty':
			return descriptorRunsCode(args[2]);
		case 'create':
		case 'defineProperties':
			return someProperty(args[1], ({ value }) => descriptorRunsCode(value));
		default:
			return false;
	}
}

const descriptorRunsCode = (descriptor: Node | undefined): boolean =>
	someProperty(descriptor, ({ key }) => ['get', 'set'].includes(keyName(key) ?? ''));

/** Whether an object literal has a property that passes `test`; an object or key the analysis cannot read counts as one. */
function someProperty(node: Node | undefined, test: (property: Property) => boolean): boolean {
	if (!node) return false;
	const object = unwrap(node);
	return (
		object.type !== 'ObjectExpression' ||
		object.properties.some(
			(property) => property.type !== 'Property' || property.computed || test(property),
		)
	);
}
