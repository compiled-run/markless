import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const page = (body: string, shown: string) => `import { computed, state } from '@markless/core';
async function load(code: string) { return { title: code + '!', size: 3, list: ['x', 'y'] }; }
export default function Page({ http }: { http: { response: { status?: number } } }) @{
	let code = state('a');
	const loaded = computed(async () => ({ entry: await load(code) }));
	${body}
	<main>@try { ${shown} } @pending { <p>wait</p> }</main>
}
`;

async function compile(source: string) {
	const compiled = await compileTsrxModule({
		filename: 'pages/entry.tsui',
		source,
		symbols: [],
		serverOnlyProps: [{ exportName: 'default', propName: 'http', description: 'the response' }],
	});
	const errors = collectTsrxModuleDiagnostics(compiled).filter(
		({ severity }) => severity === 'error',
	);
	return { compiled, errors };
}

async function serve(source: string) {
	const { compiled, errors } = await compile(source);
	expect(errors).toEqual([]);
	const module = [
		`const payloadState = ${JSON.stringify(compiled.protocolState)};`,
		`const payloadView = ${JSON.stringify(compiled.protocolView)};`,
		compiled.publicRenderModule.renderDataModuleSource,
		compiled.publicRenderModule.ssrModuleSource,
		'export { marklessRenderSsr };',
	]
		.join('\n')
		.replace(
			/from (['"])@markless\/web\/fns\/([^'"]+)\1/g,
			(_match, _quote, name: string) =>
				`from '${new URL(`../../web/src/fns/${name}.ts`, import.meta.url).href}'`,
		);
	const { marklessRenderSsr } = await import(
		`data:text/javascript;charset=utf-8,${encodeURIComponent(module)}`
	);
	const http = { response: {} as { status?: number } };
	const { html } = await marklessRenderSsr({ http });
	return { html: (html as string).replaceAll(/<!--.*?-->/g, ''), status: http.response.status };
}

test.each([
	['a part', 'const entry = loaded.entry;', '<p>{entry.title}</p>', '<p>a!</p>'],
	[
		'a part of a part',
		'const entry = loaded.entry; const title = entry.title;',
		'<p>{title}</p>',
		'<p>a!</p>',
	],
	['a pattern', 'const { entry: { title } } = loaded;', '<p>{title}</p>', '<p>a!</p>'],
	[
		'a part beside another constant',
		'const mark = "?", entry = loaded.entry;',
		'<p>{entry.title}{mark}</p>',
		'<p>a!?</p>',
	],
	[
		'a list',
		'const list = loaded.entry.list;',
		'@for (const item of list; key item) { <i>{item}</i> }',
		'<i>x</i><i>y</i>',
	],
	[
		'a class test',
		'const entry = loaded.entry;',
		'<p class={entry.size > 2 ? "big" : "small"}>x</p>',
		'<p class="big">x</p>',
	],
	[
		'a test in a list row',
		'const entry = loaded.entry;',
		'<ul>@for (const item of entry.list; key item) { <li>@if (item === "x" && entry.size > 2) { <b>{item}</b> }</li> }</ul>',
		'<ul><li><b>x</b></li><li></li></ul>',
	],
	[
		'a test in a list row, with no constant',
		'',
		'<ul>@for (const item of loaded.entry.list; key item) { <li>@if (item === "x" && loaded.entry.size > 2) { <b>{item}</b> }</li> }</ul>',
		'<ul><li><b>x</b></li><li></li></ul>',
	],
	[
		'a class test, written in the @try',
		'',
		'const entry = loaded.entry; <p class={entry.size > 2 ? "big" : "small"}>x</p>',
		'<p class="big">x</p>',
	],
	[
		'a computed over a part',
		'const entry = loaded.entry; const loud = computed(() => entry.title.toUpperCase());',
		'<p>{loud}</p>',
		'<p>A!</p>',
	],
])(
	'the server renders a body constant that names a part of an async value: %s',
	async (_name, body, shown, html) => {
		expect((await serve(page(body, shown))).html).toBe(`<main>${html}</main>`);
	},
);

test('a statement that sets the response reads the constant once the value is there', async () => {
	const source = page(
		'const size = loaded.entry.size; if (size === 3) http.response.status = 404;',
		'<p>{size}</p>',
	);
	expect(await serve(source)).toEqual({ html: '<main><p>3</p></main>', status: 404 });
});

test.each([
	['const title = loaded.entry.title.toUpperCase();', '<p>{loaded.entry.title}</p>'],
	['const big = loaded.entry.size > 2;', '@if (big) { <p>{loaded.entry.title}</p> }'],
	['const title = `t ${loaded.entry.title}`;', '<p>{title}</p>'],
])(
	'a body constant worked out from an async value is refused with the computed to write: %s',
	async (body, shown) => {
		const { errors } = await compile(page(body, shown));
		const [, name, init] = /const (\w+) = (.*);/.exec(body)!;
		expect(errors[0]).toMatchObject({
			code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
			suggestions: [
				{
					message: `Write \`const ${name} = computed(() => ${init});\` and read "${name}" inside @try.`,
				},
			],
		});
	},
);

test('a body constant declared beside one that reads a shared value keeps that value', async () => {
	const source = page(
		'const box = basket(); const count = box.count, entry = loaded.entry; const next = count + 1;',
		'<p>{entry.title}</p>',
	)
		.replace('{ computed, state }', '{ computed, shared, state }')
		.replace(
			'export default',
			'const basket = shared(() => { const s = state({ count: 4 }); return { get count() { return s.count; } }; });\nexport default',
		)
		.replace('<main>', '<main class={String(next)}>');
	expect((await serve(source)).html).toBe('<main class="5"><p>a!</p></main>');
});

test('the rest of an async value is refused, since no part of it is what the rest means', async () => {
	const { errors } = await compile(
		page(
			'const { entry, ...rest } = loaded; if ("entry" in rest) http.response.status = 403;',
			'<p>{entry.title}</p>',
		),
	);
	expect(errors[0]).toMatchObject({
		code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
		suggestions: [{ message: expect.stringContaining('into a computed() that reads it') }],
	});
});

test.each([
	['const { title } = Object.assign({}, loaded.entry);', 'into a computed() that reads it'],
	[
		'const both = { title: loaded.entry.title };',
		'const both = computed(() => ({ title: loaded.entry.title }));',
	],
])('the computed suggested for a body constant gives the same value: %s', async (body, advice) => {
	const { errors } = await compile(page(body, '<p>{loaded.entry.title}</p>'));
	expect(errors[0]!.suggestions![0]!.message).toContain(advice);
});

test.each([
	['a function that reads it later', 'const read = () => loaded.entry.title;', '<p>{read()}</p>'],
	[
		'one side of a choice the page has not made',
		'const title = code === "b" ? loaded.entry.title : "";',
		'<p>{loaded.entry.title}</p>',
	],
])(
	'a body constant that does not read the async value as the body runs still builds: %s',
	async (_name, body, shown) => {
		expect((await serve(page(body, shown))).html).toBe('<main><p>a!</p></main>');
	},
);
