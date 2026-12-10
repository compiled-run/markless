import type { AnalyzedModule } from '../../js-ast.ts';
import { globalMethodOf, isGlobal, keyName, unwrap, type Ast } from './call-reach-ast.ts';
import type { UnfollowableReason } from './call-reach-types.ts';

const DESCRIPTOR_METHODS = new Set([
	'defineProperty',
	'defineProperties',
	'create',
	'setPrototypeOf',
]);

/** Why a call or `new` cannot be followed, or null when it can. */
export function unfollowableCall(module: AnalyzedModule, call: Ast): UnfollowableReason | null {
	const callee = unwrap(call.callee as Ast);
	if (isGlobal(module, callee, 'Proxy')) return 'proxy';
	if (isGlobal(module, callee, 'eval') || isGlobal(module, callee, 'Function'))
		return 'code-from-text';
	const method = globalMethodOf(module, callee);
	if (!method) return null;
	if (method.global === 'Reflect') return 'reflection';
	if (
		method.global === 'Object' &&
		DESCRIPTOR_METHODS.has(method.method) &&
		descriptorsRunCode(method.method, call.arguments as Ast[])
	)
		return 'property-descriptor';
	return null;
}

// A prototype change, or a descriptor that can run code: a getter or setter, or one the analysis cannot read.
function descriptorsRunCode(method: string, args: Ast[]): boolean {
	if (method === 'setPrototypeOf') return true;
	if (method === 'defineProperty') return descriptorRunsCode(args[2]);
	const descriptors = method === 'create' || method === 'defineProperties' ? args[1] : undefined;
	if (!descriptors) return false;
	const map = unwrap(descriptors);
	if (map.type !== 'ObjectExpression') return true;
	for (const property of map.properties as Ast[]) {
		if (property.type !== 'Property' || property.computed) return true;
		if (descriptorRunsCode(property.value as Ast)) return true;
	}
	return false;
}

function descriptorRunsCode(descriptor: Ast | undefined): boolean {
	if (!descriptor) return false;
	const node = unwrap(descriptor);
	if (node.type !== 'ObjectExpression') return true;
	for (const property of node.properties as Ast[]) {
		if (property.type !== 'Property' || property.computed) return true;
		const key = keyName(property.key as Ast);
		if (key === 'get' || key === 'set') return true;
	}
	return false;
}
