import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// `import { x } from './a'; export { x }`: a module that exports a name it imports gives that name's value, as ES modules do.

const files: Record<string, string> = {
	'app/core.ts': `export const args = 'the-args';
export const extra = 'extra';
export default function greet() { return 'hello'; }
`,
	'app/relay.ts': `import greet, { args, extra } from './core.ts';
import * as core from './core.ts';
export { args, extra as renamed, greet, core };
export const own = 'own';
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};

describe('a module that exports a name it imports', () => {
	it('gives the imported value, renamed or whole namespace, as the browser does', async () => {
		const built = await compileNativeComponent({
			filename: 'app/App.tsrx',
			source: `import { state } from '@markless/core';
import * as relay from './relay.ts';
export default function App() @{
	let text = state('none');
	<button onClick={() => { const read = relay as unknown as Record<string, unknown>; text = [read.args, read.renamed, (read.greet as () => string)(), (read.core as { extra: string }).extra, read.own].join(','); }}>{text}</button>
}
`,
			readModule,
		});
		expect(built.diagnostics).toEqual([]);
		const runtime = createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
		const texts = runtime
			.dispatch({ event: 'activate', host: built.payload!.events[0]!.host })
			.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));
		expect(texts).toEqual(['the-args,extra,hello,extra,own']);
	});
});
