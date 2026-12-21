import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE } from '../src/passes/public-render/diagnostics.ts';

// A row that wraps a component is patched by writing an element's whole text, so all of an element's text ships as one value.

async function compile(row: string, list = "state([{ id: 'a', t: 'A' }])", props = '') {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `
import { computed, state } from '@markless/core';
function Icon({ name }: { readonly name: string }) @{ <i>{name}</i> }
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

test('a value beside a component in one element warns that it keeps its old text', async () => {
	const { warnings } = await compile('<li>{mark} so far <Icon name={item.t} /></li>');
	expect(warnings).toHaveLength(1);
	expect(warnings[0]).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('renders `mark` beside an element or a component'),
		suggestions: [{ message: expect.stringContaining('<span>') }],
	});
	const item = await compile('<li>{item.t} <Icon name={item.t} /></li>');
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
		'<li>{label} so far <Icon name={item.t} /></li>',
		undefined,
		'{ label }: { readonly label: string }',
	);
	expect(warnings.map((entry) => entry.decidedByProps)).toEqual([
		{ componentName: 'Page', props: ['label'] },
	]);
});
