import { expect, test } from 'vitest';
import { compileRuns } from '../../compiler/src/compile-cache.ts';
import { marklessClient } from '../src/rolldown.ts';
import { callBuildStart, callTransform } from './helpers.ts';

const cwd = '/workspace/app';
const page = `${cwd}/pages/index.tsui`;
const source = `import { state } from '@markless/core';

export default function Page() @{
	let count = state(0);
	<button onClick={() => count++}>{count}</button>
}
`;

test('a build compiles a page it renders once, whichever request asks for it', async () => {
	const plugin = marklessClient({ dev: false });
	callBuildStart(plugin, { cwd });
	await callTransform(plugin, source, `${page}?markless-symbols`);
	// The route artifact is what the build renders the page from; it asks for development-shaped output.
	await callTransform(plugin, source, `${page}?markless-route`);
	const before = compileRuns();
	const module = await callTransform(plugin, source, page);
	expect(compileRuns() - before).toBe(0);
	// The lines an error names in development are no part of a build.
	expect(module).toMatchObject({ map: null });
});
