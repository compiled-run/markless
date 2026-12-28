import { expect, test } from 'vitest';
import { marklessHandsBack } from '../src/fns/hands-back.ts';

type Write = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string>; readonly value?: unknown };

function page(values: Record<string, unknown>, computeds: ReadonlyArray<string> = []) {
	const announced: Array<readonly [string, ReadonlyArray<string>]> = [];
	const graph = {
		read: (id: string) => values[id],
		write: ({ graphNodeId, value }: Write) => void (values[graphNodeId] = value),
		changed: ({ graphNodeId, path = [] }: Write) => void announced.push([graphNodeId, path]),
	};
	return { announced, write: (value: Write) => marklessHandsBack({ graph }, ['state:v'], computeds).graph.write(value) };
}

test('a write that leaves a handed state as it was still counts as a change', () => {
	const { announced, write } = page({ 'state:v': 'abcde' });
	write({ graphNodeId: 'state:v', path: [], value: 'abcde' });
	expect(announced).toEqual([['state:v', []]]);
});

test('a write that changes the state announces itself, and another state is none of its business', () => {
	const { announced, write } = page({ 'state:v': 'abcde', 'state:n': 1 });
	write({ graphNodeId: 'state:v', value: 'abc' });
	write({ graphNodeId: 'state:n', value: 1 });
	expect(announced).toEqual([]);
});

test('a computed handed on is announced after every write, as it can come out the same', () => {
	const { announced, write } = page({ 'state:v': 'a' }, ['computed:big']);
	write({ graphNodeId: 'state:v', value: 'b' });
	expect(announced).toEqual([['computed:big', []]]);
});
