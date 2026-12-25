import { walkNode, type AnyNode } from '../../ast/nodes.ts';

/** `import.meta.env` as the web's production client build (Vite) defines it. */
const CLIENT_ENV: Readonly<Record<string, boolean | string>> = {
	SSR: false,
	DEV: false,
	PROD: true,
	MODE: 'production',
};

export const unchained = (node: AnyNode): AnyNode =>
	node.type === 'ChainExpression' ? (node.expression as AnyNode) : node;
export const propertyName = (node: AnyNode): string | undefined =>
	!node.computed && (node.property as AnyNode | undefined)?.type === 'Identifier'
		? String((node.property as AnyNode).name)
		: undefined;

/** The value `import.meta.env.<name>` has in the web's client build, when the build defines it. */
export function clientEnvValue(node: AnyNode): boolean | string | undefined {
	const read = unchained(node);
	if (read.type !== 'MemberExpression') return undefined;
	const env = read.object as AnyNode;
	if (
		env.type !== 'MemberExpression' ||
		(env.object as AnyNode).type !== 'MetaProperty' ||
		propertyName(env) !== 'env'
	)
		return undefined;
	const name = propertyName(read);
	return name !== undefined && Object.hasOwn(CLIENT_ENV, name) ? CLIENT_ENV[name] : undefined;
}

/** The dead side of every `if` and `?:` on an `import.meta.env` value: code a client build drops, such as a server half. */
export function clientDeadBranches(program: AnyNode): AnyNode[] {
	const dead: AnyNode[] = [];
	walkNode(program, (node) => {
		const branch = takenBranch(node);
		if (branch?.dead) dead.push(branch.dead);
	});
	return dead;
}

/** The branch an `if` or `?:` on an `import.meta.env` value takes in a client build; the other is dead code there. */
export function takenBranch(
	node: AnyNode,
): { readonly taken: AnyNode | null; readonly dead: AnyNode | null } | undefined {
	if (node.type !== 'IfStatement' && node.type !== 'ConditionalExpression') return undefined;
	let test = node.test as AnyNode;
	let negated = false;
	while (test.type === 'UnaryExpression' && test.operator === '!') {
		negated = !negated;
		test = test.argument as AnyNode;
	}
	const value = clientEnvValue(test);
	if (value === undefined) return undefined;
	const consequent = node.consequent as AnyNode;
	const alternate = (node.alternate as AnyNode | null | undefined) ?? null;
	return Boolean(value) !== negated
		? { taken: consequent, dead: alternate }
		: { taken: alternate, dead: consequent };
}
