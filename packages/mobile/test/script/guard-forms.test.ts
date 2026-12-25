import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

const files: Record<string, string> = {
	'app/checked.ts': `export function joined() {
	return typeof WeakRef === 'undefined' || typeof NoSuchRegistry === 'undefined' ? 'plain' : new NoSuchRegistry(new WeakRef({}));
}
export function onTheGlobal() {
	return typeof globalThis.NoSuchClock === 'undefined' || NoSuchClock.now() > 0 ? 'no clock' : 'clock';
}
export function pageAddress() {
	const insecure = typeof globalThis.location === 'undefined' || globalThis.location.protocol !== 'https:';
	return insecure ? 'insecure ok' : 'https only';
}
export function baseOf() {
	if ('location' in globalThis && globalThis.location !== undefined && globalThis.location.origin !== undefined) {
		return location.origin;
	}
	return 'no base';
}
export function tried() {
	try {
		return new NoSuchStream() ? 'stream' : 'none';
	} catch {
		return 'caught';
	}
}
`,
	'app/unchecked.ts': `export function outer() {
	try {
		return [1].map(() => new NoSuchStream())[0];
	} catch {
		return 'caught';
	}
}
export function finallyOnly() {
	try {
		return new NoSuchStream();
	} finally {
		console.log('done');
	}
}
export function otherName() {
	return typeof NoSuchClock === 'undefined' ? 'none' : new NoSuchStream();
}
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};
const build = (body: string, imports: string, target: 'ios' | 'android') =>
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
		target,
	});
const textsAfterTap = (built: Awaited<ReturnType<typeof build>>) =>
	createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost())
		.dispatch({ event: 'activate', host: built.payload!.events[0]!.host })
		.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));

describe('a phone script reads a global it lacks only past a check', () => {
	for (const target of ['ios', 'android'] as const) {
		it(`counts typeof tests joined by || and &&, typeof and in on the global object, and a try with a catch, for ${target}`, async () => {
			const built = await build(
				"text = [joined(), onTheGlobal(), pageAddress(), baseOf(), tried()].join(',');",
				"import { joined, onTheGlobal, pageAddress, baseOf, tried } from './checked.ts';",
				target,
			);
			expect(built.diagnostics).toEqual([]);
			expect(textsAfterTap(built)).toEqual(['plain,no clock,insecure ok,no base,caught']);
		});

		it(`still refuses a read past a try in another function, a try with no catch, or a check of another name, for ${target}`, async () => {
			const built = await build(
				'text = String([outer(), finallyOnly(), otherName()].length);',
				"import { outer, finallyOnly, otherName } from './unchecked.ts';",
				target,
			);
			expect(built.diagnostics.map((d) => d.message)).toEqual([
				expect.stringContaining('`NoSuchStream`'),
				expect.stringContaining('`NoSuchStream`'),
				expect.stringContaining('`NoSuchStream`'),
			]);
		});
	}
});
