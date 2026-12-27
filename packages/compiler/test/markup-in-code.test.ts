import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const HEAD = `import { state } from '@markless/core';

const NAMES = ['a', 'b'];
function Card({ children }) @{ <section>{children}</section> }

export function Page() @{
	let open = state(false);
	let items = state([{ id: 1, name: 'a' }]);
`;
const inside = (markup: string) => `${HEAD}	<main>\n		${markup}\n	</main>\n}\n`;
const above = (code: string, markup = 'hi') =>
	`${HEAD}	${code}\n	<main>${markup}</main>\n}\n`;

/** Each error the page gets: its code, the line it points at and what it says to write. */
async function errors(source: string) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		buildId: 'test-build',
		resolverId: 'test-resolver',
		symbols: [],
	});
	return collectTsrxModuleDiagnostics(result).map(({ code, primarySpan, suggestions }) => ({
		code,
		at: primarySpan && source.slice(primarySpan.start, primarySpan.end),
		fix: suggestions[0]?.message.match(/`(.*?)`/)?.[1],
	}));
}

test.each([
	['a ternary', '{open ? <b>yes</b> : <i>no</i>}', '@if (open) { ... } @else { ... }'],
	['a ternary with nothing on one side', '{open ? <b>yes</b> : null}', '@if (open) { ... }'],
	['a ternary that shows on the other side', '{open ? null : <b>yes</b>}', '@if (!open) { ... }'],
	[
		'a comparison turned round',
		'{items.length > 1 ? null : <b>yes</b>}',
		'@if (!(items.length > 1)) { ... }',
	],
	['&&', '{open && <b>yes</b>}', '@if (open) { ... }'],
	[
		'&& with parentheses over lines',
		'{open && (\n\t\t\t<b>yes</b>\n\t\t)}',
		'@if (open) { ... }',
	],
	['&& before a component', '{open && <Card />}', '@if (open) { ... }'],
	['&& before a fragment', '{open && <><b>a</b><i>b</i></>}', '@if (open) { ... }'],
	['||', '{open || <b>yes</b>}', '@if (!open) { ... }'],
	['??', '{items ?? <b>none</b>}', '@if (items == null) { ... }'],
	['a value that is not state', '{NAMES && <b>yes</b>}', '@if (NAMES) { ... }'],
	[
		'.map with a key',
		'{items.map((row) => <li key={row.name}>{row.name}</li>)}',
		'@for (const row of items; key row.name) { ... }',
	],
	[
		'.map without a key',
		'{items.map((item) => <li>{item.name}</li>)}',
		'@for (const item of items; key item.id) { ... }',
	],
	[
		'.map of plain values',
		'{NAMES.map((name) => <li>{name}</li>)}',
		'@for (const name of NAMES; key name) { ... }',
	],
	[
		'.map with an index',
		'{items?.map((item, i) => <li>{i}</li>)}',
		'@for (const item of items; index i; key item) { ... }',
	],
	[
		'.map that returns',
		'{items.map(function (item) { return <li>{item.name}</li>; })}',
		'@for (const item of items; key item.id) { ... }',
	],
	[
		'.map of a filtered list',
		'{items.filter((i) => i.id).map((item) => <li>{item.name}</li>)}',
		'@for (const item of items.filter((i) => i.id); key item.id) { ... }',
	],
	[
		'a list behind a condition',
		'{open && items.map((item) => <li>{item.name}</li>)}',
		'@if (open) { ... }',
	],
])('%s in braces is told its block, once and on its line', async (_name, braces, fix) => {
	expect(await errors(inside(braces))).toEqual([
		{ code: 'MARKLESS_CONTROL_FLOW_SPELLING', at: braces, fix },
	]);
});

test.each([
	['if', 'if (open) {\n\t\t\t<b>yes</b>\n\t\t}'],
	['if and else', 'if (open) {\n\t\t\t<b>yes</b>\n\t\t} else {\n\t\t\t<i>no</i>\n\t\t}'],
	['for', 'for (const item of items) {\n\t\t\t<li>{item.name}</li>\n\t\t}'],
])('%s without its @ inside markup is told both blocks, once', async (_name, markup) => {
	const found = await errors(inside(markup));
	expect(found).toHaveLength(1);
	expect(found[0]).toMatchObject({
		code: 'MARKLESS_CONTROL_FLOW_SPELLING',
		fix: '@if (...) { ... }',
	});
});

