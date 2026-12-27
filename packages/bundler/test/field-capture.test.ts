import { afterAll, beforeAll, expect, test } from 'vitest';
import type { ViteDevServer } from 'vite';
import { transformTsrxModule } from '../src/transform.ts';

// A page none of whose handlers reads its form field carries nothing for it: no capture in its HTML and none in its modules.

const page = (body: string, parts = '') => `
import { state } from '@markless/core';
${parts}
export default function App() @{
	let last = state('');
	<main>${body}<p>{last}</p></main>
}
`;
const FIELD = `
function Field({ ...rest }: { readonly onInput?: (event: InputEvent) => void }) @{
	<input {...rest} />
}
function Choice({ onChange }: { readonly onChange?: (next: string) => void }) @{
	<button onClick={() => onChange?.('a')}>Choose</button>
}
`;
const sources = {
	reads: page('<input onInput={(event) => (last = event.target.value)} />'),
	checks: page(
		'<input type="checkbox" onChange={(event) => (last = String(event.target.checked))} />',
	),
	forwards: page('<Field onInput={(event) => (last = event.target.value)} />', FIELD),
	arms: page('@if (!last) { <input onInput={(event) => (last = event.target.value)} /> }'),
	picks: page('<Choice onChange={(next) => (last = next)} />', FIELD),
	none: page('<input onKeyDown={(event) => (last = event.key)} />'),
};
type Name = keyof typeof sources;

let server: ViteDevServer;
let renderToString: typeof import('@markless/web').renderToString;

beforeAll(async () => {
	const { createServer } = await import('vite');
	const { markless } = await import('../src/vite/index.ts');
	({ renderToString } = await import('@markless/web'));
	server = await createServer({
		root: new URL('..', import.meta.url).pathname,
		configFile: false,
		logLevel: 'error',
		appType: 'custom',
		server: { middlewareMode: true, watch: null },
		plugins: [
			{
				name: 'field-capture-fixture',
				resolveId: (id) => (/^\/field-\w+\.tsui$/.test(id) ? '\0' + id : null),
				load: (id) => sources[/^\0\/field-(\w+)\.tsui$/.exec(id)?.[1] as Name] ?? null,
			},
			markless() as never,
		],
	});
}, 30_000);
afterAll(() => server?.close());

const served = async (name: Name) =>
	renderToString((await server.ssrLoadModule(`/field-${name}.tsui`)).default, {
		executionLog: 'never',
		resumeModuleUrl: '/resume.js',
	});
const client = async (name: Name) =>
	(
		await transformTsrxModule({
			filename: `/workspace/app/src/${name}.tsui`,
			source: sources[name],
			environment: 'client',
		})
	).code;

test('served HTML names the events and properties its handlers read, and only those', async () => {
	expect(await served('reads')).toContain('([],["value"])');
	expect(await served('checks')).toContain('(["change"],["checked"])');
	expect(await served('arms')).toContain('([],["value"])');
	expect(await served('none')).not.toContain('__mF');
}, 30_000);

test('a reading handler passed through a component counts; a callback given a plain value does not', async () => {
	expect(await served('forwards')).toContain('([],["value"])');
	expect(await served('picks')).not.toContain('__mF');
	expect(await client('picks')).not.toMatch(/field-capture|field-at-event/);
}, 30_000);

test('a module rendered in the browser starts the capture itself, only when a handler reads its field', async () => {
	expect(await client('reads')).toContain('captureEventFields(["input"], ["value"])');
	expect(await client('none')).not.toContain('field-capture');
});
