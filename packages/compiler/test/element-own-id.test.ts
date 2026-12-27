import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const compile = (source: string) =>
	compileTsrxModule({
		filename: 'src/field.tsui',
		source,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
	});

type Compiled = Awaited<ReturnType<typeof compile>>;

const codes = ({ semanticGraph }: Compiled) => semanticGraph.diagnostics.map(({ code }) => code);

function ownIds({ semanticGraph }: Compiled) {
	return semanticGraph.markup.chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) =>
			slot.kind === 'attribute' && slot.residue.kind === 'element-handle-id' && !slot.residue.idref
				? [slot.residue.ownId]
				: [],
		),
	);
}

/** What each placed part's record says about the ids it is given. */
const placedOwnIds = ({ publicRenderModule }: Compiled) =>
	publicRenderModule.componentDefinitions.flatMap((definition) =>
		((definition as { readonly edges?: ReadonlyArray<{ readonly ownIds?: ReadonlyArray<readonly [string, unknown]> }> }).edges ?? []).flatMap(
			({ ownIds }) => (ownIds ? [ownIds] : []),
		),
	);

const field = (parameters: string, attributes: string) => `import { element } from '@markless/core';
export default function Field(${parameters}) @{
	const input = element<HTMLInputElement>();
	<div><label for={input}>Name</label><input ${attributes} el={input} /></div>
}`;

test('an element another one names keeps the id its author gives it, wherever that is written', async () => {
	const props = (path: string[]) => [{ graphNodeId: 'prop:props', path }];
	for (const [parameters, attributes, expected] of [
		['', 'id="mine"', [{ value: 'mine' }]],
		['{ ...rest }: { id?: string }', '{...rest}', props(['id'])],
		['{ id, ...rest }: { id?: string }', 'id={id} {...rest}', props(['id'])],
		['{ fieldId }: { fieldId?: string }', 'id={fieldId}', props(['fieldId'])],
		// The author took the id out and put it nowhere, so it is not the element's.
		['{ id, ...rest }: { id?: string }', '{...rest}', [undefined]],
		['', '', [undefined]],
	] as const)
		expect(ownIds(await compile(field(parameters, attributes))), attributes).toEqual(expected);
});

test('the spread beside the id leaves it out, so the element never has two', async () => {
	const { semanticGraph } = await compile(field('{ ...rest }: { id?: string }', '{...rest}'));
	const spreads = semanticGraph.markup.chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => (slot.kind === 'spread-attributes' ? [slot.excludeNames] : [])),
	);
	expect(spreads).toEqual([['el', 'id']]);
});

test('an element nothing names is left alone', async () => {
	const compiled = await compile(`import { element } from '@markless/core';
export default function Field({ ...rest }: { id?: string }) @{
	const input = element<HTMLInputElement>();
	<input {...rest} el={input} />
}`);
	expect(ownIds(compiled)).toEqual([]);
	expect(compiled.publicRenderModule.ssrModuleSource).not.toContain('marklessOwnIds');
});

const family = `import { element, shared, state } from '@markless/core';
export const field = shared(() => {
	const cell = state({ name: '' });
	const input = element<HTMLInputElement | undefined>();
	return { ...cell, input };
}, { scope: 'subtree' });
function Root({ name = '', children }) @{
	const own = field();
	own.name = name;
	<div>{children}</div>
}
function Label({ children }) @{ const own = field(); <label for={own.input}>{children}</label> }
function Input({ ...rest }: { id?: string }) @{ const own = field(); <input {...rest} el={own.input} /> }
`;
const page = (markup: string) => `${family}
export function Page({ first, second }: { first: boolean; second: string }) @{ <main>${markup}</main> }`;

const INPUT = 'shared:src/field.tsui#field/element:input';

