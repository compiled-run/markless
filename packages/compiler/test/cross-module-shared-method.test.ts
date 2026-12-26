import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// Calling a shared() method compiles by copying the method's authored body into
// the calling handler's own module. Inside the defining module that is sound:
// the text lands back in the scope it was written in. Across modules the body's
// state reads and writes travel with the definition, and so do the imports and
// module-scope declarations the body names: they are emitted beside the copy. A
// name the calling file already binds to something else cannot be, so that one
// clash is refused instead of calling the calling file's binding.
//
// This is not the same question as `namespace-shared-call.test.ts`, which pins
// resolving the DEFINITION from another module — `family.state()` reaching the
// definition record through a barrel. That resolution is meant to work and its
// tests never call a method of the resolved instance. What is refused here is
// the method CALL on the resolved instance, which is a later step and a
// different mechanism: definition resolution moves a record, method inlining
// moves source text.

const familyHelpers = `
export function announce(text) {
	return '[' + text + ']';
}
`;

const family = `
import { shared, state } from '@markless/core';
import { announce } from './family-helpers.ts';

export const toaster = shared(() => {
	const s = state({ label: '' });
	return {
		...s,
		show(text) {
			s.label = announce(text);
		},
	};
}, { scope: 'subtree' });

export default function Family() @{
	const s = toaster();
	<div data-family>
		<button onClick={() => s.show('own')}>own</button>
		{s.label}
	</div>
}
`;

const consumerHelpers = `
export function announce(text) {
	return 'consumer:' + text;
}
`;

const CROSS_MODULE_CODE = 'MARKLESS_SHARED_METHOD_CROSS_MODULE';

function errors(compiled: Parameters<typeof collectTsrxModuleDiagnostics>[0]) {
	return collectTsrxModuleDiagnostics(compiled).filter((item) => item.severity === 'error');
}

async function compileWithFamily(consumerFilename: string, consumerSource: string) {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/family-helpers.ts',
			source: familyHelpers,
			importSource: './family-helpers.ts',
		},
		{
			filename: 'src/consumer-helpers.ts',
			source: consumerHelpers,
			importSource: './consumer-helpers.ts',
		},
		{ filename: 'src/family.tsui', source: family, importSource: './family.tsui' },
		{ filename: consumerFilename, source: consumerSource },
	]);
	const consumer = results.at(-1);
	if (!consumer) throw new Error('the consumer module did not compile');
	return { consumer, familyModule: results[2]! };
}

// The non-regression that matters most: the defining module calls its own
// method the same way, and that call still compiles and still lowers the write
// the method performs into a graph write.
test('the family module still inlines its own shared() method', async () => {
	const { familyModule } = await compileWithFamily(
		'src/unused.tsui',
		`export default function Page() @{ <span>x</span> }`,
	);

	expect(errors(familyModule)).toEqual([]);
	const handler = familyModule.symbolModules.modules.find(
		(item) => item.kind === 'event-handler',
	);
	// The body was copied in, the write it performs was lowered, and the import
	// the body needs travelled with it, because all three live in one file.
	expect(handler?.source).toContain('context.graph.write(');
	expect(handler?.source).toContain('shared:src/family.tsui#toaster/state:s');
	expect(handler?.source).toContain('from "./family-helpers.ts"');
});

// The definition module's own import travels with the copied body, rebased to the consumer.
test("a consumer calling a shared() method carries the definition file's import", async () => {
	const { consumer } = await compileWithFamily(
		'src/absent.tsui',
		`
import { toaster } from './family.tsui';

export default function Page() @{
	const s = toaster();
	<button onClick={() => s.show('hi')}>go</button>
}
`,
	);

	expect(errors(consumer)).toEqual([]);
	const handler = consumer.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain('import { announce } from "./family-helpers.ts";');
	expect(handler?.source).toContain('value: announce(text)');
});

test('a consumer in another folder gets the import rebased to its own path', async () => {
	const { consumer } = await compileWithFamily(
		'src/pages/deep.tsui',
		`
import { toaster } from '../family.tsui';

export default function Page() @{
	const s = toaster();
	<button onClick={() => s.show('hi')}>go</button>
}
`,
	);

	expect(errors(consumer)).toEqual([]);
	const handler = consumer.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain('import { announce } from "../family-helpers.ts";');
});

