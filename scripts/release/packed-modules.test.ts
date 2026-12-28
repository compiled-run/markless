// Inside this repo the runtime is source files; an app installs what `vp pack` makes of them. The bundler leaves out
// runtime parts by module name, so the packed files must still say which modules they hold.
import { resolve } from 'node:path';
import { rolldown, type OutputChunk } from 'rolldown';
import { beforeAll, expect, test } from 'vitest';
import { RUNTIME_CAPABILITY_MODULE_IDS } from '@markless/compiler';
import rootConfig from '../../vite.config.ts';

const web = [rootConfig.pack ?? []].flat().find((pack) => pack.name === '@markless/web')!;
let chunks: OutputChunk[];
let table: Record<string, string[]>;

beforeAll(async () => {
	const build = await rolldown({
		input: web.entry as Record<string, string>,
		cwd: web.cwd!,
		// No types are built here, so the plugin that adds them has nothing to add.
		plugins: [web.plugins]
			.flat(3)
			.filter(
				(plugin) => !(plugin && 'name' in plugin && plugin.name === 'markless:entry-types'),
			),
		external: [/^@markless\/(?:runtime|serializer)/],
		platform: 'neutral',
	});
	const { output } = await build.generate({ format: 'esm', chunkFileNames: '[name]-[hash].js' });
	await build.close();
	chunks = output.filter((file): file is OutputChunk => file.type === 'chunk');
	const code = chunks.find((chunk) => chunk.fileName === 'packed-modules.js')!.code;
	table = (await import(`data:text/javascript,${encodeURIComponent(code)}`)).PACKED_MODULES;
});

test('the packed table names the source modules of every file', () => {
	const src = resolve(web.cwd!, 'src');
	for (const chunk of chunks) {
		const held = Object.entries(chunk.modules)
			.filter(([id, module]) => id.startsWith(src) && module.renderedLength > 0)
			.map(([id]) => id.slice(src.length + 1, -'.ts'.length));
		if (held.length > 0) expect(table[chunk.fileName], chunk.fileName).toEqual(held);
	}
});

test('a file with no code of its own is named after the module it stands for', () => {
	expect(table['resume.js']).toEqual(['payload-full']);
	// A module that only re-exports has no code either: what it passes on decides whether an app needs it.
	expect(table['inline/sync-policy-core-lazy.js']).toEqual(['inline/sync-policy-core']);
});

test('every runtime part an app can go without has a packed file of its own', () => {
	const alone = new Set(
		Object.values(table)
			.filter((held) => held.length === 1)
			.flat(),
	);
	const parts = RUNTIME_CAPABILITY_MODULE_IDS.map((id) => id.replace(/^web\//, ''));
	// No runtime module imports `resume-async-boundaries`, so nothing is packed for it.
	expect(parts.filter((part) => !alone.has(part))).toEqual(['resume-async-boundaries']);
});

test('no file carries a copy of a file the serializer publishes', () => {
	const published = [rootConfig.pack ?? []]
		.flat()
		.find((pack) => pack.name === '@markless/serializer')!;
	const own = new Set(
		Object.values(published.entry as Record<string, string>).map((file) =>
			resolve(published.cwd!, file),
		),
	);
	const copied = chunks
		.flatMap((chunk) => Object.keys(chunk.modules))
		.filter((id) => own.has(id));
	expect(copied).toEqual([]);
});
