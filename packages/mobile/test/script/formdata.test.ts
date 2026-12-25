import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// Every phone engine has the runtime's FormData, so a script may test for it and build an empty one anywhere; only one
// built from a form outside that form's submit handler is refused, since a phone reads a form only as it is submitted.

const files: Record<string, string> = {
	'app/entries.ts': `export function isEntries(value: unknown): boolean {
	return value instanceof globalThis.FormData;
}
export function packed(name: string, value: string): string {
	const data = new FormData();
	data.append(name, value);
	return String(isEntries(data)) + ' ' + String(isEntries({})) + ' ' + String(data.get(name));
}
export function fromForm(form: HTMLFormElement): string {
	return String(new FormData(form).get('site'));
}
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};
const build = (body: string, names: string) =>
	compileNativeComponent({
		filename: 'app/App.tsrx',
		source: `import { state } from '@markless/core';
import { ${names} } from './entries.ts';
export default function App() @{
	let text = state('none');
	<button onClick={() => { ${body} }}>{text}</button>
}
`,
		readModule,
	});

describe('FormData in a phone script outside a submit handler', () => {
	it('tests for FormData and builds an empty one, as the web does', async () => {
		const built = await build("text = packed('site', 'north');", 'packed');
		expect(built.diagnostics).toEqual([]);
		const runtime = createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
		const texts = runtime
			.dispatch({ event: 'activate', host: built.payload!.events[0]!.host })
			.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));
		expect(texts).toEqual(['true false north']);
	});

	it('still refuses one built from a form outside its submit handler, by name', async () => {
		const built = await build('text = fromForm(text as unknown as HTMLFormElement);', 'fromForm');
		expect(built.payload).toBeNull();
		expect(built.diagnostics.map((d) => d.message)).toContain(
			'app/entries.ts uses `FormData`: an HTML form, which a phone does not have',
		);
	});
});