test('a consumer that imports the same binding itself compiles with one import of it', async () => {
	const { consumer } = await compileWithFamily(
		'src/same.tsui',
		`
import { toaster } from './family.tsui';
import { announce } from './family-helpers.ts';

export default function Page() @{
	const s = toaster();
	<button onClick={() => { announce('own'); s.show('hi'); }}>go</button>
}
`,
	);

	expect(errors(consumer)).toEqual([]);
	const handler = consumer.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source.match(/import \{ announce \}/g)).toHaveLength(1);
});

test("a method naming the definition file's module-scope constant carries it", async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/bell.tsui',
			importSource: './bell.tsui',
			source: `
import { shared, state } from '@markless/core';

const PREFIX = 'ring:';

export const bell = shared(() => {
	const s = state({ last: '' });
	return { ...s, ring(name: string) { s.last = PREFIX + name; } };
});
`,
		},
		{
			filename: 'src/door.tsui',
			source: `
import { bell } from './bell.tsui';

export default function Door() @{
	const b = bell();
	<button onClick={() => b.ring('door')}>{b.last}</button>
}
`,
		},
	]);

	const door = results.at(-1)!;
	expect(errors(door)).toEqual([]);
	const handler = door.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain("const PREFIX = 'ring:';");
});

// The consumer owns a different binding with the same local name. One module
// cannot hold both, and by name alone the copy would call the consumer's.
test('a consumer import of another binding under the same name is refused', async () => {
	const { consumer } = await compileWithFamily(
		'src/capture.tsui',
		`
import { toaster } from './family.tsui';
import { announce } from './consumer-helpers.ts';

export default function Page() @{
	const s = toaster();
	<button onClick={() => { announce('local'); s.show('hi'); }}>go</button>
}
`,
	);

	const refusals = errors(consumer).filter((item) => item.code === CROSS_MODULE_CODE);
	expect(refusals).toHaveLength(1);
	expect(refusals[0]?.message).toContain('"announce"');
	expect(refusals[0]?.message).toContain('src/family.tsui');
	expect(refusals[0]?.message).toContain('./consumer-helpers.ts');
});

// A callback prop is inlined by the same code path as an event handler, so the carry reaches it too.
test('a callback prop calling a foreign shared() method carries the import too', async () => {
	const child = `
export default function Child({ onPick }) @{
	<button onClick={onPick}>pick</button>
}
`;
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/family-helpers.ts',
			source: familyHelpers,
			importSource: './family-helpers.ts',
		},
		{ filename: 'src/family.tsui', source: family, importSource: './family.tsui' },
		{ filename: 'src/child.tsui', source: child, importSource: './child.tsui' },
		{
			filename: 'src/callback.tsui',
			source: `
import Child from './child.tsui';
import { toaster } from './family.tsui';

export default function Page() @{
	const s = toaster();
	<Child onPick={() => s.show('hi')} />
}
`,
		},
	]);

	const page = results.at(-1)!;
	expect(errors(page)).toEqual([]);
	const callback = page.symbolModules.modules.find((item) => item.kind === 'callback-prop');
	expect(callback?.source).toContain('import { announce } from "./family-helpers.ts";');
});

// A body that touches only the definition's own state needs nothing this module
// lacks: its reads and writes are lowered against the definition's nodes.
test('a consumer calling a shared() method that only uses its own state compiles', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/tray.tsui',
			importSource: './tray.tsui',
			source: `
import { shared, state } from '@markless/core';

export const tray = shared(() => {
	const slot = state({ shown: false, title: '' });
	return {
		...slot,
		swap() {
			const was = slot.shown;
			slot.shown = !was;
		},
		retitle(next: string) {
			slot.title = next;
		},
		stamp() {
			const at = new Date(0);
			at.setFullYear(2001);
			const view = slot;
			view.title = String(at.getFullYear());
		},
	};
}, { scope: 'app' });
`,
		},
		{
			filename: 'src/desk.tsui',
			source: `
import { tray } from './tray.tsui';

export default function Desk() @{
	const t = tray();
	<div>
		<b>{t.shown ? t.title : ''}</b>
		<button data-swap onClick={() => t.swap()}>swap</button>
		<button data-retitle onClick={() => t.retitle('inbox')}>retitle</button>
		<button data-stamp onClick={() => t.stamp()}>stamp</button>
	</div>
}
`,
		},
	]);

	const desk = results.at(-1)!;
	expect(errors(desk)).toEqual([]);
	const handlers = desk.symbolModules.modules.filter((item) => item.kind === 'event-handler');
	expect(handlers).toHaveLength(3);
	// The method's own Date stays a plain local; only the state write is lowered.
	expect(handlers[2]?.source).toContain('at.setFullYear(2001)');
	for (const handler of handlers) {
		expect(handler.source).toContain('graphNodeId: "shared:src/tray.tsui#tray/state:slot"');
	}
});

