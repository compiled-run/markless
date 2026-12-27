import { describe, expect, it } from 'vitest';
import { parseModule } from '../src/js-ast.ts';
import { expressionTreeOf } from '../src/passes/semantic-graph/expression-tree.ts';

const tree = (text: string) => {
	const [statement] = parseModule(`(${text});`, 'expression.ts').body;
	if (statement?.type !== 'ExpressionStatement') throw new Error(`no expression in ${text}`);
	return expressionTreeOf(statement.expression);
};
const read = (name: string) => ({ kind: 'read', name });

describe('optional chains in the expression tree', () => {
	it('marks the `?.` link and every link after it in its chain, as JavaScript ends the whole chain there', () => {
		expect(tree('user?.home.city')).toEqual({
			kind: 'member',
			object: { kind: 'member', object: read('user'), property: 'home', optional: true },
			property: 'city',
			optional: true,
		});
	});

	it('leaves the links before the `?.` and a parenthesized chain\'s outer reads plain', () => {
		expect(tree('user.home?.city')).toEqual({
			kind: 'member',
			object: { kind: 'member', object: read('user'), property: 'home' },
			property: 'city',
			optional: true,
		});
		expect(tree('(user?.home).city')).toEqual({
			kind: 'member',
			object: { kind: 'member', object: read('user'), property: 'home', optional: true },
			property: 'city',
		});
	});
});
