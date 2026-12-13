import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { expect, test } from 'vitest';
import { planCall } from '../src/build-time-setup/call-plan.ts';
import { exportWritersOf } from '../src/hooks/export-writers.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';

// A call reading an exported literal is decided from every use the app's modules make of it: refused, naming the place,
// only where some module may write into it or hand it on.

function app(files: Record<string, string>) {
	const root = mkdtempSync(join(tmpdir(), 'markless-export-writers-'));
	for (const [file, source] of Object.entries(files)) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		writeFileSync(join(root, file), source);
	}
	const context = {
		resolve: async (specifier: string, importer: string) => {
			const file = specifier.startsWith('.')
				? join(dirname(importer), specifier)
				: join(root, 'node_modules', specifier, 'index.js');
			return existsSync(file) ? file : null;
		},
	} as unknown as LinkResolveContext;
	const decide = async (specifier: string, exportName: string, args: unknown[]) => {
		const writers = exportWritersOf(context, root, []);
		const planned = await planCall(
			context,
			join(root, 'page.ts'),
			{ start: 0, end: 1, specifier, exportName, args },
			(path) => path.slice(root.length + 1),
			() => writers,
		);
		return Array.isArray(planned)
			? planned.map((reason) => reason.text.replace(/: the page could.*/, ''))
			: 'planned';
	};
	return { root, decide };
}

const terrain = {
	'rules.ts': `export const WATER = { creek: 22_000, bank: [3, 4], half: (area: number) => Math.min(6, area / 1e4) };\n`,
	'land.ts': `import { WATER } from './rules.ts';
export function creekDepth(area: number) { return WATER.half(area) * (area / WATER.creek) * Math.max(WATER.bank[0], 1); }
`,
	'map.ts': `import { WATER } from './rules.ts';
export function legend() { return \`creeks from \${WATER.creek} m²\`; }
`,
};

test('a literal no module writes into is build-time data; one some module writes into is refused, naming where', async () => {
	expect(await app(terrain).decide('./land.ts', 'creekDepth', [40_000])).toBe('planned');
	const tuned = app({
		...terrain,
		'tune.ts': `import { WATER } from './rules.ts';\nexport function wider() { WATER.bank.push(5); }\n`,
	});
	expect(await tuned.decide('./land.ts', 'creekDepth', [40_000])).toEqual([
		'reads WATER at land.ts@43, which can change after its module loads (tune.ts@62 may write into it)',
	]);
});

test('writes through a re-export chain, an alias, a namespace or a destructured name all count', async () => {
	const prices = {
		'prices.json': JSON.stringify({ items: [{ id: 'tea', cents: 350 }], tax: 0.2 }),
		'tiers.ts': `export const TIERS = { gold: { off: 0.1 }, plain: { off: 0 } };\n`,
		'index.ts': `export * from './tiers.ts';\n`,
		'total.ts': `import prices from './prices.json';
import { TIERS } from './index.ts';
export function total(tier: 'gold' | 'plain') {
	let sum = 0;
	for (const item of prices.items) sum += item.cents;
	return sum * (1 + prices.tax) * (1 - TIERS[tier].off);
}
`,
	};
	expect(await app(prices).decide('./total.ts', 'total', ['gold'])).toBe('planned');
	const cases: Record<string, string> = {
		'sale.ts': `import data from './prices.json';\nconst list = data.items;\nexport function sale() { list.push({ id: 'cake', cents: 500 }); }\n`,
		'promo.ts': `import * as all from './index.ts';\nexport function promo() { const { gold } = all.TIERS; gold.off = 0.5; }\n`,
		'share.ts': `import { TIERS } from './index.ts';\nexport function share(keep: (tiers: object) => void) { keep(TIERS.gold); }\n`,
	};
	for (const [file, source] of Object.entries(cases)) {
		const reasons = await app({ ...prices, [file]: source }).decide('./total.ts', 'total', ['gold']);
		expect(reasons).toHaveLength(1);
		expect(reasons[0]).toContain(`(${file}@`);
	}
});

test('a module that imports by a name the analysis cannot read, or a dependency, may write into anything', async () => {
	const opaque = app({ ...terrain, 'plugins.ts': `export function load(name: string) { return import(name); }\n` });
	expect(await opaque.decide('./land.ts', 'creekDepth', [40_000])).toEqual([
		'reads WATER at land.ts@43, which can change after its module loads (plugins.ts@44 imports modules by a name the analysis cannot read)',
	]);
	const dependency = app({
		'node_modules/tables/index.js': `export const UNITS = { metre: 1, foot: 0.3048 };\n`,
		'convert.ts': `import { UNITS } from 'tables';\nexport function feet(m: number) { return m / UNITS.foot; }\n`,
	});
	expect(await dependency.decide('./convert.ts', 'feet', [3])).toEqual([
		'reads UNITS at convert.ts@39, which can change after its module loads (node_modules/tables/index.js@0 belongs to a dependency, whose other modules are not analysed)',
	]);
});
