import { describe, expect, it } from 'vitest';
import { nativeReaders, type NativeViewPayload } from '../../src/native-view.ts';

const page = (part: Partial<NativeViewPayload>): Pick<NativeViewPayload, 'nodes' | 'slots' | 'styleCases' | 'title'> => ({
	nodes: [],
	...part,
});

describe('which outputs read each cell (payload readers)', () => {
	it('a text reads the cells of its parts; a payload nothing reads has no readers', () => {
		expect(
			nativeReaders(page({ nodes: [{ kind: 'text', id: 't', parent: null, parts: [{ text: 'n ' }, { cell: 'state:n' }] }] })),
		).toEqual({ cells: { 'state:n': { nodes: ['t'] } }, always: {} });
		expect(nativeReaders(page({ nodes: [{ kind: 'text', id: 't', parent: null, parts: [{ text: 'fixed' }] }] }))).toBeUndefined();
	});

	it("a row's output also reads the cells its list (and the lists around it) read", () => {
		const readers = nativeReaders(
			page({
				nodes: [
					{ kind: 'repeat', id: 'outer', parent: null, list: { cell: 'state:groups' }, key: ['id'] },
					{ kind: 'repeat', id: 'inner', parent: null, row: 'outer', list: { member: { item: 'outer' }, property: 'items' }, key: ['id'] },
					{ kind: 'text', id: 'name', parent: null, row: 'inner', parts: [{ expr: { member: { item: 'inner' }, property: 'name' } }] },
				],
			}),
		);
		expect(readers?.cells['state:groups']?.nodes).toEqual(['outer', 'inner', 'name']);
	});

	it('what no cell holds (a field, focus, the clock) is read after every event', () => {
		const readers = nativeReaders(
			page({
				nodes: [
					{ kind: 'text', id: 'typed', parent: null, parts: [{ expr: { field: 'input' } }] },
					{ kind: 'text', id: 'clock', parent: null, parts: [{ expr: { call: 'Date.now', arguments: [] } }] },
					{ kind: 'text', id: 'plain', parent: null, parts: [{ expr: { call: 'Math.abs', arguments: [{ cell: 'state:n' }] } }] },
				],
			}),
		);
		expect(readers?.always).toEqual({ nodes: ['typed', 'clock'] });
		expect(readers?.cells).toEqual({ 'state:n': { nodes: ['plain'] } });
	});

	it("a script computed reads its bindings' cells whatever the author named them, and its elements after every event", () => {
		const readers = nativeReaders(
			page({
				nodes: [
					{
						kind: 'text',
						id: 'sum',
						parent: null,
						parts: [{ expr: { script: 'f', bindings: { cell: { cell: 'state:a' }, field: { fields: { x: 'state:b' } }, event: { value: { cell: 'state:c' } } } } }],
					},
					{ kind: 'text', id: 'box', parent: null, parts: [{ expr: { script: 'g', bindings: { el: { elements: { literal: 'h0' } } } } }] },
				],
			}),
		);
		expect(readers?.cells).toEqual({ 'state:a': { nodes: ['sum'] }, 'state:b': { nodes: ['sum'] }, 'state:c': { nodes: ['sum'] } });
		expect(readers?.always).toEqual({ nodes: ['box'] });
	});

	it("a slot read only while a style case holds is read again when the case's cells move", () => {
		const readers = nativeReaders(
			page({
				nodes: [{ kind: 'element', id: 'box', element: 'div', parent: null, style: ['width: ', { slot: 'w' }, 'px'] }],
				slots: [{ id: 'w', value: { cell: 'state:width' }, when: { case: 'open', value: true } }],
				styleCases: [{ id: 'open', value: { cell: 'state:open' } }],
				title: [{ cell: 'state:name' }],
			}),
		);
		expect(readers?.cells).toEqual({
			'state:width': { slots: ['w'] },
			'state:open': { slots: ['w'], cases: ['open'] },
			'state:name': { title: true },
		});
	});
});
