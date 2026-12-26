import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A page's resume module installs the guard for text typed ahead of the runtime from this fact, so it must reach through every module the page composes.

const compile = async (filename: string, source: string, imported?: Record<string, unknown>) =>
	(
		await compileTsrxModule({
			filename,
			source,
			symbols: [],
			...(imported && { importedModuleInterfaces: imported as never }),
		})
	).moduleGraphInterface;

const page = (tag: string) => `import { Field } from './child.tsui';

export default function Page() @{
	<main>${tag}</main>
}
`;

test.each(['onInput', 'onChange'])('a page composing a field with %s says so', async (name) => {
	const child = await compile('/w/src/child.tsui', `export function Field() @{\n\t<input ${name}={() => {}} />\n}\n`);
	expect(child.editRecords).toBe(true);
	expect((await compile('/w/src/page.tsui', page('<Field />'), { './child.tsui': child })).editRecords).toBe(true);
});

test('a handler that reads its field says so where it is handed to a component', async () => {
	const child = await compile('/w/src/child.tsui', `export function Field({ ...rest }) @{\n\t<input {...rest} />\n}\n`);
	const tag = (body: string) => `<Field onInput={(event) => { ${body} }} />`;
	const reading = await compile('/w/src/page.tsui', page(tag('console.log(event.target.value);')), { './child.tsui': child });
	expect(reading.editRecords).toBe(true);
});

test('a page whose handlers answer no edit carries no fact', async () => {
	const child = await compile('/w/src/child.tsui', `export function Field() @{\n\t<button type="button" onClick={() => {}}>x</button>\n}\n`);
	expect(child.editRecords).toBeUndefined();
	expect((await compile('/w/src/page.tsui', page('<Field />'), { './child.tsui': child })).editRecords).toBeUndefined();
});
