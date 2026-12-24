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
	for (const top of [
		"import { register } from './setup.ts';\nregister('a');",
		"import { limits } from './setup.ts';\nlimits.max = 5;",
		"console.log('hello');",
		"if (typeof window !== 'undefined') { window.name = 'x'; }",
	])
		expect(await refusals(top)).toEqual([
			expect.stringMatching(/^MARKLESS_TOP_LEVEL_EFFECT_UNSUPPORTED This statement stands outside every component/),
		]);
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
});
