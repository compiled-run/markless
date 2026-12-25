import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

const files: Record<string, string> = {
	'app/kit.ts': `export const SUFFIX = '!';
export function shout(word: string) { return word.toUpperCase() + SUFFIX; }
export * from './more.ts';
export function streamOf(word: string) { return new ReadableStream({ start(c) { c.enqueue(word); c.close(); } }); }
`,
	'app/more.ts': `export function twice(word: string) { return word + ' ' + word; }
export function blobOf(word: string) { return new Blob([word]); }
`,
	'app/members.ts': `import * as Kit from './kit.ts';
export const cheer = (word: string) => Kit.twice(Kit.shout(word));
`,
	'app/whole.ts': `import * as Kit from './kit.ts';
export const names = () => Object.keys(Kit).sort().join('+');
`,
	'app/computed.ts': `import * as Kit from './kit.ts';
const pick = 'shout';
export const called = (word: string) => (Kit as any)[pick](word);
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

describe("a module's reads of a namespace import in a phone script", () => {
	for (const target of ['ios', 'android'] as const) {
		it(`carry only the members read, through export *, for ${target}`, async () => {
			const built = await build("text = cheer('go');", "import { cheer } from './members.ts';", target);
			expect(built.diagnostics).toEqual([]);
			expect(textsAfterTap(built)).toEqual(['GO! GO!']);
			const script = built.payload!.script!.source;
			expect(script).toContain('function twice');
			expect(script).not.toContain('function streamOf');
			expect(script).not.toContain('function blobOf');
		});

		it(`keep every export of a namespace used whole, so its other exports are still checked, for ${target}`, async () => {
			for (const [body, imports] of [
				['text = names();', "import { names } from './whole.ts';"],
				["text = called('go');", "import { called } from './computed.ts';"],
			] as const) {
				const built = await build(body, imports, target);
				expect(built.diagnostics.map((d) => d.message)).toEqual([
					expect.stringContaining('`Blob`'),
					expect.stringContaining('`ReadableStream`'),
				]);
			}
		});
	}
});