// A module that calls no shared() method of another file is untouched: the
// inversion is keyed on the mark, not on there being a shared() anywhere.
test('a consumer that only reads the shared instance still compiles', async () => {
	const { consumer } = await compileWithFamily(
		'src/read-only.tsui',
		`
import { toaster } from './family.tsui';

export default function Page() @{
	const s = toaster();
	<span data-label>{s.label}</span>
}
`,
	);

	expect(errors(consumer)).toEqual([]);
});

// F1b. Exporting a plain function that resolves a shared() definition used to
// compile: the carry into symbol modules quietly stripped its `export`, and the
// private copy that survived called a definition that is not carried as code at
// all. Both halves are stated instead of performed.
test('an exported module-level function that resolves a shared() definition is refused', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/leaky.tsui',
		source: `
import { shared, state } from '@markless/core';

export const toaster = shared(() => {
	const s = state({ label: '' });
	return { ...s, show(text) { s.label = text; } };
}, { scope: 'subtree' });

export function showFromAnywhere(text) {
	const s = toaster();
	s.show(text);
}

export default function Family() @{
	const s = toaster();
	<div data-family>{s.label}</div>
}
`,
		symbols: [],
	});

	const refusal = errors(compiled).find(
		(item) => item.code === 'MARKLESS_SHARED_INSTANCE_EXPORTED_FUNCTION',
	);
	expect(refusal?.severity).toBe('error');
	expect(refusal?.message).toContain('showFromAnywhere');
	expect(refusal?.message).toContain('toaster()');
	// It names the drop: the export goes away and the definition is not carried.
	expect(refusal?.message).toContain('export');
});

// The component next to it is the shape that DOES work, and it must stay
// working — a component body resolving the same definition is the supported
// spelling, and the refusal above must not reach it.
test('a component body resolving the same definition is not refused', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/clean.tsui',
		source: `
import { shared, state } from '@markless/core';

export const toaster = shared(() => {
	const s = state({ label: '' });
	return { ...s, show(text) { s.label = text; } };
}, { scope: 'subtree' });

export function Named() @{
	const s = toaster();
	<span data-named>{s.label}</span>
}

export default function Family() @{
	const s = toaster();
	<div data-family>
		<button onClick={() => s.show('x')}>go</button>
		{s.label}
	</div>
}
`,
		symbols: [],
	});

	expect(errors(compiled)).toEqual([]);
});

test('a helper declared inside the shared() callback is still refused, naming it', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/chime.tsui',
			importSource: './chime.tsui',
			source: `
import { shared, state } from '@markless/core';

export const chime = shared(() => {
	const s = state({ last: '' });
	const tone = (name: string) => 'ding:' + name;
	return { ...s, ring(name: string) { s.last = tone(name); } };
});
`,
		},
		{
			filename: 'src/hall.tsui',
			source: `
import { chime } from './chime.tsui';

export default function Hall() @{
	const c = chime();
	<button onClick={() => c.ring('hall')}>{c.last}</button>
}
`,
		},
	]);

	const refusals = errors(results.at(-1)!).filter((item) => item.code === CROSS_MODULE_CODE);
	expect(refusals).toHaveLength(1);
	expect(refusals[0]?.message).toContain('"tone"');
	expect(refusals[0]?.suggestions[0]?.message).toContain('In src/chime.tsui, move "tone" to module scope');
});

