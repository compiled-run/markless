import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'pathe';
import { build as viteBuild } from 'vite';
import { expect, test, vi } from 'vitest';
import { marklessClient } from '../src/rolldown.ts';

// A whole client build per test: about 2 s alone, past 5 s under machine load.
vi.setConfig({ testTimeout: 30_000 });

const root = resolve(import.meta.dirname, '..');

const panel = `
import { state } from '@markless/core';

function Counter() @{
	let count = state(0);
	<button type="button" onClick={() => count++}>{count}</button>
}

export function Panel({ open }) @{
	<section>
		@if (open) {
			<Counter />
		}
	</section>
}
`;

async function buildPage(name: string, files: Readonly<Record<string, string>>) {
	const directory = await mkdtemp(resolve(root, `.prop-decided-${name}-`));
	try {
		for (const [file, source] of Object.entries({ 'panel.tsrx': panel, ...files }))
			await writeFile(resolve(directory, file), source);
		await viteBuild({
			configFile: false,
			root,
			logLevel: 'silent',
			plugins: [marklessClient({ executionLog: 'never', rootDir: root })],
			build: {
				write: false,
				target: 'es2022',
				rolldownOptions: {
					input: resolve(directory, 'page.tsrx'),
					preserveEntrySignatures: 'exports-only',
				},
			},
		});
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

test('an @if decided by a prop builds when every caller passes a value that never changes', async () => {
	await expect(
		buildPage('fixed', {
			'page.tsrx': `
import { Panel } from './panel.tsrx';

export default function Page() @{
	<main>
		<Panel open={true} />
		<Panel />
	</main>
}
`,
		}),
	).resolves.toBeUndefined();
});

test('the build fails when a caller passes state to the prop that decides the @if', async () => {
	await expect(
		buildPage('changing', {
			'page.tsrx': `
import { state } from '@markless/core';
import { Panel } from './panel.tsrx';

export default function Page() @{
	let shown = state(false);
	<main>
		<button type="button" onClick={() => (shown = !shown)}>toggle</button>
		<Panel open={shown} />
	</main>
}
`,
		}),
	).rejects.toThrow(
		/MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED: .*panel\.tsrx:\d+:\d+: <Panel>: .*Its test reads the prop `open`, and <Page> in .*page\.tsrx passes it `shown`, which changes\./,
	);
});

test.fails('the refusal first offers keeping the state beside the @if, and hidden last with its cost', async () => {
	await expect(
		buildPage('advice', {
			'page.tsrx': `
import { state } from '@markless/core';
import { Panel } from './panel.tsrx';

export default function Page() @{
	let shown = state(false);
	<main>
		<button type="button" onClick={() => (shown = !shown)}>toggle</button>
		<Panel open={shown} />
	</main>
}
`,
		}),
	).rejects.toThrow(
		/Keep that state in <Panel>, which holds the @if, instead of passing it as `open`.* Or pass `open` a value that does not change\. As a last resort, .*`hidden`.*hidden content stays in the page\./,
	);
});

const kept = (own: string, shown: string) => `
import { state } from '@markless/core';
${own}
export default function Page() @{
	let open = state(false);
	<main>
		<button type="button" onClick={() => (open = !open)}>toggle</button>
		${shown}
	</main>
}
`;
const frame = 'function Frame({ children }) @{ <section>{children}</section> }';
const framed = '@if (open) { <Frame><b>text</b></Frame> }';

test.each([
	['state beside the @if', 'function Counter() @{ let count = state(0); <button onClick={() => count++}>{count}</button> }', '@if (open) { <Counter /> }'],
	['a component with children imported from its own file', "import { Frame } from './frame.tsrx';", framed],
	['a component with children hidden instead', frame, '<div hidden={!open}><Frame><b>text</b></Frame></div>'],
])('what the refusal offers builds: %s', async (_, own, shown) => {
	await expect(
		buildPage('offered', { 'frame.tsrx': `export ${frame}`, 'page.tsrx': kept(own, shown) }),
	).resolves.toBeUndefined();
});

test('a component with children declared beside the @if is the shape that needs its own file', async () => {
	await expect(buildPage('same-file', { 'page.tsrx': kept(frame, framed) })).rejects.toThrow(
		'<Frame> has to run to produce its content',
	);
});

test('the build follows a prop handed through another component to the caller that passes state', async () => {
	await expect(
		buildPage('forwarded', {
			'middle.tsrx': `
import { Panel } from './panel.tsrx';

export function Middle({ open }) @{
	<div>
		<Panel open={open} />
	</div>
}
`,
			'page.tsrx': `
import { state } from '@markless/core';
import { Middle } from './middle.tsrx';

export default function Page() @{
	let shown = state(false);
	<main>
		<button type="button" onClick={() => (shown = !shown)}>toggle</button>
		<Middle open={shown} />
	</main>
}
`,
		}),
	).rejects.toThrow(
		/<Middle> in .*middle\.tsrx hands it its own prop `open`; <Page> in .*page\.tsrx passes it `shown`, which changes\./,
	);
});
