import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { createBuilder, type Plugin } from 'vite';
import { transformTsrxModule } from '../src/transform.ts';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

// An @if a prop decides, holding content only running it can produce: the one client build renders it in the browser
// when some caller changes the prop, and adds nothing when none does.

// A whole client build per test, or two: up to 3 s alone, past 5 s under machine load.
vi.setConfig({ testTimeout: 60_000 });

const repoRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
afterEach(async () => {
	await Promise.all(roots.splice(0).map((path) => rm(path, { force: true, recursive: true })));
});

const files = {
	'icon.tsui': `export function Icon({ tone }: { readonly tone: string }) @{
	<i class={tone}>icon</i>
}
`,
	'panel.tsui': `import { Icon } from './icon.tsui';

export function Panel({ open, tone }: { readonly open: boolean; readonly tone: string }) @{
	<section>
		@if (open) {
			<Icon tone={tone} />
		}
	</section>
}
`,
};

const app = (body: string, extra = '') => `import { state } from '@markless/core';
import { Panel } from './panel.tsui';
${extra}
export function App() @{
	let shown = state(false);
	let people = state([{ id: 1, open: false }]);
	<main>
		<button onClick={() => { shown = !shown; people = people.map((person) => ({ ...person, open: !person.open })); }}>flip</button>
		${body}
	</main>
}
`;

const PLACED_ARM = 'marklessPlacedBranchArm(';

async function build(root: string, sources: Readonly<Record<string, string>> = {}, shipped = PLACED_ARM) {
	const directory = await realpath(await mkdtemp(join(tmpdir(), 'markless-prop-decided-build-')));
	roots.push(directory);
	await mkdir(join(directory, 'src'), { recursive: true });
	await writeFile(
		join(directory, 'index.html'),
		'<html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
	);
	await writeFile(
		join(directory, 'src/main.ts'),
		"import { render } from '@markless/core';\nimport { App } from './root.tsui';\nawait render(App, { target: document.querySelector('#app')! });\n",
	);
	for (const [file, source] of Object.entries({ ...files, ...sources, 'root.tsui': root }))
		await writeFile(join(directory, 'src', file), source);
	// Whether each client pass shipped the named code: the flip that renders a prop-decided arm unless a test asks for other.
	const passes: boolean[] = [];
	const watch: Plugin = {
		name: 'client-passes',
		enforce: 'post',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		generateBundle: {
			order: 'post',
			handler(_options, bundle) {
				passes.push(
					Object.values(bundle).some(
						(file) => file.type === 'chunk' && file.code.includes(shipped),
					),
				);
			},
		},
	};
	const builder = await createBuilder({
		configFile: false,
		root: directory,
		logLevel: 'silent',
		plugins: [markless({ executionLog: 'never' }), watch],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false, minify: false },
	});
	await builder.buildApp();
	return passes;
}

test('a caller passing state has the arm rendered in the browser, in one client build', async () => {
	const passes = await build(app('<Panel open={shown} tone="red" />'));
	expect(passes).toEqual([true]);
});

test('a caller handing the prop on from one that passes state does too', async () => {
	const passes = await build(app('<Middle open={shown} />', "import { Middle } from './middle.tsui';"), {
		'middle.tsui': `import { Panel } from './panel.tsui';

export function Middle({ open }: { readonly open: boolean }) @{
	<div><Panel open={open} tone="red" /></div>
}
`,
	});
	expect(passes).toEqual([true]);
});

test('a caller in a keyed row passing state from outside the row does too', async () => {
	const passes = await build(
		app('<ul>@for (const person of people; key person.id) { <li><Panel open={shown} tone="red" /></li> }</ul>'),
	);
	expect(passes).toEqual([true]);
});

test('a caller only a dynamic import reaches does too', async () => {
	const passes = await build(app('<Panel open={true} tone="red" />'), {
		'main.ts':
			"import { render } from '@markless/core';\nimport { App } from './root.tsui';\nimport { more } from './more.ts';\nawait render(App, { target: document.querySelector('#app')! });\nvoid more();\n",
		'more.ts': "export const more = async () => (await import('./late.tsui')).Late;\n",
		'late.tsui': app('<Panel open={shown} tone="green" />').replace('function App', 'function Late'),
	});
	expect(passes).toEqual([true]);
});

