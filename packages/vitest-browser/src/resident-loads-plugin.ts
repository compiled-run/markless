import type { Plugin } from 'vite';
import { mayContainDynamicImport, readChunkDynamicImports } from '../../bundler/src/build/chunk-ast.ts';
import { PACK_RESIDENT } from '../../web/src/fns/resident-load.ts';

const LOADER_ID = 'virtual:markless-vitest-resident-load';

/** An `import()` that answers in the caller's task once its module is on the page, as a packed production build's does. */
export const RESIDENT_LOADER_SOURCE = `const arrived = new Map();
export function residentLoad(id, load) {
	if (arrived.has(id)) {
		const module = arrived.get(id);
		return Object.assign(Promise.resolve(module), { ${PACK_RESIDENT}: () => module });
	}
	const loading = load();
	loading.then((module) => arrived.set(id, module), () => {});
	return loading;
}
`;

/** The dev server answers every `import()` a task late, even of a module already on the page; a production build does not. */
export function residentLoads(): Plugin {
	return {
		name: 'markless:vitest-resident-loads',
		enforce: 'post',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		resolveId: (id) => (id === LOADER_ID ? `\0${LOADER_ID}` : undefined),
		load: (id) => (id === `\0${LOADER_ID}` ? RESIDENT_LOADER_SOURCE : undefined),
		async transform(code, id) {
			if (!mayContainDynamicImport(code)) return null;
			const rewritten = await rewriteLoads(code, async (specifier) => (await this.resolve(specifier, id))?.id);
			return rewritten === code ? null : { code: rewritten, map: null };
		},
	};
}

export async function rewriteLoads(
	code: string,
	resolve: (specifier: string) => Promise<string | undefined>,
): Promise<string> {
	const loads = (readChunkDynamicImports('module.js', code) ?? []).filter((load) => load.plain);
	const pieces: string[] = [];
	let end = 0;
	for (const load of [...loads].sort((left, right) => left.start - right.start)) {
		const module = load.specifier === undefined ? undefined : await resolve(load.specifier);
		if (module === undefined) continue;
		pieces.push(
			code.slice(end, load.start),
			`__marklessResidentLoad(${JSON.stringify(module)}, () => ${code.slice(load.start, load.end)})`,
		);
		end = load.end;
	}
	if (end === 0) return code;
	// Last, so every line of the module keeps its number.
	return `${pieces.join('')}${code.slice(end)}\nimport { residentLoad as __marklessResidentLoad } from ${JSON.stringify(LOADER_ID)};\n`;
}