test('only a part that is given an id says which', async () => {
	const placed = async (markup: string) => placedOwnIds(await compile(page(markup)));
	expect(await placed('<Root><Label>A</Label><Input /></Root>')).toEqual([]);
	expect(await placed('<Root id="root"><Label>A</Label><Input /></Root>')).toEqual([]);
	expect(await placed('<Root><Label>A</Label><Input id="mine" /></Root>')).toEqual([[[INPUT, 'mine']]]);
	expect(await placed('<Root><Label>A</Label><Input id={second} /></Root>')).toEqual([[[INPUT, ['id']]]]);
});

test('a file tells the files that import it which id lands where, but not inside a widget it holds whole', async () => {
	const { moduleGraphInterface } = await compile(`${family}
export function Around({ name, children }) @{ <Root>{children}<Input id={name} /></Root> }
export function Whole({ ...rest }) @{ <Root><Label>A</Label><Input {...rest} /></Root> }
export function Passed({ ...rest }) @{ <Input {...rest} /> }`);
	const said = Object.fromEntries(
		moduleGraphInterface.render.components.map(({ componentName, ownIds: ids, startsWidgets }) => [
			componentName,
			[ids, startsWidgets?.length],
		]),
	);
	expect(said).toMatchObject({
		Root: [undefined, 1],
		Input: [[[INPUT, ['id']]], undefined],
		Around: [[[INPUT, ['name']]], 1],
		Whole: [undefined, undefined],
		Passed: [[[INPUT, ['id']]], undefined],
	});
});

test('an id worked out inside a component is left out where its caller may write the label, with a warning', async () => {
	const compiled = await compile(`${family}
export function Around({ name, children }) @{ <Root>{children}<Input id={\`\${name}-field\`} /></Root> }
export function Alone({ name }) @{ <Input id={\`\${name}-field\`} /> }
export function Whole({ name }) @{ <Root><Label>A</Label><Input id={\`\${name}-field\`} /></Root> }`);
	expect(codes(compiled).filter((code) => code === 'MARKLESS_ELEMENT_OWN_ID_HIDDEN')).toHaveLength(2);
	expect(placedOwnIds(compiled)).toEqual([[[INPUT, ['id']]]]);
});

test('an id a caller can change is a warning, settled by the callers', async () => {
	const compiled = await compile(page('<Root><Label>A</Label><Input id={second} /></Root>'));
	expect(compiled.semanticGraph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ELEMENT_OWN_ID_CHANGES',
			severity: 'warning',
			decidedByProps: { componentName: 'Input', props: ['id'], warns: true, atCallers: true },
		}),
	]);
	expect(codes(await compile(field('', 'id="mine"')))).toEqual([]);
});

const arms = (one: string, other: string) => `@if (first) { ${one} } @else { ${other} }`;
const perArm = ({ semanticGraph }: Compiled) =>
	semanticGraph.diagnostics.filter(({ code }) => code === 'MARKLESS_ELEMENT_OWN_ID_PER_ARM').map(({ message }) => message);

test('an id that not every branch gives the part is used in none of them, with a warning', async () => {
	for (const [one, other, said] of [
		['<Input id="one" />', '<Input id="two" />', '"one" in one branch and "two" in another'],
		['<Input id="one" />', '<Input />', '"one" in one branch and none in another'],
		['<Input />', '<Input id="one" />', '"one" in one branch and none in another'],
		['<Input id="one" />', '<Fixed />', '"one" in one branch and none in another'],
		['<p><Input id="one" /></p>', '<Input />', '"one" in one branch and none in another'],
	] as const) {
		const compiled = await compile(
			`${page(`<Root><Label>A</Label>${arms(one, other)}</Root>`)}\nfunction Fixed() @{ <Input /> }`,
		);
		expect(placedOwnIds(compiled), one + other).toEqual([]);
		expect(perArm(compiled)).toEqual([`<Input> has the id ${said}, so Markless gives it one of its own in both.`]);
	}
});

