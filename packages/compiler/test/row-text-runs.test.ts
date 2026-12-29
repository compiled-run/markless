import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE } from '../src/passes/public-render/diagnostics.ts';

// A row that wraps a component is patched one run of text at a time, so each run ships as one value.

async function compile(row: string, list = "state([{ id: 'a', t: 'A' }])", props = '') {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { computed, state } from '@markless/core';
function Icon({ name }: { readonly name: string }) @{ <i>{name}</i> }
function Pair({ name }: { readonly name: string }) @{ <><i>{name}</i>{name}</> }
function Maybe({ name }: { readonly name: string }) @{ @if (name) { <i>{name}</i> } }
export function Page(${props}) @{
	let items = ${list};
	let mark = state(0);
	<section>
		<button onClick={() => mark++}>mark</button>
		<button onClick={() => (items = [])}>clear</button>
		<ul>@for (const item of items; key item.id) { ${row} }</ul>
	</section>
}
`,
		symbols: [],
	});
	return {
		compiled,
		template: compiled.protocolView.keyedRepeats?.[0]?.rowTemplate,
		warnings: compiled.publicRenderPlan.diagnostics.filter(
			(entry) => entry.code === KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE,
		),
	};
}

const demandedModules = ({ runtimeDemandMap }: Awaited<ReturnType<typeof compile>>['compiled']) =>
	runtimeDemandMap.payloadRecords?.flatMap((record) => record.runtimeModuleIds);

test('an element of text and page state ships its whole text as one value', async () => {
	const { compiled, template, warnings } = await compile(
		'<li><Icon name={item.t} /><span>now {mark} so far</span></li>',
	);
	expect(template).toEqual({
		html: '<li><!--markless-slot:0--><span><!----></span></li>',
		componentName: 'Page',
		textSlots: [
			{
				path: [0, 1, 0],
				fromEnd: [1],
				source: '"now "+`${(mark)??\'\'}`+" so far"',
				reads: [{ graphNodeId: 'state:mark', path: [] }],
			},
		],
	});
	expect(
		compiled.protocolView.domUpdates.filter((update) => update.graphNodeId === 'state:mark'),
	).toEqual([]);
	expect(warnings).toEqual([]);
});

test('text around a value of the item is one value too, and several values in one element share it', async () => {
	const item = await compile('<li><Icon name={item.t} /><span>{item.t} so far</span></li>');
	expect(item.template?.textSlots).toEqual([
		{ path: [0, 1, 0], fromEnd: [1], source: '`${(item.t)??\'\'}`+" so far"' },
	]);
	const both = await compile('<li><b>{item.t} of {mark}</b><Icon name={item.t} /></li>');
	expect(both.template?.textSlots).toHaveLength(1);
	expect(both.template?.html).toBe('<li><b><!----></b><!--markless-slot:2--></li>');
});

test('a value alone in its element, and a row of markup only, keep the record they had', async () => {
	const alone = await compile('<li><Icon name={item.t} /><span>{mark}</span></li>');
	expect(alone.template?.textSlots).toEqual([
		{ path: [0, 1, 0], fromEnd: [1], graphNodeId: 'state:mark', graphPath: [] },
	]);
	expect(alone.warnings).toEqual([]);
	const markup = await compile('<li><span>{mark} so far</span></li>');
	expect(markup.template?.html).toBe('<li><span><!--markless-slot:0--> so far</span></li>');
	expect(markup.warnings).toEqual([]);
});

test('text before a component ships as one value counted from the end of its element', async () => {
	const { compiled, template, warnings } = await compile(
		'<li>{item.t} at {mark} <Icon name={item.t} /></li>',
	);
	expect(template?.html).toBe('<li><!----><!--markless-slot:2--></li>');
	expect(template?.textSlots).toEqual([
		{
			path: [0, 0],
			fromEnd: [1],
			source: '`${(item.t)??\'\'}`+" at "+`${(mark)??\'\'}`+" "',
			reads: [{ graphNodeId: 'state:mark', path: [] }],
		},
	]);
	expect(compiled.protocolView.keyedRepeats?.[0]?.rowComponent?.slotPath).toEqual([0, 1]);
	expect(demandedModules(compiled)).toContain('web/fns/row-text-runs');
	expect(warnings).toEqual([]);
});

