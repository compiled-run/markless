import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IconifyJSON } from '@iconify/types';

const iconsDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../src/icons');
const collectionDirectory = resolve(
	dirname(createRequire(import.meta.url).resolve('@iconify/json/package.json')),
	'json',
);
const prefixes = readdirSync(collectionDirectory)
	.filter((file) => file.endsWith('.json'))
	.map((file) => file.slice(0, -'.json'.length))
	.sort();

// The props type stays structural: these declarations are read by plain .ts consumers too,
// where the type service's global namespace does not exist.
const propsDeclaration = [
	'export type IconProps = {',
	'\treadonly title?: string;',
	'\treadonly description?: string;',
	'\treadonly [attribute: string]: unknown;',
	'};',
	'export type Icon = (props: IconProps) => unknown;',
];
const declarations = [...propsDeclaration, 'export declare function packs(): readonly string[];'];
const runtime = [
	'const missingPlugin = (pack) => new Proxy({}, {',
	"\tget(_target, property) { throw new Error(`@markless/ui: <${pack}.${String(property)} /> reached runtime. Add ui() from '@markless/ui/vite' before markless() in vite.config.`); },",
	'});',
	'',
];

for (const prefix of prefixes) {
	const collection = JSON.parse(readFileSync(resolve(collectionDirectory, `${prefix}.json`), 'utf8')) as IconifyJSON;
	const pack = normalizePack(prefix);
	if (!pack || /^\d/.test(pack)) continue;
	const properties = [...new Set([...Object.keys(collection.icons), ...Object.keys(collection.aliases ?? {})].map(normalizeIcon))].sort();
	declarations.push(`export declare const ${pack}: {`);
	for (const property of properties) declarations.push(`\treadonly ${property}: Icon;`);
	declarations.push('};');
	runtime.push(`export const ${pack} = missingPlugin(${JSON.stringify(pack)});`);
}

runtime.push('', `const installedPacks = ${JSON.stringify(prefixes.map(normalizePack).filter((name) => name && !/^\d/.test(name)).sort())};`);
runtime.push('export function packs() { return installedPacks; }', '');
// packs.js carries no types; TypeScript reads packs.d.ts for `./packs.js`, so each icon name type-checks.
writeFileSync(resolve(iconsDirectory, 'packs.d.ts'), `${declarations.join('\n')}\n`);
writeFileSync(resolve(iconsDirectory, 'packs.js'), `${runtime.join('\n')}\n`);
const prefixLines = prefixes.map((prefix) => `\t'${prefix}',`);
writeFileSync(
	resolve(iconsDirectory, 'pack-prefixes.ts'),
	[
		'// Written by scripts/generate-icon-types.ts: every pack in @iconify/json.',
		'export const PACK_PREFIXES: readonly string[] = [',
		...prefixLines,
		'];',
		'',
	].join('\n'),
);

function normalizePack(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeIcon(value: string): string {
	const name = value.toLowerCase().replace(/-/g, '');
	return /^\d/.test(name) ? `icon${name}` : name;
}
