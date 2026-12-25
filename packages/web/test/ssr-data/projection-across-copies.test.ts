import { expect, test, vi } from 'vitest';
import type * as Renderer from '../../src/ssr-data/renderer.ts';

const load = async (): Promise<typeof Renderer> => {
	vi.resetModules();
	return await import('../../src/ssr-data/renderer.ts');
};

const host = (hostNodeId: string, tagName: string) => ({
	hostNodeId,
	tagName,
	coordinate: { kind: 'child-index', path: [0] },
});

const card = {
	root: { componentName: 'Card', templateId: 'template:Card' },
	chunks: [
		{
			id: 'template:Card',
			kind: 'template',
			componentName: 'Card',
			statics: ['<article>', '<hr></article>'],
			hosts: [
				host('card', 'article'),
				{ ...host('rule', 'hr'), coordinate: { kind: 'child-index', path: [0, 1] } },
			],
			slots: [
				{
					kind: 'text',
					raw: true,
					staticIndex: 0,
					coordinate: { kind: 'child-index', path: [0, 0] },
					residue: { kind: 'prop-read', path: ['children'] },
				},
			],
		},
	],
};

const page = {
	root: { componentName: 'Page', templateId: 'template:Page' },
	chunks: [
		{
			id: 'template:Page',
			kind: 'template',
			componentName: 'Page',
			statics: ['', ''],
			hosts: [],
			slots: [
				{
					kind: 'child-component',
					staticIndex: 0,
					coordinate: { kind: 'child-index', path: [0] },
					componentEdgeId: 'edge:card',
					childComponentName: 'Card',
					projectionChunkId: 'projection:card',
				},
			],
		},
		{
			id: 'projection:card',
			kind: 'projection',
			componentName: 'Page',
			statics: ['<button>Save</button>'],
			hosts: [host('save', 'button')],
			slots: [],
		},
	],
};

const render = (parent: typeof Renderer, child: typeof Renderer) =>
	parent.renderSsrData({
		renderData: page as never,
		read: () => undefined,
		renderChild: (_slot, context) =>
			child.renderSsrData({
				renderData: card as never,
				read: () => context.projectionHtml,
				renderChild: () => undefined as never,
			}) as never,
	});

test('a child drawn by another copy of the renderer places the markup its parent passed it', async () => {
	const first = await load();
	const second = await load();
	expect(second).not.toBe(first);

	const one = await render(first, first);
	const two = await render(first, second);
	expect(two.html).toBe('<article><button>Save</button><hr></article>');
	expect(two.html).toBe(one.html);
	expect(two.structureTokens).toEqual(one.structureTokens);
	expect(
		two.structureTokens.map((token) => (token.kind === 'element' ? token.tagName : token.kind)),
	).toEqual(['article', 'button', 'hr']);
});
