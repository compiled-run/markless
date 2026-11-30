import { join } from 'node:path';
import { expect, test } from 'vitest';
import { compileRungApp } from '../src/harness/rung.ts';

const app = await compileRungApp(join(import.meta.dirname, '..', 'proofs', 's40-arm-texts'));
const input = app.styleInputs[0]!.input;
const text = (id: string) => input.nodes.find((node) => node.id === id);

test('a text in an arm not shown at mount that is only expressions reaches Dragon as a no-break space, which lays out a box the host fills when the arm opens', () => {
	expect(text('h2:text0')).toMatchObject({ kind: 'text', text: '\u00a0' });
});

test('a text in an arm not shown at mount keeps its literals as they are', () => {
	expect(text('h4:text0')).toMatchObject({ kind: 'text', text: 'No note open' });
});

test("a <select>'s options over a constant list in an arm not shown at mount reach Dragon with their items' texts, so its label has a box", async () => {
	const select = await compileRungApp(join(import.meta.dirname, '..', 'proofs', 's70-arm-select'));
	const nodes = select.styleInputs[0]!.input.nodes;
	const options = new Set(
		nodes.flatMap((node) => (node.kind === 'element' && node.element === 'option' ? [node.id] : [])),
	);
	const texts = nodes.flatMap((node) =>
		node.kind === 'text' && options.has(node.parent) ? [node.text] : [],
	);
	expect(texts).toEqual(['Work', 'Home', 'Ideas']);
});

test("a mounted text that is only the route's params, which the build reads as '', also reaches Dragon as a no-break space", async () => {
	const routed = await compileRungApp(
		join(import.meta.dirname, '..', 'proofs', 's42-route-pages'),
	);
	const page = routed.styleInputs.find((one) => one.pattern === '/tags/[tag]')!.input;
	expect(page.nodes.find((node) => node.id === 'h1:text0')).toMatchObject({
		kind: 'text',
		text: '\u00a0',
	});
});
