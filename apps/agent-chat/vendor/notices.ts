// Writes THIRD-PARTY-NOTICES.md for every npm package the browser bundle of lib/t3-client.ts reaches.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url));
const app = dirname(here);
const entry = join(app, 'lib/t3-client.ts');

function packageRoot(id: string): string | undefined {
	const marker = '/node_modules/';
	const at = id.lastIndexOf(marker);
	if (at === -1) return undefined;
	const rest = id.slice(at + marker.length).split('/');
	const depth = rest[0]!.startsWith('@') ? 2 : 1;
	return id.slice(0, at + marker.length) + rest.slice(0, depth).join('/');
}

const roots = new Set<string>();
const bundle = await rolldown({
	input: entry,
	platform: 'browser',
	logLevel: 'silent',
	plugins: [
		{
			name: 'collect-packages',
			buildEnd() {
				for (const id of this.getModuleIds()) {
					const root = packageRoot(id);
					if (root !== undefined) roots.add(root);
				}
			},
		},
	],
});
await bundle.generate({ format: 'esm' });
await bundle.close();

type PackageJson = { name: string; version: string; license?: string; author?: string | { name?: string } };
const sections: string[] = [];
for (const root of [...roots].sort()) {
	const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as PackageJson;
	const licenseFile = readdirSync(root).find((name) => /^(licen[cs]e|copying)(\.|$)/i.test(name));
	const text = licenseFile ? readFileSync(join(root, licenseFile), 'utf8').trim() : `License: ${manifest.license ?? 'not stated'} (the package ships no licence file).`;
	sections.push(`## ${manifest.name} ${manifest.version}\n\nLicense: ${manifest.license ?? 'not stated'}\n\n\`\`\`text\n${text}\n\`\`\``);
}

const inTree = (path: string) => readFileSync(join(here, 't3code', path), 'utf8').trim();
const embedded = [
	{ name: `Ghostty (libghostty-vt ${inTree('native/libghostty-vt/VERSION').split('\n')[0]})`, use: 'compiled to WebAssembly, draws the terminals', licence: 'native/libghostty-vt/LICENSE' },
	{ name: 'Nerd Fonts, Symbols Nerd Font Mono', use: 'the icon font of the terminals', licence: 'packages/terminal-ghostty/src/fonts/LICENSE' },
].map(({ name, use, licence }) => `## ${name}\n\nLicense: MIT; ${use}\n\n\`\`\`text\n${inTree(licence)}\n\`\`\``);

const header = `# Third-party notices

agent-chat vendors T3 Code's \`contracts\`, \`client-runtime\`, \`shared\` and \`terminal-ghostty\` packages (MIT, see \`t3code/LICENSE\`).
The first two entries come with \`terminal-ghostty\` as files.
The others are the npm dependencies those vendored sources bring into the browser bundle, found by bundling
\`lib/t3-client.ts\` for the browser with rolldown and listing every package a module came from. Regenerate with
\`node vendor/notices.ts\`.
`;
const target = join(here, 'THIRD-PARTY-NOTICES.md');
writeFileSync(target, `${header}\n${[...embedded, ...sections].join('\n\n')}\n`);
console.log(`${roots.size} packages → ${target}${existsSync(target) ? '' : ' (not written)'}`);
