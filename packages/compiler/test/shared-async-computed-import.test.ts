import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// An async computed() inside shared() runs on another file's page from a copy that brings its file's imports.

const helper = `export async function loadAccountName() { return 'Ada'; }\n`;

const account = (body = 'const name = computed(async () => loadAccountName());') => `import { computed, shared } from '@markless/core';
import { loadAccountName } from './load-account.ts';
export const accountState = shared(() => {
	${body}
	return { name };
});
`;

const page = (read: string) => `import { accountState } from './account.tsrx';
export default function Home() @{
	const account = accountState();
	<main>
		@try {
			<p>{${read}}</p>
		} @pending {
			<p>loading</p>
		} @catch (error) {
			<p>{String(error)}</p>
		}
	</main>
}
`;

const errors = (result: Parameters<typeof collectTsrxModuleDiagnostics>[0]) =>
	collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');

async function compilePage(read: string, accountSource = account()) {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/load-account.ts', source: helper, importSource: './load-account.ts' },
		{ filename: 'src/account.tsrx', source: accountSource, importSource: './account.tsrx' },
		{ filename: 'src/page.tsrx', source: page(read) },
	]);
	return results.at(-1)!;
}

const runner = (compiled: Awaited<ReturnType<typeof compilePage>>) =>
	compiled.symbolModules.modules.find((item) => item.kind === 'async-computed-runner')?.source ?? '';

test('a @try reading the async value directly settles on its runner, which carries the import', async () => {
	const compiled = await compilePage('account.name');
	expect(errors(compiled)).toEqual([]);
	expect(runner(compiled)).toContain('import { loadAccountName } from "./load-account.ts";');
	expect(compiled.publicRenderModule.ssrModuleSource).toContain(
		'import { loadAccountName } from "./load-account.ts";',
	);
});

test('a @try reading it inside an expression reads its value, on the server too', async () => {
	const compiled = await compilePage("account.name || 'Sign in'");
	expect(errors(compiled)).toEqual([]);
	expect(runner(compiled)).toContain('import { loadAccountName } from "./load-account.ts";');
	const ssr = compiled.publicRenderModule.ssrModuleSource ?? '';
	expect(ssr).toContain(
		'const account={"name":read("shared:src/account.tsrx#accountState/computed:name",["value"])}',
	);
});

test('the same definition read in its own file compiles', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/account.tsrx',
		source: `${account()}
export default function Home() @{
	const account = accountState();
	<main>
		@try {
			<p>{account.name}</p>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
		symbols: [],
	});
	expect(errors(compiled)).toEqual([]);
});

test('a copy naming a helper declared inside the shared() callback is refused at build time', async () => {
	const compiled = await compilePage(
		'account.name',
		account(`const shout = (text: string) => text.toUpperCase();
	const name = computed(async () => shout(await loadAccountName()));`),
	);
	const refusals = errors(compiled).filter(
		(item) => item.code === 'MARKLESS_SHARED_COMPUTED_CROSS_MODULE',
	);
	expect(refusals.length).toBeGreaterThan(0);
	expect(refusals.map((item) => item.message).join('\n')).toContain('"shout"');
});

test('an async computed that reads its own factory state still carries only the import', async () => {
	const compiled = await compilePage(
		'account.name',
		`import { computed, shared, state } from '@markless/core';
import { loadAccountName } from './load-account.ts';
export const accountState = shared(() => {
	const s = state({ id: 'a1' });
	const name = computed(async () => (await loadAccountName()) + s.id);
	return { ...s, name };
});
`,
	);
	expect(errors(compiled)).toEqual([]);
	expect(runner(compiled)).toContain('import { loadAccountName } from "./load-account.ts";');
	expect(compiled.publicRenderModule.ssrModuleSource).toContain(
		'import { loadAccountName } from "./load-account.ts";',
	);
});

test('a @try reading the definition directly by name settles on the same runner', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/load-account.ts', source: helper, importSource: './load-account.ts' },
		{ filename: 'src/account.tsrx', source: account(), importSource: './account.tsrx' },
		{
			filename: 'src/page.tsrx',
			source: `import { accountState } from './account.tsrx';
export default function Home() @{
	<main>
		@try {
			<p>{accountState.name}</p>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
		},
	]);
	const compiled = results.at(-1)!;
	expect(errors(compiled)).toEqual([]);
	expect(runner(compiled)).toContain('import { loadAccountName } from "./load-account.ts";');
});

test("a carried helper's import travels even when the page imports it for something else", async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/load-account.ts', source: helper, importSource: './load-account.ts' },
		{
			filename: 'src/account.tsrx',
			source: `import { computed, shared } from '@markless/core';
import { loadAccountName } from './load-account.ts';
const fetchName = () => loadAccountName();
export const accountState = shared(() => {
	const name = computed(async () => fetchName());
	return { name };
});
`,
			importSource: './account.tsrx',
		},
		{
			filename: 'src/page.tsrx',
			source: `import { accountState } from './account.tsrx';
import { loadAccountName } from './load-account.ts';
export default function Home() @{
	const account = accountState();
	<main>
		<button onClick={() => { void loadAccountName(); }}>load</button>
		@try {
			<p>{account.name}</p>
		} @pending {
			<p>loading</p>
		}
	</main>
}
`,
		},
	]);
	const compiled = results.at(-1)!;
	expect(errors(compiled)).toEqual([]);
	expect(runner(compiled)).toContain('import { loadAccountName } from "./load-account.ts";');
	expect(runner(compiled)).toContain('const fetchName = () => loadAccountName();');
});