test.each([
	['if', 'if (open) { <b>yes</b> }', '@if (open) { ... }'],
	[
		'if and else',
		'if (open) { <b>yes</b> } else { <i>no</i> }',
		'@if (open) { ... } @else { ... }',
	],
	[
		'for',
		'for (const item of items) { <b>{item.name}</b> }',
		'@for (const item of items; key item.id) { ... }',
	],
	['switch', 'switch (open) { case true: <b>yes</b> }', '@switch (open) { @case ...: { ... } }'],
	['a stored choice', 'const part = open ? <b>yes</b> : null;', '@if (open) { ... }'],
	[
		'a stored list',
		'const rows = items.map((item) => <li>{item.name}</li>);',
		'@for (const item of items; key item.id) { ... }',
	],
])('%s above the markup is told its block', async (_name, code, fix) => {
	expect(await errors(above(code))).toEqual([
		{ code: 'MARKLESS_CONTROL_FLOW_SPELLING', at: code, fix },
	]);
});

test.each([
	['content of a component', '<Card>{open && <b>yes</b>}</Card>', '{open && <b>yes</b>}'],
	[
		'a row',
		'@for (const item of items; key item.id) { <li>{open && <b>yes</b>}</li> }',
		'{open && <b>yes</b>}',
	],
	[
		'an @else if',
		'@if (items.length) { <i>a</i> } @else if (open) { <u>{open && <b>yes</b>}</u> }',
		'{open && <b>yes</b>}',
	],
])('markup in braces is found in %s', async (_name, markup, at) => {
	expect(await errors(inside(markup))).toContainEqual({
		code: 'MARKLESS_CONTROL_FLOW_SPELLING',
		at,
		fix: '@if (open) { ... }',
	});
});

test('an arm that is markup in braces is not told to keep the braces in a fragment', async () => {
	const found = await errors(inside('@if (open) {\n\t\t\t{items.length && <b>yes</b>}\n\t\t}'));
	expect(found[0]).toMatchObject({
		code: 'MARKLESS_CONTROL_FLOW_SPELLING',
		fix: '@if (items.length) { ... }',
	});
	expect(found.map(({ code }) => code)).not.toContain('MARKLESS_BARE_ARM_INTERPOLATION');
});

test.each([
	['bare braces', inside('{<b>yes</b>}')],
	['a prop', inside('<Card title={<b>yes</b>} />')],
	['a helper', above('const draw = () => <b>yes</b>;')],
	['a handler', inside('<i onClick={() => { console.log(<b>yes</b>); }}>h</i>')],
])('markup in %s is told that a template is not a value', async (_name, source) => {
	expect((await errors(source))[0]).toMatchObject({
		code: 'MARKLESS_TEMPLATE_AS_VALUE',
		at: '<b>yes</b>',
	});
});

test.each([
	['text chosen in braces', inside("{open ? 'yes' : 'no'}")],
	['prose that starts with if', inside('if (open) call us.')],
	['text before a value in braces', inside('for {items.length} people')],
	['an if in a handler', inside('<i onClick={() => { if (open) { open = false; } }}>h</i>')],
	[
		'@if, @else if and @else',
		inside('@if (open) { <b>a</b> } @else if (items.length) { <b>b</b> } @else { <b>c</b> }'),
	],
	[
		'@for and @empty',
		inside(
			'@for (const item of items; key item.id) { <li>{item.name}</li> } @empty { <p>none</p> }',
		),
	],
	['@switch', inside('@switch (open) { @case true: { <b>d</b> } @default: { <b>e</b> } }')],
	[
		'@try, @pending and @catch',
		inside('@try { <b>f</b> } @pending { <b>g</b> } @catch (error) { <b>h</b> }'),
	],
])('%s stays as it was', async (_name, source) => {
	expect(await errors(source)).toEqual([]);
});
