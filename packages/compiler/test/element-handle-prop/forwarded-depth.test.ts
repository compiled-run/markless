import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../src/index.ts';

// A handle passed on through components that only hand it down is still the
// declaring component's handle: the binding is planned on the innermost host
// under the declared handle id, however many components it crossed.

async function compile(filename: string, source: string) {
	return compileTsrxModule({ filename, source, symbols: [] });
}

function codes(result: Awaited<ReturnType<typeof compile>>) {
	return result.semanticGraph.diagnostics.map((diagnostic) => diagnostic.code);
}

test('a handle passed through two components binds on the host the innermost one renders', async () => {
	const result = await compile(
		'src/Form.tsui',
		`
import { element } from '@markless/core';

function Field({ input }) @{ <input el={input} /> }
function Fieldset({ input }) @{ <fieldset><Field input={input} /></fieldset> }
function Form(props) @{ <form><Fieldset input={props.input} /></form> }

export default function Page() @{
	const nameInput = element<HTMLInputElement | undefined>();
	<section onClick={() => nameInput?.focus()}><Form input={nameInput} /></section>
}
`,
	);

	expect(codes(result)).toEqual([]);
	const fieldHost = result.semanticGraph.elementHandleBindings.find(
		(binding) => binding.componentName === 'Field',
	)?.hostNodeId;
	expect(result.payloadArena.view.elementHandles).toEqual([
		{ hostNodeId: fieldHost, handleId: 'element:nameInput', name: 'nameInput' },
	]);
});

// Alternate shape: an array handle, a different prop name at each level, and
// the binding component rendered as the row of a keyed list one level up.
test('an array handle passed to a list component reaches the rows it renders', async () => {
	const result = await compile(
		'src/Jobs.tsui',
		`
import { element } from '@markless/core';

function JobLink({ links, title }) @{ <a href="#" el={links}>{title}</a> }
function JobRows({ anchors, titles }) @{
	<ul>@for (const title of titles; key title) { <li><JobLink links={anchors} title={title} /></li> }</ul>
}

export default function Board() @{
	const rowLinks = element<HTMLAnchorElement[]>();
	const titles = ['boiler', 'roof'];
	<main onClick={() => rowLinks[0]?.focus()}><JobRows anchors={rowLinks} titles={titles} /></main>
}
`,
	);

	expect(codes(result)).toEqual([]);
	expect(result.payloadArena.view.elementHandles).toEqual([
		expect.objectContaining({ handleId: 'element:rowLinks', name: 'rowLinks', plural: 'handed' }),
	]);
});

test('a prop no component of the file passes a handle is refused with where the handle must be bound', async () => {
	const result = await compile(
		'src/Leaf.tsui',
		`
export function Leaf({ target }) @{ <button el={target}>Save</button> }
`,
	);

	const refusal = result.semanticGraph.diagnostics.find(
		(diagnostic) => diagnostic.code === 'MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
	);
	expect(refusal?.message).toBe(
		'Cannot bind el={target} because no component in this file passes this prop one element() handle. A handle passed down as a prop, through any number of components, can be bound only by a component in the file that declares the handle.',
	);
});

test('two callers that pass different handles through the same prop are refused, not merged', async () => {
	const result = await compile(
		'src/Two.tsui',
		`
import { element } from '@markless/core';

function Leaf({ target }) @{ <button el={target}>x</button> }
function Middle({ target }) @{ <div><Leaf target={target} /></div> }

export default function Page() @{
	const first = element<HTMLButtonElement | undefined>();
	const second = element<HTMLButtonElement | undefined>();
	<section><Middle target={first} /><Middle target={second} /></section>
}
`,
	);

	expect(codes(result)).toContain('MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED');
});
