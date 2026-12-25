import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// An ordinary function's own `arguments` is the language's, not a global the phone must provide; an arrow has none.

const files: Record<string, string> = {
	'app/joined.ts': `export function joined() {
	let out = '';
	for (let i = 0; i < arguments.length; i++) out += String(arguments[i]);
	return out;
}
export const pipeline = {
	value: 'a',
	pipe() {
		return [this.value, ...Array.from(arguments)].join('-');
	},
};
export function lastOf() {
	const last = () => arguments[arguments.length - 1];
	return last();
}
export function laterLast() {
	const later = async () => arguments[arguments.length - 1];
	return later();
}
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};
const build = (body: string, imports: string) =>
	compileNativeComponent({
		filename: 'app/App.tsrx',
		source: `import { state } from '@markless/core';
${imports}
export default function App() @{
	let text = state('none');
	<button onClick={() => { ${body} }}>{text}</button>
}
`,
		readModule,
	});

const textsAfterTap = (built: Awaited<ReturnType<typeof build>>) => {
	const runtime = createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
	return runtime
		.dispatch({ event: 'activate', host: built.payload!.events[0]!.host })
		.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));
};

describe('`arguments` in a script a phone runs', () => {
	it("reads a function declaration's and a method's own arguments, as the browser does", async () => {
		const built = await build(
			"text = joined(1, 'b', 3) + '|' + pipeline.pipe('x', 'y');",
			"import { joined, pipeline } from './joined.ts';",
		);
		expect(built.diagnostics).toEqual([]);
		expect(textsAfterTap(built)).toEqual(['1b3|a-x-y']);
	});

	it("reads the enclosing function's arguments from an arrow inside it", async () => {
		const built = await build("text = lastOf('p', 'q');", "import { lastOf } from './joined.ts';");
		expect(built.diagnostics).toEqual([]);
		expect(textsAfterTap(built)).toEqual(['q']);
	});

	it("refuses an async arrow reading its enclosing function's arguments, which the phone's rewrite would rebind", async () => {
		const built = await build("laterLast('p', 'q').then((last) => { text = last; });", "import { laterLast } from './joined.ts';");
		expect(new Set(built.diagnostics.map((d) => `${d.code} ${d.message}`))).toEqual(
			new Set([
				"MARKLESS_NATIVE_JAVASCRIPT app/joined.ts uses an async arrow that reads its enclosing function's `arguments`, which a phone's script cannot run",
			]),
		);
	});

	it("refuses a handler reading the component function's arguments, which the phone does not run", async () => {
		const built = await build('text = String(arguments.length);', '');
		expect(built.diagnostics.map((d) => [d.code, d.message])).toEqual([
			['MARKLESS_NATIVE_JAVASCRIPT', expect.stringContaining('`arguments` of a function the phone does not run')],
		]);
	});

	it('still refuses module code reading `arguments`, which no function owns', async () => {
		files['app/top.ts'] = 'export const count = () => arguments.length;\n';
		const built = await build('text = String(count());', "import { count } from './top.ts';");
		expect(built.diagnostics.map((d) => [d.code, d.message])).toEqual([
			['MARKLESS_NATIVE_JAVASCRIPT', "app/top.ts uses `arguments`, which a phone's script engine does not provide"],
		]);
	});
});