test('a caller found only through code that waited for its own callers builds the client again', async () => {
	const passes = await build(
		app('<Panel open={true} tone="red" /><button onClick={() => more()}>more</button>', "import { more } from './more.ts';"),
		{
			'more.ts': "export const more = async () => (await import('./late.tsui')).Late;\n",
			'late.tsui': app('<Panel open={shown} tone="green" />').replace('function App', 'function Late'),
		},
	);
	expect(passes).toEqual([false, true]);
});

test('callers passing only constants build the client once, with nothing of the browser render', async () => {
	const passes = await build(app('<Panel open={true} tone="red" />\n\t\t<Panel open={false} tone="blue" />'));
	expect(passes).toEqual([false]);
});

test.each([
	['the item\'s own field', 'person.open'],
	['a value worked out from it', '!!person.open'],
])('a caller passing its own row item does too: %s', async (_, open) => {
	const passes = await build(
		app(`<ul>@for (const person of people; key person.id) { <li><Panel open={${open}} tone="red" /></li> }</ul>`),
	);
	expect(passes).toEqual([true]);
});

test('content projected into a component of the same file is still refused, as it is under a test over state', async () => {
	const projected = {
		'panel.tsui': `import type { Children } from '@markless/core';

function Frame({ children }: { readonly children?: Children }) @{
	<div>{children}</div>
}

export function Panel({ open }: { readonly open: boolean; readonly tone: string }) @{
	<section>
		@if (open) {
			<Frame><b>inside</b></Frame>
		}
	</section>
}
`,
	};
	await expect(build(app('<Panel open={shown} tone="red" />'), projected)).rejects.toThrow(
		/MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED: .*<Panel>: .*<Frame>/,
	);
});

test('a component none of whose changed props decide an @if compiles to the same client code', async () => {
	const compile = (changingProps?: Readonly<Record<string, ReadonlyArray<string>>>) =>
		transformTsrxModule({
			filename: '/workspace/app/src/panel.tsui',
			source: files['panel.tsui'].replace("import { Icon } from './icon.tsui';", 'function Icon({ tone }) @{ let n = state(0); <i class={tone} onClick={() => n++}>{n}</i> }').replace(/^/, "import { state } from '@markless/core';\n"),
			environment: 'client',
			...(changingProps && { changingProps }),
		});
	const code = async (changingProps?: Readonly<Record<string, ReadonlyArray<string>>>) => {
		const { code, virtualModules } = await compile(changingProps);
		return JSON.stringify([code, virtualModules]);
	};
	const alone = await code();
	expect(await code({ Other: ['open'] })).toBe(alone);
	expect(await code({ Panel: ['tone'] })).toBe(alone);
	expect(await code({ Panel: ['open'] })).not.toBe(alone);
});

const lines = {
	'lines.tsui': `import type { Line } from './line.ts';

function Row({ line }: { readonly line: Line }) @{
	<label><input />@if (line.missing) { <em>required</em> }</label>
}

export function Lines({ lines }: { readonly lines: readonly Line[] }) @{
	<form>@for (const line of lines; key line.id) { <Row line={line} /> }</form>
}
`,
	'line.ts': `export type Line = { readonly id: number; readonly missing: boolean };
export const LINES: readonly Line[] = [{ id: 1, missing: true }];
`,
	'middle.tsui': `import type { Line } from './line.ts';
import { Lines } from './lines.tsui';

export function Middle({ all }: { readonly all: readonly Line[] }) @{
	<div><Lines lines={all} /></div>
}
`,
};
const form = (body: string) => `import { state } from '@markless/core';
${body.startsWith('<Middle') ? "import { Middle } from './middle.tsui'" : "import { Lines } from './lines.tsui'"};
import { LINES } from './line.ts';

export function App() @{
	let lines = state([{ id: 1, missing: true }]);
	<main>
		<button onClick={() => { lines = lines.map((line) => ({ ...line, missing: !line.missing })); }}>flip</button>
		${body}
	</main>
}
`;

test.each([
	['a constant', '<Lines lines={LINES} />', false],
	['a constant through another file', '<Middle all={LINES} />', false],
	['state', '<Lines lines={lines} />', true],
	['state through another file', '<Middle all={lines} />', true],
])('rows that hold a field ship the code that keeps it only when a caller changes the list, in one client build: %s', async (_, body, ships) => {
	expect(await build(form(body), lines, 'marklessRowArmMint(')).toEqual([ships]);
});
