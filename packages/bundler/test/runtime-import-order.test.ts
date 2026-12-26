import { rolldown } from 'rolldown';
import { expect, test } from 'vitest';
import webPackage from '../../web/package.json' with { type: 'json' };
import { marklessRuntimeSpecifierId } from '../src/build/delegate-loader.ts';
import type { MarklessHookContext } from '../src/hooks/hook-context.ts';
import { resolveIdHook } from '../src/hooks/resolve-load.ts';

const SPECIFIER = '@markless/web/fns/container-region';
const FILE = marklessRuntimeSpecifierId(SPECIFIER)!;
const hookContext = { state: { importedChildSources: new Set() } } as unknown as MarklessHookContext;

// A compiled page imports a runtime file by its package name, the runtime by its path; the slower importer asks second.
const MODULES: Record<string, string> = {
	entry: "import 'by-name'; import 'by-path';",
	'by-name': `import { CONTAINER_ATTRIBUTE } from '${SPECIFIER}'; console.log('name');`,
	'by-path': `import { CONTAINER_ATTRIBUTE } from '${FILE}'; console.log('path');`,
};

async function build(slow: string) {
	let loaded!: () => void;
	const fileLoaded = new Promise<void>((done) => (loaded = done));
	const bundle = await rolldown({
		input: 'entry',
		plugins: [
			{
				name: 'app',
				async resolveId(source, importer) {
					if (MODULES[source]) return source;
					return source === SPECIFIER ? resolveIdHook(hookContext, this, source, importer) : null;
				},
				async load(id) {
					if (id === slow) await fileLoaded;
					return MODULES[id];
				},
				moduleParsed({ id }) {
					if (id === FILE) loaded();
				},
				// As the execution log does: a statement that runs with the module.
				transform: (code, id) => (id === FILE ? `globalThis.ran?.add('region');\n${code}` : null),
			},
		],
	});
	const { output } = await bundle.generate({ strictExecutionOrder: true });
	await bundle.close();
	return output[0].code;
}

test('a build is the same whichever importer of a runtime file is first', async () => {
	expect(await build('by-name')).toBe(await build('by-path'));
});

test('a runtime import carries the flag its package declares', async () => {
	expect(await resolveIdHook(hookContext, {} as never, SPECIFIER, 'entry')).toEqual({
		id: FILE,
		moduleSideEffects: webPackage.sideEffects,
	});
});
