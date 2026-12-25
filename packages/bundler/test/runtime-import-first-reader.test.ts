import { readFile } from 'node:fs/promises';
import { rolldown } from 'rolldown';
import { expect, test } from 'vitest';
import { marklessRuntimeSpecifierId } from '../src/build/delegate-loader.ts';
import type { MarklessHookContext } from '../src/hooks/hook-context.ts';
import { resolveIdHook } from '../src/hooks/resolve-load.ts';

const SPECIFIER = '@markless/web/fns/container-region';
const file = marklessRuntimeSpecifierId(SPECIFIER)!;
const hookContext = { state: { importedChildSources: new Set() } } as unknown as MarklessHookContext;

// `named` asks by the package name, `beside` as the package's own files do; `beside` needs nothing from it once built.
const SOURCES: Record<string, string> = {
	entry: `import { attribute } from 'named'; import { wake } from 'beside'; console.log(attribute(), wake());`,
	named: `import { CONTAINER_ATTRIBUTE } from '${SPECIFIER}'; export const attribute = () => CONTAINER_ATTRIBUTE;`,
	beside: `import { RESUME_MODULE_ATTRIBUTE } from './container-region.ts'; globalThis.woken = 1;
export const wake = () => 1; export const unused = () => RESUME_MODULE_ATTRIBUTE;`,
};

async function buildWith(late: string): Promise<string> {
	const build = await rolldown({
		input: 'entry',
		plugins: [
			{
				name: 'sources',
				async resolveId(source, importer) {
					if (source in SOURCES) return source;
					if (source === './container-region.ts' && importer === 'beside')
						return await this.resolve(file, undefined, { skipSelf: true });
					return source === SPECIFIER ? await resolveIdHook(hookContext, this as never, source, importer) : null;
				},
				async load(id) {
					if (id === late) await new Promise((done) => setTimeout(done, 50));
					// The start line a build with the execution log on adds to every module.
					if (id === file) return `globalThis.started?.add('region');\n${await readFile(file, 'utf8')}`;
					return SOURCES[id] ?? null;
				},
			},
		],
	});
	const { output } = await build.generate({ format: 'es', strictExecutionOrder: true });
	await build.close();
	return output.map((chunk) => ('code' in chunk ? chunk.code : '')).join('\n');
}

test('a runtime module builds the same whichever of its readers is read first', async () => {
	expect(await buildWith('named')).toBe(await buildWith('beside'));
});

test('the package a runtime import resolves into declares no side effects', async () => {
	const manifest = await readFile(new URL('../../web/package.json', import.meta.url), 'utf8');
	expect(JSON.parse(manifest).sideEffects).toBe(false);
});
