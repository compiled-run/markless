import { existsSync, readFileSync, statSync } from 'node:fs';
import {
	analyzeModuleCallReach,
	linkCallReach,
	type CallReachResult,
	type ModuleCallReach,
} from '@markless/compiler';
import type { LinkResolveContext } from '../link-driver.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
const analyzed = new Map<string, { readonly source: string; readonly reach: ModuleCallReach }>();
// One build resolves each import once, however many calls ask.
const resolutions = new WeakMap<LinkResolveContext, Map<string, Promise<string | null>>>();
// A file a module imports that is not script (a stylesheet, an image, a text file): importing it runs no code.
const FILE_MODULE: ModuleCallReach = {
	units: [
		{
			kind: 'module',
			name: '(file)',
			offset: 0,
			hostReads: [],
			engineMath: 0,
			uses: [],
			members: [],
			moduleWrites: [],
			unfollowable: [],
		},
	],
	imports: [],
	exports: { default: { unit: 0 } },
	starExports: [],
	members: [],
};

/** One module's call-reach facts, read once per source text. */
export function moduleCallReachOf(filename: string): ModuleCallReach | undefined {
	if (!existsSync(filename) || !statSync(filename).isFile()) return undefined;
	if (!TSRX_SOURCE_FILE.test(filename) && !SCRIPT_FILE.test(filename)) return FILE_MODULE;
	const source = readFileSync(filename, 'utf8');
	const cached = analyzed.get(filename);
	if (cached?.source === source) return cached.reach;
	const reach = analyzeModuleCallReach({ filename, source });
	analyzed.set(filename, { source, reach });
	return reach;
}

/**
 * The call reach of one export, read through the build's own resolver, dependency packages included. Runs only when
 * a caller asks: no module is read for it otherwise.
 */
export async function callReachOf(
	context: LinkResolveContext,
	moduleId: string,
	exportName: string,
): Promise<CallReachResult> {
	const facts = new Map<string, ModuleCallReach | undefined>();
	const resolved = new Map<string, string | null>();
	let shared = resolutions.get(context);
	if (!shared) resolutions.set(context, (shared = new Map()));
	const known = shared;
	const queue = [pathname(moduleId)];
	while (queue.length > 0) {
		const batch = queue.splice(0).filter((id) => !facts.has(id));
		for (const id of batch) facts.set(id, moduleCallReachOf(id));
		await Promise.all(
			batch.flatMap((id) =>
				(facts.get(id)?.imports ?? []).map(async (record) => {
					const key = `${id}\0${record.specifier}`;
					if (resolved.has(key)) return;
					resolved.set(key, null);
					let pending = known.get(key);
					if (!pending) {
						pending = context
							.resolve(record.specifier, id, { skipSelf: true })
							.then((result) => {
								const target =
									typeof result === 'string'
										? result
										: result && !result.external
											? result.id
											: null;
								// A virtual module or a file read through a query (`?raw`, `?url`) is not this file's code: not followed.
								return target &&
									!target.startsWith('\0') &&
									pathname(target) === target
									? target
									: null;
							});
						known.set(key, pending);
					}
					const file = await pending;
					resolved.set(key, file);
					if (file && !facts.has(file)) queue.push(file);
				}),
			),
		);
	}
	return linkCallReach(
		{
			moduleReach: (id) => facts.get(id),
			resolve: (specifier, importer) => resolved.get(`${importer}\0${specifier}`) ?? null,
		},
		pathname(moduleId),
		exportName,
	);
}