test('two adopted methods are each carried only what their own body names', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/fmt-a.ts', importSource: './fmt-a.ts', source: `export const fmt = (t) => 'a:' + t;\n` },
		{ filename: 'src/fmt-b.ts', importSource: './fmt-b.ts', source: `export const fmt = (t) => 'b:' + t;\n` },
		{
			filename: 'src/left.tsui',
			importSource: './left.tsui',
			source: `
import { shared, state } from '@markless/core';
import { fmt } from './fmt-a.ts';

export const left = shared(() => {
	const s = state({ last: '' });
	return { ...s, ring(name: string) { s.last = fmt(name); } };
});
`,
		},
		{
			filename: 'src/right.tsui',
			importSource: './right.tsui',
			source: `
import { computed, shared, state } from '@markless/core';
import { fmt } from './fmt-b.ts';

export const right = shared(() => {
	const s = state({ last: '' });
	const shown = computed(() => fmt(s.last));
	return { ...s, shown, ring(name: string) { s.last = name; } };
});
`,
		},
		{
			filename: 'src/both.tsui',
			source: `
import { left } from './left.tsui';
import { right } from './right.tsui';

export default function Both() @{
	const l = left();
	const r = right();
	<button onClick={() => { l.ring('x'); r.ring('y'); }}>{l.last}</button>
}
`,
		},
	]);

	const both = results.at(-1)!;
	expect(errors(both)).toEqual([]);
	const handler = both.symbolModules.modules.find((item) => item.kind === 'event-handler');
	expect(handler?.source).toContain('import { fmt } from "./fmt-a.ts";');
	expect(handler?.source).not.toContain('fmt-b');
});

test.each([
	['a let counter', 'let sequence = 0;', 'sequence = sequence + 1; s.last = String(sequence);', 'sequence'],
	['a const object', 'const counter = { n: 0 };', 'counter.n = counter.n + 1; s.last = String(counter.n);', 'counter'],
])('a method using %s of its module is refused, since each handler would get its own', async (_label, declaration, body, name) => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/ticket.tsui',
			importSource: './ticket.tsui',
			source: `
import { shared, state } from '@markless/core';

${declaration}

export const ticket = shared(() => {
	const s = state({ last: '' });
	return { ...s, next() { ${body} } };
});
`,
		},
		{
			filename: 'src/counter.tsui',
			source: `
import { ticket } from './ticket.tsui';

export default function Counter() @{
	const t = ticket();
	<div>
		<button onClick={() => t.next()}>a</button>
		<button onClick={() => t.next()}>b</button>
	</div>
}
`,
		},
	]);

	const refusals = errors(results.at(-1)!).filter((item) => item.code === CROSS_MODULE_CODE);
	expect(refusals.length).toBeGreaterThan(0);
	expect(refusals[0]?.message).toContain(`"${name}"`);
	expect(refusals[0]?.message).toContain('can change');
	const handlers = results.at(-1)!.symbolModules.modules.filter((item) => item.kind === 'event-handler');
	for (const handler of handlers) expect(handler.source).not.toContain(declaration);
});

const decorated = `
import { shared, state } from '@markless/core';
import { format } from './fmt.ts';

const BASE = 'ring';
const PREFIX = BASE + ':';
const decorate = (value: string) => [value].map((format) => format)[0] + format(value);

export const bell = shared(() => {
	const s = state({ last: '' });
	return { ...s, ring(name: string) { s.last = PREFIX + decorate(name); } };
});
`;

async function compileDecorated(consumer: string) {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/fmt.ts', importSource: './fmt.ts', source: `export const format = (t: string) => '<' + t + '>';\n` },
		{ filename: 'src/bell.tsui', importSource: './bell.tsui', source: decorated },
		{ filename: 'src/door.tsui', source: consumer },
	]);
	const door = results.at(-1)!;
	return { door, handler: door.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '' };
}

test('a constant built from another constant, and a helper whose callback shadows an import, both travel', async () => {
	const { door, handler } = await compileDecorated(`
import { bell } from './bell.tsui';

export default function Door() @{
	const b = bell();
	<button onClick={() => b.ring('door')}>{b.last}</button>
}
`);
	expect(errors(door)).toEqual([]);
	expect(handler).toContain("const PREFIX = BASE + ':';");
	expect(handler).toContain("const BASE = 'ring';");
	expect(handler).toContain('import { format } from "./fmt.ts";');
});

test("the calling file's own import of the same binding, unused by the handler, does not stop the carry", async () => {
	const { door, handler } = await compileDecorated(`
import { bell } from './bell.tsui';
import { format } from './fmt.ts';

export default function Door() @{
	const b = bell();
	<main>
		<p>{format('x')}</p>
		<button onClick={() => b.ring('door')}>{b.last}</button>
	</main>
}
`);
	expect(errors(door)).toEqual([]);
	expect(handler).toContain('import { format } from "./fmt.ts";');
});

