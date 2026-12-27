import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function templateChunk(markup: string) {
	const result = await compileTsrxModule({
		filename: 'src/Notes.tsui',
		source: `
import { state } from '@markless/core';

export default function Notes() @{
	let draft = state('Hello');

	<main>${markup}</main>
}
`,
		symbols: [],
	});
	return result.semanticGraph.markup.chunks.find((chunk) => chunk.kind === 'template')!;
}

test('a textarea value renders as the textarea text, not as an attribute', async () => {
	const chunk = await templateChunk('<textarea value={draft}></textarea>');
	expect(chunk.statics.join('|')).toBe('<main><textarea>|</textarea></main>');
	expect(chunk.slots).toEqual([
		expect.objectContaining({
			kind: 'attribute',
			name: 'value',
			alwaysPresent: true,
			residue: { kind: 'graph-read', graphNodeId: 'state:draft', path: [] },
		}),
	]);
});

test('a literal textarea value is escaped text content', async () => {
	const chunk = await templateChunk('<textarea rows={2} value="a < b"></textarea>');
	expect(chunk.statics.join('|')).toBe('<main><textarea rows="2">a &lt; b</textarea></main>');
});

test('an input keeps value as its attribute', async () => {
	const chunk = await templateChunk('<input value={draft} />');
	expect(chunk.statics.join('|')).toBe('<main><input|></main>');
});

const own = 'onInput={(event) => (draft = event.target.value)}';
test.each([
	['its own handler writes it', `<textarea ${own}>{draft}</textarea>`, 'property'],
	['a function its handler calls writes it', '<textarea onInput={(event) => save(event.target.value)}>{draft}</textarea>', 'property'],
	['nothing writes it', '<textarea>{draft}</textarea>', 'text'],
	['its handler writes another state', '<textarea onInput={(event) => (other = event.target.value)}>{draft}</textarea>', 'text'],
	['another field writes it', `<label><input ${own} /><textarea>{draft}</textarea></label>`, 'text'],
	['other text stands around it', `<textarea ${own}>Dear {draft}</textarea>`, 'text'],
])('text inside a textarea is updated as its value only when its own handler writes it: %s', async (_, markup, kind) => {
	const { protocolView } = await compileTsrxModule({
		filename: 'src/Notes.tsui',
		source: `import { state } from '@markless/core';
export default function Notes() @{
	let draft = state('Hello');
	let other = state('');
	const save = (text: string) => { draft = text; };
	<main>${markup}</main>
}`,
		symbols: [],
	});
	expect(protocolView.domUpdates.map((update) => update.target.kind)).toEqual([kind]);
});

test('text beside a value attribute stays text', async () => {
	const chunk = await templateChunk('<textarea value={draft}>{draft}</textarea>');
	expect(chunk.slots.map((slot) => slot.kind)).toEqual(['attribute']);
});
