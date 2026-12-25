import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { prepareSsrResumeRecords } from '../../../../packages/web/src/prerender/records.ts';
import type { ProtocolStatePayload, ProtocolViewPayload } from '../../../../packages/serializer/src/protocol.ts';
import { createBlockCompiler } from './compile.ts';
import { importSites } from './import-sites.ts';
import { nodeSourceHost } from './node-sources.ts';
import { transformSync } from './oxc-transform.ts';
import { entryPayloadModule, payloadCells } from './payload.ts';
import { changesOf } from './payload-view.ts';
import type { CodeFile } from './protocol.ts';

const trolley = `import { state } from '@markless/core';

export default function Aisle() @{
	let row = state(1);
	let cart = state({ tea: 4, juice: 2 });

	<section>
		<p>Row {row}</p>
		<input type="range" min="1" max="6" value={row} onInput={(event) => (row = Number(event.currentTarget.value))} />
	</section>
}
`;

async function payloadOf(code: string) {
	const compiler = createBlockCompiler(nodeSourceHost(), 'payload-test');
	const files: CodeFile[] = [{ name: 'aisle.tsrx', code }];
	const outcome = await compiler.compile(files);
	if (!outcome.ok) throw new Error(outcome.diagnostics.map((d) => d.message).join('\n'));
	const module = entryPayloadModule(outcome.modules, outcome.entry);
	expect(module?.payload, 'the entry imports its own payload module').toBe(true);
	const loaded = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(module!.code)}`)) as {
		readonly state: ProtocolStatePayload;
		readonly view: ProtocolViewPayload;
	};
	return loaded;
}

describe('the payload a block ships', () => {
	it('encodes each saved value exactly as a render does before writing its state script', async () => {
		const { state, view } = await payloadOf(trolley);
		const now = new Map<string, unknown>([['state:row', 4], ['state:cart', { tea: 3, juice: 2 }]]);
		const cells = payloadCells(state, view, (id) => ({ value: now.get(id) }));
		const rendered = await prepareSsrResumeRecords({
			html: '',
			state: { ...state, cells: state.cells.map((cell) => ({ ...cell, value: undefined, directValue: now.get(cell.graphNodeId) })) },
			view,
		});
		expect(cells.map((cell) => [cell.graphNodeId, cell.value])).toEqual(rendered.state.cells.map((cell) => [cell.graphNodeId, JSON.stringify(cell.value)]));
		expect(cells.map((cell) => [cell.name, cell.shownBy])).toEqual([['row', ['p', 'input']], ['cart', []]]);
	});

	it('before anything is read it shows what the build wrote, and a change marks only the value that moved', async () => {
		const { state, view } = await payloadOf(trolley);
		const loaded = payloadCells(state, view, () => undefined);
		expect(loaded.map((cell) => JSON.parse(cell.value!).root)).toEqual([1, expect.anything()]);
		const pushed = payloadCells(state, view, (id) => (id === 'state:row' ? { value: 5 } : undefined));
		expect(changesOf(pushed, loaded, undefined)).toEqual(['changed', 'same']);
	});

	it('gains an entry for a state() added in an edit', async () => {
		const before = payloadCells((await payloadOf(trolley)).state, undefined, () => undefined);
		const edited = trolley.replace('\tlet cart', "\tlet ice = state('cubes');\n\tlet cart");
		const after = payloadCells((await payloadOf(edited)).state, undefined, () => undefined);
		expect(after.map((cell) => cell.graphNodeId)).toEqual(['state:row', 'state:ice', 'state:cart']);
		expect(changesOf(after, after, before)).toEqual(['same', 'new', 'same']);
	});

	it('finds the element of a value shown inside a longer text, through the computed the compiler made of that text', async () => {
		const { state, view } = await payloadOf(trolley.replace('<p>Row {row}</p>', '<p>Row {row}: {cart.tea} teas</p>'));
		expect(payloadCells(state, view, () => undefined).map((cell) => [cell.name, cell.shownBy])).toEqual([['row', ['p', 'input']], ['cart', ['p']]]);
	});

	it('names the serializer refusing a value that is not data', async () => {
		const { state } = await payloadOf(trolley);
		const [row] = payloadCells(state, undefined, (id) => (id === 'state:row' ? { value: () => 1 } : undefined));
		expect(row!.value).toBeUndefined();
		expect(row!.refused).toMatch(/\S/);
	});

	it('costs a block without a payload panel no module: the panel and frame code load only by dynamic import', () => {
		const staticallyImported = (file: string) =>
			importSites(transformSync(file, readFileSync(new URL(file, import.meta.url), 'utf8')).code, file)
				.filter((site) => !site.dynamic)
				.map((site) => site.specifier);
		const dynamicallyImported = (file: string) =>
			importSites(transformSync(file, readFileSync(new URL(file, import.meta.url), 'utf8')).code, file)
				.filter((site) => site.dynamic)
				.map((site) => site.specifier);
		expect(staticallyImported('./session.ts')).not.toContain('./payload-view.ts');
		expect(dynamicallyImported('./session.ts')).toContain('./payload-view.ts');
		expect(staticallyImported('./frame.ts')).not.toContain('./payload-frame.ts');
		expect(dynamicallyImported('./frame.ts')).toContain('./payload-frame.ts');
	});
});