test('an id is kept where every branch gives it, or where a branch holds the whole widget or no such part', async () => {
	for (const [markup, ids] of [
		[`<Root><Label>A</Label>${arms('<Input id="one" />', '<Input id="one" />')}</Root>`, ['one', 'one']],
		[`<Root><Label>A</Label>${arms('<Input id="one" />', '<b>none</b>')}</Root>`, ['one']],
		[arms('<Root><Label>A</Label><Input id="one" /></Root>', '<Root><Label>A</Label><Input /></Root>'), ['one']],
		[
			`<Root>${arms('<Root><Label>A</Label><Input id="one" /></Root>', '<Root><Label>A</Label><Input id="two" /></Root>')}</Root>`,
			['one', 'two'],
		],
	] as const) {
		const compiled = await compile(page(markup));
		expect(placedOwnIds(compiled), markup).toEqual(ids.map((id) => [[INPUT, id]]));
		expect(perArm(compiled)).toEqual([]);
	}
});

test('a component with such branches tells its importers that it gives no id', async () => {
	const { moduleGraphInterface } = await compile(`${family}
export function Either({ first, id }) @{ <div>${arms('<Input id={id} />', '<Input />')}</div> }
export function Shown({ first, id }) @{ <div>${arms('<Input id={id} />', '<b>none</b>')}</div> }`);
	const said = Object.fromEntries(
		moduleGraphInterface.render.components.map(({ componentName, ownIds: ids, withoutOwnId }) => [
			componentName,
			[ids, withoutOwnId],
		]),
	);
	expect(said).toMatchObject({
		Input: [[[INPUT, ['id']]], undefined],
		Either: [undefined, [INPUT]],
		Shown: [[[INPUT, ['id'], true]], undefined],
	});
});

test('an id read from state is left out where the part is drawn again without its label, with a warning', async () => {
	const drawn = async (body: string) => {
		const compiled = await compile(`${family}
function Shown({ first, id }) @{ <div>${arms('<Input id={id} />', '<b>none</b>')}</div> }
export function Page({ first, given }) @{
	let which = state('a');
	<main onClick={() => (which = 'b')}>${body}</main>
}`);
		return [
			placedOwnIds(compiled).flat().filter(([, from]) => Array.isArray(from)).length,
			compiled.semanticGraph.diagnostics.filter(({ message }) => message.includes('gets its id from')).length,
		];
	};
	const root = (inner: string) => `<Root><Label>A</Label>${inner}</Root>`;
	// `Shown` hands its own id on, which is one placement by itself.
	expect(await drawn(root(arms('<Input id={which} />', '<b>none</b>')))).toEqual([1, 1]);
	expect(await drawn(root(arms('<Input id={`${which}-field`} />', '<b>none</b>')))).toEqual([1, 1]);
	expect(await drawn(root('<Shown first={first} id={which} />'))).toEqual([1, 1]);
	expect(await drawn(root('<Input id={which} />'))).toEqual([2, 0]);
	expect(await drawn(root(arms('<Input id={given} />', '<b>none</b>')))).toEqual([2, 0]);
	expect(await drawn(arms(root('<Input id={which} />'), '<b>none</b>'))).toEqual([2, 0]);
});

test('an id on a part of a closed block is kept where it is known before the block opens, else left out with a warning', async () => {
	const inRow = async (id: string, key = 'row.id') => {
		const compiled = await compile(`${family}
export function Page({ first }) @{
	const rows = state([{ id: 'a', slug: 'x', error: null }]);
	<main onClick={() => (rows[0].slug = 'y')}>
		@for (const row of rows; key ${key}) { <Root><Label>A</Label>${arms(`<Input id={${id}} />`, '<b>none</b>')}</Root> }
	</main>
}`);
		return [
			placedOwnIds(compiled).flat().length,
			compiled.semanticGraph.diagnostics.filter(({ message }) => message.includes('gets its id from')).length,
		];
	};
	for (const id of ['row.id', '`in-${row.id}`', "'in-' + row.id"]) expect(await inRow(id), id).toEqual([1, 0]);
	for (const id of ['row.slug', '`in-${row.slug}`', '`in-${row.error.code}`']) expect(await inRow(id), id).toEqual([0, 1]);
	expect(await inRow('row.id', 'row.slug')).toEqual([0, 1]);
});