// The handler's own code is not the copied body: only names the body reads are asked of its file.
for (const [label, call] of [
	['on the definition', "tab.navigate('b')"],
	['on an instance', "pane.navigate('b')"],
] as const) {
	test(`a handler reading its own element() handle beside a foreign method called ${label} compiles`, async () => {
		const results = await compileTsrxModulesWithInterfaces([
			{
				filename: 'src/tabs.tsui',
				importSource: './tabs.tsui',
				source: `
import { shared, state } from '@markless/core';

export const tab = shared(() => {
	const s = state({ current: 'a' });
	return { ...s, navigate(to: string) { s.current = to; } };
});
`,
			},
			{
				filename: 'src/strip.tsui',
				source: `
import { element } from '@markless/core';
import { tab } from './tabs.tsui';

export default function Strip() @{
	const pane = tab();
	const panel = element<HTMLElement>();
	<div>
		<section el={panel}>{pane.current}</section>
		<button onClick={() => { const shown = panel; shown.scrollIntoView(); ${call}; }}>next</button>
	</div>
}
`,
			},
		]);

		expect(errors(results.at(-1)!)).toEqual([]);
	});
}

test('a method called on the definition directly, with no call to it, carries the import too', async () => {
	const { door, handler } = await compileDecorated(`
import { bell } from './bell.tsui';

export default function Door() @{
	<button onClick={() => bell.ring('door')}>{bell.last}</button>
}
`);
	expect(errors(door)).toEqual([]);
	expect(handler).toContain('import { format } from "./fmt.ts";');
});

test('an async method that awaits an imported client compiles when called from another file', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/auth-client.ts',
			importSource: './auth-client.ts',
			source: `export const authClient = { async signIn(email: string) { return { name: email }; } };\n`,
		},
		{
			filename: 'src/account.tsui',
			importSource: './account.tsui',
			source: `
import { shared, state } from '@markless/core';
import { authClient } from './auth-client.ts';

export const accountState = shared(() => {
	const user = state({ name: '' });
	return {
		...user,
		async signIn(email: string) {
			const { name } = await authClient.signIn(email);
			user.name = name;
		},
	};
});
`,
		},
		{
			filename: 'src/header.tsui',
			source: `
import { accountState } from './account.tsui';

export default function Header() @{
	const account = accountState();
	<button onClick={() => account.signIn('ada@example.com')}>{account.name}</button>
}
`,
		},
	]);

	const header = results.at(-1)!;
	expect(errors(header)).toEqual([]);
	const handler = header.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('import { authClient } from "./auth-client.ts";');
	expect(handler).toContain('(async (email) => {');
});

const ledger = {
	filename: 'src/ledger.tsui',
	importSource: './ledger.tsui',
	source: `
import { shared, state } from '@markless/core';

export const ledger = shared(() => {
	const book = state({ status: 'idle', entry: '' });
	return {
		...book,
		async record(entry: string) {
			book.status = 'saving';
			const saved = await Promise.resolve(entry.toUpperCase());
			book.entry = saved;
			book.status = 'saved';
		},
		stamp(entry: string) {
			book.entry = encodeURIComponent(entry) + new URL('https://example.test/' + entry).pathname.length + typeof crypto.randomUUID;
		},
	};
});
`,
};

async function compileLedgerConsumer(markup: string) {
	const results = await compileTsrxModulesWithInterfaces([
		ledger,
		{
			filename: 'src/desk.tsui',
			source: `
import { element } from '@markless/core';
import { ledger } from './ledger.tsui';

export default function Desk() @{
	const book = ledger();
	const field = element<HTMLInputElement>();
	<form>
		<input el={field} />
		${markup}
		<output>{book.status}</output>
	</form>
}
`,
		},
	]);
	const desk = results.at(-1)!;
	const handler = desk.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	return { desk, handler };
}

function runHandler(source: string, value: string) {
	const writes: Array<{ path: ReadonlyArray<string>; value: unknown }> = [];
	const body = source.replace(/export (async )?function symbol_0/, 'return $1function symbol_0');
	const handler = new Function('__MARKLESS_DEV_ENABLED__', body)(false);
	const done = handler({
		event: {},
		getElementHandle: () => ({ value }),
		graph: { write: (write: { path: ReadonlyArray<string>; value: unknown }) => writes.push(write) },
	});
	return { writes, done };
}

