import { expect, test } from 'vitest';
import { createMarklessDevGraph } from '../src/dev.ts';
import { preflightSourceEdit } from '../src/dev-invalidation.ts';
import type { MarklessHookContext } from '../src/hooks/hook-context.ts';
import { createPluginState } from '../src/plugin-state.ts';
import {
	preflightTsrxModuleDiagnostics,
	transformTsrxModuleWithPrerenderWakeClosure,
} from '../src/transform.ts';
import type { TransformTsrxModuleInput } from '../src/types.ts';

const helperSource = '/workspace/app/src/chat.tsrx';
const source = '/workspace/app/src/Composer.tsrx';

const helper = `import { shared, state } from '@markless/core';
export const chat = shared(() => {
	const box = state({ sent: 0 });
	return { ...box, send() { box.sent = box.sent + 1; } };
});`;

const composer = (keyHandler: string) => `import { state } from '@markless/core';
import { chat } from './chat.tsrx';
export function Composer() @{
	const box = chat();
	let draft = state('');
	<form onSubmit={(event) => { event.preventDefault(); box.send(); }}>
		<textarea value={draft} onInput={(event) => (draft = event.currentTarget.value)}${keyHandler} />
		<button type="submit">{box.sent}</button>
	</form>
}`;
const withKeyHandler = composer(
	" onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.form?.requestSubmit(); }}",
);
const withoutKeyHandler = composer('');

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

async function linkedState() {
	const state = createPluginState();
	const chat = await transformTsrxModuleWithPrerenderWakeClosure(
		{ filename: helperSource, source: helper, environment: 'client' },
		false,
	);
	const input: TransformTsrxModuleInput = {
		filename: source,
		source: withKeyHandler,
		environment: 'client',
		importedModuleInterfaces: { './chat.tsrx': chat.moduleGraphInterface },
	};
	state.linkedTransformCache.set(`client\0${source}`, {
		source,
		manifestSource: source,
		code: withKeyHandler,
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

test('an edit to a component calling an imported shared helper is checked against that helper module', async () => {
	// Alone, the compile cannot tell the call is a shared helper and refuses it.
	await expect(
		preflightTsrxModuleDiagnostics({ filename: source, source: withoutKeyHandler }),
	).rejects.toThrow('MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED');

	await expect(
		preflightSourceEdit(hookContext(await linkedState()), source, withoutKeyHandler),
	).resolves.toBeUndefined();
});

test('an edit that breaks the component is still refused with the linked facts', async () => {
	await expect(
		preflightSourceEdit(
			hookContext(await linkedState()),
			source,
			withoutKeyHandler.replace('</form>', ''),
		),
	).rejects.toThrow('MARKLESS_COMPILE_BLOCKED');
});

test('a source no compile has linked yet is checked alone', async () => {
	await expect(
		preflightSourceEdit(hookContext(createPluginState()), source, withoutKeyHandler),
	).rejects.toThrow('MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED');
});
