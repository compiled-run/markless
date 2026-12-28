import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const FIELD = `export default function Field({ name, error }: { name: string; error?: string }) @{
	<label><input name={name} aria-invalid={error ? 'true' : 'false'} />@if (error) { <span>{error}</span> }</label>
}
`;

async function refused(list: string, loop: string) {
	const child = await compileTsrxModule({
		filename: 'pages/field.tsui',
		source: FIELD,
		symbols: [],
	});
	const claims = child.captureAnalysis.extractedSymbols.filter(() => loop.includes('<Field'));
	const compiled = await compileTsrxModule({
		filename: 'pages/index.tsui',
		source: `import { state } from '@markless/core';
import Field from './field.tsui';
${list}
export default function Page() @{
	let errors = state<Record<string, string>>({});
	<main><button onClick={() => (errors = { name: 'Fill in' })}>Send</button>${loop}</main>
}
`,
		importedModuleInterfaces: { './field.tsui': child.moduleGraphInterface },
		symbols: claims.map((captureSymbol, at) => ({
			id: `imported:Field:symbol:${at}`,
			chunk: `virtual:markless:symbol:Field:${at}`,
			exportName: `field${at}`,
			componentEdgeId: 'component-edge:0',
			captureSymbol,
		})),
	});
	return collectTsrxModuleDiagnostics(compiled)
		.filter(({ severity }) => severity === 'error')
		.map(({ code, message, suggestions }) => ({
			code,
			message,
			advice: suggestions?.[0]?.message ?? '',
		}));
}

const FIELDS = "const fields = [{ name: 'name' }, { name: 'email' }];";

test('a row that hands a component state it looks up gets one error with the whole list written out', async () => {
	const errors = await refused(
		FIELDS,
		'@for (const field of fields; key field.name) { <Field name={field.name} error={errors[field.name]} /> }',
	);
	expect(errors.map(({ code }) => code)).toEqual(['MARKLESS_CAPTURE_OPAQUE_PROP']);
	expect(errors[0]!.message).toContain('<Field>');
	expect(errors[0]!.advice).toBe(
		'Put the value into the list first: `const rows = computed(() => fields.map((field) => ({ ...field, error: errors[field.name] })));`. Then write `@for (const row of rows; key row.name)` and read `row.error`.',
	);
});

test('a value handed on under the name of the key keeps the key as it was', async () => {
	const errors = await refused(
		FIELDS,
		'@for (const field of fields; key field.name) { <Field name={errors[field.name]} /> }',
	);
	expect(errors[0]!.advice).toContain('({ ...field, shown: errors[field.name] })');
	expect(errors[0]!.advice).toContain('key row.name)` and read `row.shown`');
});

test.each([
	[
		'an attribute',
		FIELDS,
		"@for (const field of fields; key field.name) { <i title={errors[field.name] ? 'bad' : 'ok'}>x</i> }",
		"`const rows = computed(() => fields.map((field) => ({ ...field, shown: errors[field.name] ? 'bad' : 'ok' })));`. Then write `@for (const row of rows; key row.name)`",
	],
	[
		'a list of texts',
		"const fields = ['name', 'email'];",
		'@for (const field of fields; key field) { <p>{errors[field]}</p> }',
		'`const rows = computed(() => fields.map((field) => ({ field, shown: errors[field] })));`. Then write `@for (const row of rows; key row.field)`',
	],
	[
		'an index',
		FIELDS,
		"@for (const field of fields; index i; key field.name) { <p>{errors[field.name] ? i : 'ok'}</p> }",
		"fields.map((field, i) => ({ ...field, shown: errors[field.name] ? i : 'ok' }))",
	],
	[
		'a list written with a fallback and a quoted key',
		"const fields = [{ 'meta.id': 'a' }];",
		"@for (const field of fields ?? []; key field['meta.id']) { <p>{errors[field['meta.id']]}</p> }",
		'`const rows = computed(() => (fields ?? []).map((field) => ({ ...field, shown: errors[field[\'meta.id\']] })));`. Then write `@for (const row of rows; key row["meta.id"])`',
	],
	[
		'a list already called rows',
		"const rows = [{ name: 'name' }];",
		'@for (const row of rows; key row.name) { <p>{errors[row.name]}</p> }',
		'`const shownRows = computed(() => rows.map((row) => ({ ...row, shown: errors[row.name] })));`. Then write `@for (const shownRow of shownRows; key shownRow.name)`',
	],
])(
	'a row that looks up state in %s is told to put it into the list',
	async (_, list, loop, advice) => {
		const errors = await refused(list, loop);
		expect(errors.map(({ code }) => code)).toEqual(['MARKLESS_STATE_DYNAMIC_PATH_READ']);
		expect(errors[0]!.advice).toContain(advice);
	},
);

test.each([
	[
		'a const of the row',
		FIELDS,
		'@for (const field of fields; key field.name) { const id = field.name; <p>{errors[id]}</p> }',
	],
	[
		'a list inside a row',
		"const groups = [{ id: 'a', fields: [{ name: 'name' }] }];",
		'@for (const group of groups; key group.id) { <div>@for (const field of group.fields; key field.name) { <p>{errors[field.name]}</p> }</div> }',
	],
])('with %s the advice shows no code that would not run', async (_, list, loop) => {
	const errors = await refused(list, loop);
	expect(errors.map(({ advice }) => advice)).toEqual([
		'Put the value into the list with a `computed()`, and read it from the item in the row.',
	]);
});
