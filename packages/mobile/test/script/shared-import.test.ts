import { expect, it } from 'vitest';
import { compileNativeApp } from '../../src/index.ts';

const modules: Record<string, string> = {
	'src/lib/counter.tsrx': `import { shared, state } from '@markless/core';
export const counter = shared(() => {
	const box = state({ count: 0, phase: 'idle' as 'idle' | 'counting' });
	return {
		...box,
		bump() {
			box.count = box.count + 1;
			box.phase = 'counting';
		},
	};
});`,
};

const readModule = (specifier: string, importer: string) => {
	const filename = new URL(specifier, `file:///${importer}`).pathname.slice(1);
	const source = modules[filename];
	return source === undefined ? undefined : { filename, source };
};

const page = (name: string, source: string) => ({
	page: `pages/${name}.tsrx`,
	filename: `src/pages/${name}.tsrx`,
	source,
});

// The page calls the shared() definition itself, as an app's pages call its one store: the phone build reads it as
// the web build does, a shared definition from another module, not a helper whose state it cannot see.
it('builds a page that calls a shared() definition imported from another module', async () => {
	const home = page(
		'index',
		`import { counter } from '../lib/counter.tsrx';
export default function Home() @{
	const tally = counter();
	<main>
		<p>Count {tally.count}</p>
		@if (tally.phase === 'counting') {
			<p>Counting</p>
		}
		<button type="button" onClick={() => tally.bump()}>Bump</button>
	</main>
}`,
	);
	const other = page(
		'other',
		`import { counter as tallyStore } from '../lib/counter.tsrx';
export default function Other() @{
	const store = tallyStore();
	<section>
		<h1>Seen here: {store.count}</h1>
	</section>
}`,
	);
	const { payload, diagnostics } = await compileNativeApp({ pages: [home, other], readModule });
	expect(
		diagnostics
			.filter((diagnostic) => diagnostic.severity === 'error')
			.map((diagnostic) => diagnostic.code),
	).toEqual([]);
	const [homePage, otherPage] = payload!.routes.map((route) => route.page);
	const count = 'app/shared:src/lib/counter.tsrx#counter/state:box.count';
	const phase = 'app/shared:src/lib/counter.tsrx#counter/state:box.phase';
	// One app-wide cell per field, the same on both pages, as the web build's one shared instance.
	expect(homePage!.cells.map((cell) => [cell.id, cell.initial, cell.app])).toEqual([
		[count, 0, true],
		[phase, 'idle', true],
	]);
	expect(otherPage!.cells.map((cell) => cell.id)).toEqual([count, phase]);
	// The method call becomes the method's own writes, run as data on the phone.
	expect(
		homePage!.handlers.map((handler) =>
			handler.ops.map((op) => ('cell' in op ? [op.op, op.cell] : [op.op])),
		),
	).toEqual([
		[
			['assign', count],
			['assign', phase],
		],
	]);
});

// A method the phone must run as script (it calls a function of yet another module) runs in its own module, with its
// state bound to the app-wide cells, not as a call to the definition, which that module's phone script does not carry.
it('runs, as script in its own module, a shared() method from another module that data cannot spell', async () => {
	const withScript: Record<string, string> = {
		'src/lib/label.ts': `export function label(count: number): string {
	return 'n=' + String(count);
}`,
		'src/lib/labelled.tsrx': `import { shared, state } from '@markless/core';
import { label } from './label.ts';
export const labelled = shared(() => {
	const box = state({ count: 0, text: '' });
	return {
		...box,
		bump() {
			box.count = box.count + 1;
			box.text = label(box.count);
		},
	};
});`,
	};
	const read = (specifier: string, importer: string) => {
		const filename = new URL(specifier, `file:///${importer}`).pathname.slice(1);
		const source = withScript[filename];
		return source === undefined ? undefined : { filename, source };
	};
	const home = page(
		'index',
		`import { labelled } from '../lib/labelled.tsrx';
export default function Home() @{
	const tally = labelled();
	<main>
		<p>{tally.text}</p>
		<button type="button" onClick={() => tally.bump()}>Bump</button>
	</main>
}`,
	);
	const { payload, diagnostics } = await compileNativeApp({ pages: [home], readModule: read });
	expect(
		diagnostics
			.filter((diagnostic) => diagnostic.severity === 'error')
			.map((diagnostic) => diagnostic.code),
	).toEqual([]);
	const homePage = payload!.routes[0]!.page;
	const [op] = homePage.handlers[0]!.ops;
	const count = 'app/shared:src/lib/labelled.tsrx#labelled/state:box.count';
	const text = 'app/shared:src/lib/labelled.tsrx#labelled/state:box.text';
	// The handler's script holds the page's store: its cells, and its method run over the same cells.
	expect(op).toMatchObject({
		op: 'script',
		bindings: {
			tally: {
				object: {
					count: { cell: count },
					text: { cell: text },
					bump: { method: expect.any(String), bindings: { box: { fields: { count, text } } } },
				},
			},
		},
	});
	// The method's own module is in the script with the function it calls, and nothing calls the definition itself.
	expect(homePage.script?.source).toContain('function label(count)');
	expect(homePage.script?.source).not.toContain('["labelled"]');
});

