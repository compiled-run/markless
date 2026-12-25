import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../compiler/src/index.ts';
import { transformTsrxModule } from '../src/transform.ts';

// The code that draws an @if, @switch or @try reaches a build only through this line.
const INSTALL = 'installMarklessArmCode();';

const page = (body: string, head = '') =>
	`import { computed, state } from '@markless/core';\n${head}export default function Page() @{ let open = state(true); let list = state([{ id: 1 }]); ${body} }`;

async function client(source: string, importedModuleInterfaces = {}) {
	const filename = '/app/src/page.tsrx';
	const { code } = await transformTsrxModule({ filename, source, environment: 'client', importedModuleInterfaces });
	const { moduleGraphInterface } = await compileTsrxModule({ filename, source, symbols: [] });
	return { installs: code.includes(INSTALL), facts: moduleGraphInterface };
}

test.each([
	['@if', `<main><button onClick={() => (open = !open)}>t</button>@if (open) { <p>on</p> }</main>`],
	['@switch', `<main><button onClick={() => (open = !open)}>t</button>@switch (open) { @case true: { <p>on</p> } @default: { <p>off</p> } }</main>`],
	['@try', `const name = computed(async () => 'Ada'); <main>@try { <p>{name}</p> } @pending { <p>wait</p> }</main>`],
	['an @if in a list row', `<ul>@for (const row of list; key row.id) { <li>@if (open) { <b>on</b> }</li> }</ul>`],
])('a module with %s names the code that draws arms', async (_shape, body) => {
	expect((await client(page(body))).installs).toBe(true);
});

test('a module without one does not, whatever else it has', async () => {
	const { installs, facts } = await client(
		page(`<main><button onClick={() => (open = !open)}>{open ? 'on' : 'off'}</button><ul>@for (const row of list; key row.id) { <li>{row.id}</li> }</ul></main>`),
	);
	expect(installs).toBe(false);
	expect(facts.arms).toBeUndefined();
});

test('a module that renders a component of another file with one does', async () => {
	const child = await client(
		`import { state } from '@markless/core';\nexport default function Panel() @{ let open = state(true); <p onClick={() => (open = !open)}>@if (open) { <b>on</b> }</p> }`,
	);
	expect(child.facts.arms).toBe(true);
	const parent = page(`<main><Panel /></main>`, `import Panel from './panel.tsrx';\n`);
	expect((await client(parent, { './panel.tsrx': child.facts })).installs).toBe(true);
});
