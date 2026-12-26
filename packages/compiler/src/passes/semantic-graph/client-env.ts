import type { MemberExpression, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { walkNode } from '../../ast/nodes.ts';

/** `import.meta.env` as the web's production client build (Vite) defines it. */
const CLIENT_ENV: Readonly<Record<string, boolean | string>> = {
	SSR: false,
	DEV: false,
	PROD: true,
	MODE: 'production',
};

export const unchained = (node: Node): Node =>
	node.type === 'ChainExpression' ? node.expression : node;

export function propertyName(member: MemberExpression): string | undefined {
	return is.StaticMemberExpression(member) && member.property.type === 'Identifier'
		? member.property.name
		: undefined;
}

/** The value `import.meta.env.<name>` has in the web's client build, when the build defines it. */
export function clientEnvValue(node: Node): boolean | string | undefined {
	const read = unchained(node);
	if (read.type !== 'MemberExpression') return undefined;
	const env = read.object;
	if (
		env.type !== 'MemberExpression' ||
		env.object.type !== 'MetaProperty' ||
		propertyName(env) !== 'env'
	)
		return undefined;
	const name = propertyName(read);
	return name !== undefined && Object.hasOwn(CLIENT_ENV, name) ? CLIENT_ENV[name] : undefined;
}

/** The dead side of every `if` and `?:` on an `import.meta.env` value: code a client build drops, such as a server half. */
export function clientDeadBranches(program: Node): Node[] {
	const dead: Node[] = [];
	walkNode(program, (node) => {
		const branch = takenBranch(node);
		if (branch?.dead) dead.push(branch.dead);
	});
	return dead;
}

type TakenBranch = { readonly taken: Node | null; readonly dead: Node | null };

/** The branch an `if` or `?:` on an `import.meta.env` value takes in a client build; the other is dead code there. */
export function takenBranch(node: Node): TakenBranch | undefined {
	if (node.type !== 'IfStatement' && node.type !== 'ConditionalExpression') return undefined;
	let { test } = node;
	let negated = false;
	while (test.type === 'UnaryExpression' && test.operator === '!') {
		negated = !negated;
		test = test.argument;
	}
	const value = clientEnvValue(test);
	if (value === undefined) return undefined;
	const { consequent, alternate } = node;
	return Boolean(value) !== negated
		? { taken: consequent, dead: alternate }
		: { taken: alternate, dead: consequent };
}
