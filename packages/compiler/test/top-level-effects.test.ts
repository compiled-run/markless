import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

async function refusals(top: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsrx',
		symbols: [],
		source: `${top}
export default function Page() @{ <main>page</main> }
`,
	});
	return collectTsrxModuleDiagnostics(compiled)
		.filter((diagnostic) => diagnostic.severity === 'error')
		.map((diagnostic) => `${diagnostic.code} ${diagnostic.message}`);
}

test('a top-level statement nothing would run stops the build', async () => {
	expect(await refusals("console.log('hello');")).toEqual([
		expect.stringMatching(/^MARKLESS_TOP_LEVEL_EFFECT_UNSUPPORTED This statement stands outside every component and touches nothing/),
	]);
});

test('a top-level statement may only use what the file declares and the language', async () => {
	for (const [top, name] of [
		["import { register } from './setup.ts';\nregister('a');", 'register'],
		["import { limits } from './setup.ts';\nlimits.max = 5;", 'limits'],
		["import { limit } from './setup.ts';\nexport const config: { max?: number } = {};\nconfig.max = limit;", 'limit'],
		["import { limit } from './setup.ts';\nconst max = limit;\nexport const config: { max?: number } = {};\nconfig.max = max;", 'limit'],
		["const config: { load?: unknown } = {};\nconfig.load = import('./setup.ts');", 'import()'],
		["const config: { mode?: string } = {};\nconfig.mode = import.meta.env.MODE;", 'import.meta'],
		["const config: { mode?: string } = {};\nconfig.mode = process.env.MODE;", 'process'],
		["if (typeof window !== 'undefined') { window.name = 'x'; }", 'window'],
		["const onKey = () => {};\ndocument.addEventListener('keydown', onKey);", 'document'],
		["const onKey = () => {};\nif (typeof document !== 'undefined') document.addEventListener('keydown', onKey);", 'document'],
		["let total = 0;\nsetInterval(() => { total++; }, 1000);", 'setInterval'],
		["let total = 0;\nfunction start() { setInterval(() => { total++; }, 1000); }\nstart();", 'setInterval'],
		["Page.displayName = 'x';", 'Page'],
		["export function CardTitle() @{ <b>t</b> }\nexport function Card() @{ <p>c</p> }\nCard.Title = CardTitle;", 'Card'],
		["const Card = () => @{ <p>c</p> };\nfunction name() { Card.displayName = 'x'; }\nname();", 'Card'],
	] as const)
		expect(await refusals(top), top).toEqual([
			expect.stringContaining(
				`MARKLESS_TOP_LEVEL_EFFECT_UNSUPPORTED This statement stands outside every component and uses \`${name}\`,`,
			),
		]);
});

test('a top-level statement that uses a shared() name stops the build', async () => {
	const shared = "import { shared, state } from '@markless/core';\nconst cart = shared(() => { let n = state(0); return { n }; });\n";
	for (const use of ["cart.label = 'x';", "function label() { cart.label = 'x'; }\nlabel();"])
		expect(await refusals(shared + use), use).toEqual([
			expect.stringMatching(/^MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT /),
		]);
});

test('a refused top-level statement is in no emitted module', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsrx',
		symbols: [],
		source: `import { limit } from './setup.ts';
export const config: { max?: number } = {};
config.max = limit;
export default function Page() @{ <button onClick={() => { config.max; }}>page</button> }
`,
	});
	const emitted = [
		compiled.publicRenderModule.ssrModuleSource,
		JSON.stringify(compiled.publicRenderModule.plainExports),
		JSON.stringify(compiled.symbolModules),
	].join('\n');
	expect(emitted).not.toContain('config.max = limit');
});

test('an import that takes nothing runs on the server, and the build says the browser does not run it', async () => {
	const page = (top: string) => compileTsrxModule({
		filename: 'src/page.tsrx',
		symbols: [],
		source: `${top}\nexport default function Page() @{ <main>page</main> }\n`,
	});
	const compiled = await page("import './setup.ts';");
	expect(collectTsrxModuleDiagnostics(compiled).map(({ code, severity }) => [code, severity])).toEqual([
		['MARKLESS_TOP_LEVEL_EFFECT_UNSUPPORTED', 'warning'],
	]);
	expect(compiled.publicRenderModule.ssrModuleSource).toMatch(/^import "\.\/setup\.ts";$/m);
	const plain = await page("import './page.css';\nimport type { Row } from './rows.ts';");
	expect(collectTsrxModuleDiagnostics(plain)).toEqual([]);
	expect(plain.publicRenderModule.ssrModuleSource).not.toMatch(/page\.css|rows\.ts/);
});

test('a top-level statement that touches a name of the file is kept, and a directive is not one', async () => {
	expect(
		await refusals("'use strict';\nconst seen = new Map<string, number>();\nseen.set('a', 1);"),
	).toEqual([]);
	expect(
		await refusals("const names = ['a'];\nfor (const name of ['b', 'c']) names.push(name.toUpperCase());\nObject.freeze(names);\nconsole.log(names);"),
	).toEqual([]);
});
