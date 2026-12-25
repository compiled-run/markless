import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// A global the phone lacks, reached only where the code checks for it, is absent at run time, as in a browser that lacks
// it; a use the code does not check for is still refused when the app is built.

const files: Record<string, string> = {
	'app/probe.ts': `export function clock() {
	const hrtime = globalThis.process?.hrtime;
	return typeof hrtime === 'function' ? 'node' : 'none';
}
export function later(f: () => void) {
	return typeof globalThis.setImmediate === 'function' ? globalThis.setImmediate(f) : setTimeout(f, 0);
}
export function bytes() {
	return 'Buffer' in globalThis ? Buffer.from('a').length : -1;
}
export function bytesIfTyped() {
	return typeof Buffer !== 'undefined' ? Buffer.from('a').length : -2;
}
export function bytesAfterReturn() {
	if (!('Buffer' in globalThis)) return -3;
	return Buffer.from('a').length;
}
export function bytesAnyway() {
	return Buffer.from('a').length;
}
export function bytesWrongBranch() {
	return 'Buffer' in globalThis ? -1 : Buffer.from('a').length;
}
export function bytesEitherSide(ready: boolean) {
	return 'Buffer' in globalThis || ready ? Buffer.from('a').length : -1;
}
export function pageTitle() {
	return globalThis.document.title;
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
import { ${names} } from './probe.ts';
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

const messages = (built: Awaited<ReturnType<typeof build>>) =>
	built.diagnostics.map((d) => `${d.code} ${d.message}`);

describe('globals a phone lacks, reached only where the code checks for them', () => {
	it('reads a property of the global object as absent, and takes the fallback a browser takes', async () => {
		const built = await build(
			"later(() => {}); text = clock() + ' ' + String(bytes()) + ' ' + String(bytesIfTyped()) + ' ' + String(bytesAfterReturn());",
			'clock, later, bytes, bytesIfTyped, bytesAfterReturn',
		);
		expect(messages(built)).toEqual([]);
		expect(textsAfterTap(built)).toEqual(['none -1 -2 -3']);
	});

	it('still refuses a use no check covers, by name', async () => {
		expect(messages(await build('text = String(bytesAnyway());', 'bytesAnyway'))).toEqual([
			"MARKLESS_NATIVE_JAVASCRIPT app/probe.ts uses `Buffer`, which a phone's script engine does not provide",
		]);
	});

	it("still refuses a use in the branch where the check found it absent, or on one side of ||", async () => {
		expect(messages(await build('text = String(bytesWrongBranch());', 'bytesWrongBranch'))).toEqual([
			"MARKLESS_NATIVE_JAVASCRIPT app/probe.ts uses `Buffer`, which a phone's script engine does not provide",
		]);
		expect(messages(await build('text = String(bytesEitherSide(true));', 'bytesEitherSide'))).toEqual([
			"MARKLESS_NATIVE_JAVASCRIPT app/probe.ts uses `Buffer`, which a phone's script engine does not provide",
		]);
	});

	it('still refuses a page global read off the global object, which the web has', async () => {
		expect(messages(await build('text = pageTitle();', 'pageTitle'))).toEqual([
			expect.stringContaining('`globalThis.document`'),
		]);
	});
});
