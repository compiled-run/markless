import { expect, test } from 'vitest';
import { createMarklessDevGraph } from '../src/dev.ts';
import { preflightSourceEdit } from '../src/dev-invalidation.ts';
import type { MarklessHookContext } from '../src/hooks/hook-context.ts';
import { createPluginState } from '../src/plugin-state.ts';
import { transformTsrxModuleWithPrerenderWakeClosure } from '../src/transform.ts';
import type { TransformTsrxModuleInput } from '../src/types.ts';

const row = '/workspace/app/components/Row.tsrx';
const flagSource = `export default function Flag({ label, onRaise }) @{
	<button onClick={() => onRaise()}>{label}</button>
}`;
const rowWithFlag = `import Mark from './Flag.tsrx';
export default function Row({ name, onMoor }) @{
	<li><Mark label={name} onRaise={onMoor} /></li>
}`;
const rowWithPennant = `import Mark from './Pennant.tsrx';
export default function Row({ name }) @{
	<li><Mark label={name} /></li>
}`;

function hookContext(state: ReturnType<typeof createPluginState>): MarklessHookContext {
	return {
		state,
		internalOptions: { dev: true },
		dev: createMarklessDevGraph(),
		environment: 'client',
		linkedChildren: new Map(),
		getEnvironment: () => 'client',
		getRoot: () => '/workspace/app',
		attributionTables: () => ({}) as never,
	} as unknown as MarklessHookContext;
}

async function linkedRow() {
	const state = createPluginState();
	const flag = await transformTsrxModuleWithPrerenderWakeClosure(
		{
			filename: '/workspace/app/components/Flag.tsrx',
			source: flagSource,
			environment: 'client',
		},
		false,
	);
	const input: TransformTsrxModuleInput = {
		filename: row,
		source: rowWithFlag,
		environment: 'client',
		importedModuleInterfaces: { './Flag.tsrx': flag.moduleGraphInterface },
	};
	state.linkedTransformCache.set(`client\0${row}`, {
		source: row,
		manifestSource: row,
		code: rowWithFlag,
		importedInterfaceHashes: '',
		importedSymbolClaims: '',
		input,
		result: await transformTsrxModuleWithPrerenderWakeClosure(input, false),
		linkedChildHasBrowserTriggers: false,
		resolvedChildren: [],
		linkedStyleModuleIds: [],
	});
	return state;
}

// The cached link describes the old child; it cannot judge a row that now imports another one.
test('a save that swaps the child a component imports is not judged by the old child', async () => {
	await expect(
		preflightSourceEdit(hookContext(await linkedRow()), row, rowWithPennant),
	).resolves.toBeUndefined();
});

test('a save that does not parse is refused whatever it imports', async () => {
	await expect(
		preflightSourceEdit(
			hookContext(await linkedRow()),
			row,
			rowWithPennant.replace('</li>', ''),
		),
	).rejects.toThrow('MARKLESS_COMPILE_BLOCKED');
});