// A page that renders a component which calls the store, and whose child calls it too: each module is analyzed with
// the store's interface, though the first one analyzed already took it.
it('links a shared() into every component that calls it, however deep the page renders it', async () => {
	const nested: Record<string, string> = {
		...modules,
		'src/components/Inner.tsrx': `import { counter } from '../lib/counter.tsrx';
export default function Inner() @{
	const tally = counter();
	<section>
		@if (tally.phase === 'counting') {
			<p>Counting</p>
		}
		<button type="button" disabled={tally.count > 3} onClick={() => tally.bump()}>Bump</button>
	</section>
}`,
		'src/components/Outer.tsrx': `import { counter } from '../lib/counter.tsrx';
import Inner from './Inner.tsrx';
export default function Outer() @{
	const tally = counter();
	<div>
		<p>Count {tally.count}</p>
		<Inner />
	</div>
}`,
	};
	const read = (specifier: string, importer: string) => {
		const filename = new URL(specifier, `file:///${importer}`).pathname.slice(1);
		const source = nested[filename];
		return source === undefined ? undefined : { filename, source };
	};
	const home = page(
		'index',
		`import Outer from '../components/Outer.tsrx';
export default function Home() @{
	<main>
		<Outer />
	</main>
}`,
	);
	const { payload, diagnostics } = await compileNativeApp({ pages: [home], readModule: read });
	expect(
		diagnostics
			.filter((diagnostic) => diagnostic.severity === 'error')
			.map((diagnostic) => diagnostic.code),
	).toEqual([]);
	expect(payload!.routes[0]!.page.cells.map((cell) => cell.id)).toEqual([
		'app/shared:src/lib/counter.tsrx#counter/state:box.count',
		'app/shared:src/lib/counter.tsrx#counter/state:box.phase',
	]);
});

// A handler that runs whole as script binds the page's store instance, never re-runs its factory: the store's cells are
// the app-wide cells the page renders, and its methods run as script over those same cells.
it('runs a handler as script on a shared() store from another module, its methods handing callbacks to a library', async () => {
	const files: Record<string, string> = {
		'src/lib/feed.ts': `export function watch(onView: (view: { ticks: number }) => void): void {
	let ticks = 0;
	const next = () => {
		ticks += 1;
		onView({ ticks });
		if (ticks < 3) setTimeout(next, 100);
	};
	setTimeout(next, 100);
}
export async function ask(text: string): Promise<{ ok: boolean }> {
	await Promise.resolve();
	return { ok: text !== '' };
}`,
		'src/lib/store.tsrx': `import { shared, state } from '@markless/core';
import { ask, watch } from './feed.ts';
export const feed = shared(() => {
	const box = state({ phase: 'idle' as 'idle' | 'live', ticks: 0, ok: false });
	return {
		...box,
		connect() {
			if (box.phase !== 'idle') return;
			box.phase = 'live';
			watch((view) => {
				box.ticks = view.ticks;
			});
		},
		async send(text: string) {
			const result = await ask(text);
			box.ok = result.ok;
		},
	};
});`,
	};
	const read = (specifier: string, importer: string) => {
		const filename = new URL(specifier, `file:///${importer}`).pathname.slice(1);
		const source = files[filename];
		return source === undefined ? undefined : { filename, source };
	};
	const home = page(
		'index',
		`import { feed as appFeed } from '../lib/store.tsrx';
export default function Home() @{
	const app = appFeed();
	<main>
		<p>{app.phase} {app.ticks}</p>
		<button
			type="button"
			onClick={async () => {
				await app.send('hello');
				if (app.ok) app.connect();
			}}
		>Send</button>
	</main>
}`,
	);
	const { payload, diagnostics } = await compileNativeApp({ pages: [home], readModule: read });
	expect(
		diagnostics
			.filter((diagnostic) => diagnostic.severity === 'error')
			.map((diagnostic) => diagnostic.message),
	).toEqual([]);
	const homePage = payload!.routes[0]!.page;
	const cell = (field: string) => `app/shared:src/lib/store.tsrx#feed/state:box.${field}`;
	expect(homePage.cells.map((entry) => entry.id)).toEqual([
		cell('phase'),
		cell('ticks'),
		cell('ok'),
	]);
	const [op, ...rest] = homePage.handlers[0]!.ops;
	expect(rest).toEqual([]);
	expect(op).toMatchObject({ op: 'script' });
	const app = (op as { bindings: Record<string, { object?: Record<string, unknown> }> }).bindings
		.app!.object!;
	expect(app.phase).toEqual({ cell: cell('phase') });
	expect(app.ticks).toEqual({ cell: cell('ticks') });
	expect(app.ok).toEqual({ cell: cell('ok') });
	for (const method of ['connect', 'send'])
		expect(app[method]).toMatchObject({
			method: expect.any(String),
			bindings: {
				box: { fields: { phase: cell('phase'), ticks: cell('ticks'), ok: cell('ok') } },
			},
		});
});
