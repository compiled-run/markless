import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// Types and parentheses around a write's target change nothing it writes.

const component = (handler: string) => `import { computed, state } from '@markless/core';

type Box = { name: string; cells: string[]; size?: number };

function fill(cells: string[]) { cells.push('f'); }

export function Boxes() @{
	let boxes = state<Box[]>([{ name: 'a', cells: ['1'] }, { name: 'b', cells: ['2'], size: 1 }]);
	let count = state(0);
	const doubled = computed(() => [count * 2]);
	<div>
		<output>{boxes[1].cells.length}</output>
		<output>{boxes[1].name}</output>
		<output>{count}</output>
		<button onClick={() => { ${handler} }}>go</button>
	</div>
}
`;

const rows = (handler: string) => `import { state } from '@markless/core';

type Box = { name: string; cells: string[] };

export function Rows() @{
	let boxes = state<Box[]>([{ name: 'a', cells: ['1'] }]);
	<ul>
		@for (const box of boxes; index i; key box.name) {
			<li><button onClick={() => { ${handler} }}>{box.cells.length}</button></li>
		}
	</ul>
}
`;

async function compile(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Boxes.tsui', source, symbols: [] });
	const diagnostics = [
		...result.semanticGraph.diagnostics,
		...result.stateLowering.diagnostics,
		...result.symbolModules.diagnostics,
	].map(({ code }) => code);
	return {
		diagnostics,
		writes: result.stateLowering.writes.map(({ graphNodeId, path, operation, row, through, passedTo }) => ({
			graphNodeId,
			path,
			operation,
			row,
			through,
			passed: passedTo !== undefined,
		})),
		handler: result.symbolModules.modules.find(({ kind }) => kind === 'event-handler')?.source,
	};
}

test.each([
	[`boxes[1]!.cells.push('x')`, `boxes[1].cells.push('x')`],
	[`(boxes[1] as Box).cells.push('x')`, `boxes[1].cells.push('x')`],
	[`(boxes[1] satisfies Box).cells.push('x')`, `boxes[1].cells.push('x')`],
	[`(boxes as Box[])[1]!.cells.push('x')`, `boxes[1].cells.push('x')`],
	[`boxes[1].cells!.push('x')`, `boxes[1].cells.push('x')`],
	[`boxes![1].cells.push('x')`, `boxes[1].cells.push('x')`],
	[`boxes[1]!.name = 'z'`, `boxes[1].name = 'z'`],
	[`(boxes[1]).name = 'z'`, `boxes[1].name = 'z'`],
	[`(boxes[1] as Box).name += 'z'`, `boxes[1].name += 'z'`],
	[`boxes[1]!.size!++`, `boxes[1].size++`],
	[`(count as number)++`, `count++`],
	[`delete boxes[1]!.size`, `delete boxes[1].size`],
	[`Object.assign(boxes[1]!, { name: 'z' })`, `Object.assign(boxes[1], { name: 'z' })`],
	[`Object.assign((boxes[1]), { name: 'z' })`, `Object.assign(boxes[1], { name: 'z' })`],
	[`Object.assign((boxes[1] as Box), { name: 'z' })`, `Object.assign(boxes[1], { name: 'z' })`],
	[`(boxes[1].name) = 'z'`, `boxes[1].name = 'z'`],
	[`((boxes[1]!).name) = 'z'`, `boxes[1].name = 'z'`],
])('%s writes what %s writes', async (typed, plain) => {
	const written = await compile(component(typed));
	expect(written.diagnostics).toEqual([]);
	expect(written.writes).toHaveLength(1);
	expect(written).toEqual(await compile(component(plain)));
});

test('a function handed state through a cast is known to write it', async () => {
	const written = await compile(component(`fill(boxes[1]!.cells)`));
	expect(written.diagnostics).toEqual([]);
	expect(written.writes).toEqual((await compile(component(`fill(boxes[1].cells)`))).writes);
	expect(written.writes).toEqual([expect.objectContaining({ path: ['1', 'cells'], passed: true })]);
});

test.each([
	[`(box as Box).name = 'z'`, `box.name = 'z'`],
	[`box!.cells!.push('x')`, `box.cells.push('x')`],
	[`boxes[i]!.name = 'z'`, `boxes[i].name = 'z'`],
	[`(boxes[i] as Box).cells.push('x')`, `boxes[i].cells.push('x')`],
])('in a row, %s writes what %s writes', async (typed, plain) => {
	const written = await compile(rows(typed));
	expect(written.diagnostics).toEqual([]);
	expect(written.writes).toEqual([expect.objectContaining({ row: expect.anything() })]);
	expect(written).toEqual(await compile(rows(plain)));
});

test.each([
	[`boxes[1]?.cells.push('x')`, 'MARKLESS_STATE_STALE_LOCAL_WRITE'],
	[`boxes[count]!.cells.push('x')`, 'MARKLESS_STATE_DYNAMIC_PATH_WRITE'],
	[`(doubled as number[]).push(1)`, 'MARKLESS_STATE_UNRESOLVED_WRITE'],
])('%s, which cannot be written, is reported', async (handler, code) => {
	expect((await compile(component(handler))).diagnostics).toContain(code);
});

test.each([[`cache.name = 'z'`], [`cache!.name = 'z'`]])('%s, on a constant of the file, stays an error', async (handler) => {
	const { stateLowering } = await compileTsrxModule({
		filename: 'src/Boxes.tsui',
		source: `const cache = { name: '' };\n${component(handler)}`,
		symbols: [],
	});
	expect(stateLowering.diagnostics).toEqual([
		expect.objectContaining({ severity: 'error', code: 'MARKLESS_STATE_MODULE_ESCAPE' }),
	]);
});