test('text after a component, and around an element beside it, keeps a place of its own', async () => {
	const { template, warnings } = await compile(
		'<li><Icon name={item.t} />{item.t}<p title={item.t}>{item.t} <b>x</b> of {mark}</p></li>',
	);
	expect(template?.html).toBe(
		'<li><!--markless-slot:0--><!----><p><!----><b>x</b><!----></p></li>',
	);
	expect(template?.textSlots?.map(({ path, fromEnd }) => ({ path, fromEnd }))).toEqual([
		{ path: [0, 1], fromEnd: [1] },
		{ path: [0, 2, 0], fromEnd: [1, 2] },
		{ path: [0, 2, 2], fromEnd: [1, 2] },
	]);
	expect(template?.attributeSlots?.map(({ path }) => path)).toEqual([[0, 2]]);
	expect(warnings).toEqual([]);
});

test('a row with no text beside other nodes demands no text run module', async () => {
	const { compiled } = await compile('<li><Icon name={item.t} /><span>{mark} so far</span></li>');
	expect(demandedModules(compiled)).not.toContain('web/fns/row-text-runs');
});

test.each(['Pair', 'Maybe'])('a value beside %s, which is not one element, warns that it keeps its old text', async (name) => {
	const { warnings } = await compile(`<li>{mark} so far <${name} name={item.t} /></li>`);
	expect(warnings).toHaveLength(1);
	expect(warnings[0]).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('renders `mark` beside a component'),
		suggestions: [{ message: expect.stringContaining('<span>') }],
	});
	const item = await compile(`<li>{item.t} <${name} name={item.t} /></li>`);
	expect(item.warnings[0]?.message).toContain('`item.t`');
});

test('text that nothing can change after load neither warns nor ships a combined value', async () => {
	const row = '<li>{item.t} <Icon name={item.t} /><span>{item.t} so far</span></li>';
	const { template, warnings } = await compile(row, "computed(() => [{ id: 'a', t: 'A' }])");
	expect(warnings).toEqual([]);
	expect(template?.textSlots?.some((slot) => 'source' in slot) ?? false).toBe(false);
});

test('text decided by a prop names the prop, so the build checks every caller', async () => {
	const { warnings } = await compile(
		'<li>{label} so far <Pair name={item.t} /></li>',
		undefined,
		'{ label }: { readonly label: string }',
	);
	expect(warnings.map((entry) => entry.decidedByProps)).toEqual([
		{ componentName: 'Page', props: ['label'], warns: true },
	]);
});

test('a plain row with a field ships its text as runs, so the field stays; one without a field ships what it did', async () => {
	const field = await compile('<li>{item.t}: {mark}<input /></li>');
	expect(field.template?.html).toBe('<li><!----><input></li>');
	expect(field.template?.textSlots?.map(({ path, fromEnd }) => ({ path, fromEnd }))).toEqual([
		{ path: [0, 0], fromEnd: [1] },
	]);
	expect(demandedModules(field.compiled)).toContain('web/fns/row-text-runs');
	const beforeIf = await compile('<li>{item.t}<input />@if (mark) { <b>x</b> }</li>');
	expect(beforeIf.template?.textSlots).toEqual([{ path: [0, 0], fromEnd: [1], itemPath: ['t'] }]);
	const inArm = await compile('<li>{item.t}@if (mark) { <textarea></textarea> }</li>');
	expect(demandedModules(inArm.compiled)).toContain('web/fns/row-text-runs');
	const plain = await compile('<li>{item.t}<b>x</b></li>');
	expect(plain.template?.textSlots).toEqual([{ path: [0, 0], itemPath: ['t'] }]);
	expect(demandedModules(plain.compiled)).not.toContain('web/fns/row-text-runs');
});
