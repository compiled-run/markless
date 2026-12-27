import { expect, test } from 'vitest';
import { limitsBeforeValue } from '../src/ast/tsrx.ts';

const order = (...names: Array<string | null>) => limitsBeforeValue(names, (name) => name);

test('a value comes after the limits written behind it', () => {
	expect(order('type', 'value', 'min', 'max', 'class')).toEqual(['type', 'min', 'max', 'value', 'class']);
	expect(order('value', 'class', 'type')).toEqual(['class', 'type', 'value']);
});

test('nothing moves when the limits already come first or there is no value', () => {
	expect(order('max', 'value', 'class')).toEqual(['max', 'value', 'class']);
	expect(order('class', 'max')).toEqual(['class', 'max']);
});

test('a value never moves past a spread, which may bring its own value', () => {
	expect(order('value', null, 'max')).toEqual(['value', null, 'max']);
	expect(order('value', 'min', null, 'max')).toEqual(['min', 'value', null, 'max']);
});
