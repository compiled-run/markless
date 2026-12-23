import { expect, test } from 'vitest';
import { KEEP_PARTS_HOOK, type KeepParts } from '../src/fns/keep-parts-hook.ts';
import { installKeepParts, PROTOCOL_LAYOUT_FIELD_ATTRIBUTE } from '../src/fns/keep-parts.ts';

installKeepParts();
const keep = (globalThis as { [KEEP_PARTS_HOOK]?: KeepParts })[KEEP_PARTS_HOOK]!;

type Chunk = { id: string; statics: string[]; edge?: string; projects?: string; path?: number[] };
const template = (root: string, chunks: Chunk[]) =>
	({
		root: { componentName: root, templateId: `template:${root}` },
		chunks: chunks.map(({ id, statics, edge, projects, path }) => ({
			id,
			statics,
			hosts: [],
			slots: edge
				? [{ kind: 'child-component', componentEdgeId: edge, projectionChunkId: projects, coordinate: { path: path ?? [0] } }]
				: [],
		})),
	}) as never;

const page = template('Page', [
	{ id: 'template:Page', statics: ['<!--markless-slot:0-->', ''], edge: 'e0', projects: 'given:e0' },
	{ id: 'given:e0', statics: ['<!--markless-slot:0-->', ''], edge: 'e1', projects: 'given:e1' },
	{ id: 'given:e1', statics: ['<h1>Title</h1><!--markless-slot:0-->', ''], edge: 'e2', projects: 'given:e2', path: [1] },
	{ id: 'given:e2', statics: ['<p>text</p>'] },
]);
const own = '<input name="page">';
const html = `<div><input name="find"><textarea name="t"><input></textarea>${own}</div>`;
// What a component named `name` drew, as the renderer reports it before the page places it.
const drawn = (name: string, statics = ['<div>']) => {
	const structureTokens: unknown[] = [];
	keep.drew!(structureTokens, template(name, [{ id: `template:${name}`, statics }]));
	return { structureTokens };
};
const marks = (html: string) => [...html.matchAll(new RegExp(` ${PROTOCOL_LAYOUT_FIELD_ATTRIBUTE}="([0-9a-z]+)"`, 'g'))].map((match) => match[1]);
const placed = (edge: string, child = drawn('Layout'), renderData = page, idPrefix = '') =>
	keep(html, own, child, { renderData, idPrefix }, { componentEdgeId: edge });

test('a component that wraps the whole page, and one that wraps all it was given, mark their own fields and never the page’s', () => {
	for (const edge of ['e0', 'e1']) {
		const marked = placed(edge);
		expect(marks(marked)).toHaveLength(2);
		expect(marked).toContain(own);
		expect(marked).toContain('<input></textarea>');
	}
});

test('a component beside other content of the page, or inside another component, marks nothing', () => {
	expect(placed('e2')).toBe(html);
	expect(placed('e0', drawn('Layout'), page, 'c0:')).toBe(html);
});

test('head elements beside a layout leave it one; any other element does not', () => {
	const beside = (statics: string) =>
		template('Page', [{ id: 'template:Page', statics: [`${statics}<!--markless-slot:0-->`, ''], edge: 'e0', projects: 'given', path: [1] }]);
	expect(marks(placed('e0', drawn('Layout'), beside('<title>A <b> page</title>')))).toHaveLength(2);
	expect(placed('e0', drawn('Layout'), beside('<p>Notice</p>'))).toBe(html);
});

test('an MDX page’s island is the page’s own content: a mark its render left is taken out', () => {
	expect(keep(placed('e0'), undefined, {})).toBe(html);
});

test('the mark names the component: alike on every page, different for another component of the same name', () => {
	const [first] = marks(placed('e0'));
	expect(marks(placed('e1'))[0]).toBe(first);
	expect(marks(placed('e0', drawn('Layout', ['<section>'])))[0]).not.toBe(first);
	expect(placed('e0', {} as never)).toBe(html);
});