// The handler's required element() read emits a development check naming a compiler global; only the method's own reads are asked of its file.
test('an async method that writes, awaits, then writes again compiles beside a required element() read, and every write lands', async () => {
	const { desk, handler } = await compileLedgerConsumer(
		`<button onClick={async () => { await book.record(field.value); }}>save</button>`,
	);

	expect(errors(desk)).toEqual([]);
	const { writes, done } = runHandler(handler, 'memo');
	expect(writes.map((write) => [write.path.join('.'), write.value])).toEqual([['status', 'saving']]);
	await done;
	expect(writes.map((write) => [write.path.join('.'), write.value])).toEqual([
		['status', 'saving'],
		['entry', 'MEMO'],
		['status', 'saved'],
	]);
});

test('a method reading platform globals the definition file never binds compiles from another file and runs', async () => {
	const { desk, handler } = await compileLedgerConsumer(
		`<button onClick={() => book.stamp(field.value)}>stamp</button>`,
	);

	expect(errors(desk)).toEqual([]);
	const { writes } = runHandler(handler, 'a b');
	expect(writes.map((write) => write.value)).toEqual(['a%20b6function']);
});

test('an import under another name, read by an async method, is carried under that name', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/clock.ts',
			importSource: './clock.ts',
			source: `export async function tick(label: string) { return label + '!'; }\n`,
		},
		{
			filename: 'src/timer.tsui',
			importSource: './timer.tsui',
			source: `
import { shared, state } from '@markless/core';
import { tick as advance } from './clock.ts';

export const timer = shared(() => {
	const t = state({ label: '' });
	return { ...t, async run(label: string) { t.label = 'running'; t.label = await advance(label); } };
});
`,
		},
		{
			filename: 'src/face.tsui',
			source: `
import { element } from '@markless/core';
import { timer } from './timer.tsui';

export default function Face() @{
	const t = timer();
	const name = element<HTMLInputElement>();
	<div><input el={name} /><button onClick={() => t.run(name.value)}>{t.label}</button></div>
}
`,
		},
	]);

	const face = results.at(-1)!;
	expect(errors(face)).toEqual([]);
	const handler = face.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('import { tick as advance } from "./clock.ts";');
});

// A name that looks like a platform global but is imported in the definition file is that import.
test("an import named like a platform global is carried as the definition file's binding", async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/links.ts',
			importSource: './links.ts',
			source: `export function link(path: string) { return '/' + path; }\n`,
		},
		{
			filename: 'src/nav.tsui',
			importSource: './nav.tsui',
			source: `
import { shared, state } from '@markless/core';
import { link as URL } from './links.ts';

export const nav = shared(() => {
	const n = state({ href: '' });
	return { ...n, go(path: string) { n.href = URL(path); } };
});
`,
		},
		{
			filename: 'src/bar.tsui',
			source: `
import { nav } from './nav.tsui';

export default function Bar() @{
	const n = nav();
	<button onClick={() => n.go('home')}>{n.href}</button>
}
`,
		},
	]);

	const bar = results.at(-1)!;
	expect(errors(bar)).toEqual([]);
	const handler = bar.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('import { link as URL } from "./links.ts";');
});

test('a type both files import is no clash: it is gone before the copy runs', async () => {
	const typed = `
import { shared, state } from '@markless/core';
import { keep } from './keep.ts';
import type { Note } from './note.ts';

export const notes = shared(() => {
	const s = state({ note: null as Note | null });
	return {
		...s,
		show(note: Note) {
			s.note = keep<Note | null>(note, null);
		},
	};
}, { scope: 'app' });
`;
	const consumer = `
import { notes } from './notes.tsui';
import type { Note } from './note.ts';

export default function Page({ first }: { readonly first: Note }) @{
	const s = notes();
	<button onClick={() => s.show(first)}>{s.note?.title}</button>
}
`;
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/keep.ts', source: 'export function keep<T>(value: T, otherwise: T): T { return value ?? otherwise; }', importSource: './keep.ts' },
		{ filename: 'src/note.ts', source: 'export interface Note { readonly title: string }', importSource: './note.ts' },
		{ filename: 'src/notes.tsui', source: typed, importSource: './notes.tsui' },
		{ filename: 'src/page.tsui', source: consumer },
	]);

	expect(errors(results.at(-1)!)).toEqual([]);
});
