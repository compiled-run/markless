import { expect, test, vi } from 'vitest';
import { createMarklessDevGraph } from '../src/dev.ts';
import { createPluginState, registerTransformArtifacts } from '../src/plugin-state.ts';
import { marklessClient } from '../src/rolldown.ts';
import { transformTsrxModule } from '../src/transform.ts';
import { callBuildStart, callLoad, callResolveId, callTransform } from './helpers.ts';

const filename = '/workspace/app/pages/tabs.tsui';

const page = `import { state } from '@markless/core';
export default function Tabs() @{
	let active = state(0);
	<section>
		<button onClick={() => (active = 0)}>One</button>
		<button onClick={() => (active = 1)}>Two</button>
		<output>{active}</output>
	</section>
}`;

// Sibling requests (`?markless-resume`, `?markless-symbols`) of one page share these ids, and Rolldown
// loads each once: a later sibling's first pass replacing a final module shipped whichever came last.
test('a sibling first pass never replaces a module its source already published', async () => {
	const state = createPluginState();
	const result = await transformTsrxModule({ filename, source: page, environment: 'client' });
	expect(result.virtualModules.some((module) => module.type === 'payload')).toBe(true);
	const input = {
		source: filename,
		manifestSource: filename,
		dev: createMarklessDevGraph(),
		environment: 'client' as const,
	};
	registerTransformArtifacts(state, {
		...input,
		owner: `${filename}?markless-resume`,
		result,
		finalPublication: true,
	});
	const published = new Map(
		result.virtualModules.map((module) => [module.id, state.virtualModules.get(module.id)]),
	);
	registerTransformArtifacts(state, {
		...input,
		owner: `${filename}?markless-symbols`,
		request: `${filename}?markless-symbols`,
		finalPublication: false,
		result: {
			...result,
			virtualModules: result.virtualModules.map((module) => ({
				...module,
				source: `${module.source}\n// first pass`,
			})),
		},
	});
	for (const [id, module] of published) expect(state.virtualModules.get(id), id).toEqual(module);
	const revision = result.virtualModules.map((module) => ({
		...module,
		source: `${module.source}\n// relinked`,
	}));
	registerTransformArtifacts(state, {
		...input,
		owner: `${filename}?markless-symbols`,
		result: { ...result, virtualModules: revision },
		finalPublication: true,
	});
	for (const module of revision)
		expect(state.virtualModules.get(module.id)?.source, module.id).toContain('// relinked');
});

const parentFilename = '/workspace/app/pages/columns.tsui';
const childFilename = '/workspace/app/components/HeaderCell.tsui';
const parent = `import { state } from '@markless/core';
import { HeaderCell } from '../components/HeaderCell.tsui';
export default function Columns() @{
	let sort = state('');
	<section>
		<HeaderCell label="a" onSort={() => (sort = 'a')} />
		<output>{sort}</output>
	</section>
}`;
const child = `export function HeaderCell({ label, onSort }) @{
	<button onClick={() => onSort()}>{label}</button>
}`;

test('a payload load waits for its owner to finish linking', async () => {
	const firstPass = await transformTsrxModule({
		filename: parentFilename,
		moduleId: 'pages/columns.tsui',
		source: parent,
		environment: 'client',
	});
	const payload = firstPass.virtualModules.find((module) => module.type === 'payload')!;
	const plugin = marklessClient();
	const resolve = vi.fn(async (specifier: string) =>
		specifier === '../components/HeaderCell.tsui' ? { id: childFilename } : null,
	);
	let earlyLoad: Promise<unknown> | undefined;
	let loadedBeforeLink = false;
	const load = vi.fn(async ({ id }: { id: string }) => {
		if (!earlyLoad) {
			expect(await callResolveId(plugin, payload.id)).toEqual(
				expect.objectContaining({ id: `\0${payload.id}` }),
			);
			earlyLoad = callLoad(plugin, `\0${payload.id}`) as Promise<unknown>;
			void earlyLoad.then(() => {
				loadedBeforeLink = true;
			});
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(loadedBeforeLink).toBe(false);
		}
		await callTransform(plugin, child, id, { resolve, load });
		return { id };
	});
	callBuildStart(plugin, { cwd: '/workspace/app' });
	await callTransform(plugin, parent, parentFilename, { resolve, load });
	expect(load).toHaveBeenCalled();
	expect(await earlyLoad).toBe(await callLoad(plugin, `\0${payload.id}`));
});

const buttonFilename = '/workspace/app/components/PickButton.tsui';
const toneFilename = '/workspace/app/components/Tone.tsui';
const rowFilename = '/workspace/app/components/PickRow.tsui';
const pickFilename = '/workspace/app/pages/pick.tsui';
const pickSources = new Map([
	[toneFilename, `export function Tone({ label }) @{ <b>{label}</b> }`],
	[
		buttonFilename,
		`import { Tone } from './Tone.tsui';
export function PickButton({ onPick, label }) @{
	<button onClick={() => onPick('!')}><Tone label={label} /></button>
}`,
	],
	[
		rowFilename,
		`import { PickButton } from './PickButton.tsui';
export function PickRow({ onPick }) @{
	<div><PickButton label="inner" onPick={onPick} /></div>
}`,
	],
	[
		pickFilename,
		`import { state } from '@markless/core';
import { PickRow } from '../components/PickRow.tsui';
export default function Pick() @{
	let picked = state('');
	<section>
		<PickRow onPick={(mark) => (picked = picked + mark)} />
		<output>{picked}</output>
	</section>
}`,
	],
]);

// The page reads the button's claims through the row, and another importer can start the button's plain module then.
test('a page waits for a file whose claims the component it imports passes up', async () => {
	const plugin = marklessClient();
	const plainName = (id: string) => id.split('?')[0]!;
	const resolve = async (specifier: string) => {
		const id = [...pickSources.keys()].find((file) => file.endsWith(specifier.replace(/^\.+/, '')));
		return id ? { id } : null;
	};
	const loads = new Map<string, Promise<unknown>>();
	const load = ({ id }: { id: string }) => {
		const known = loads.get(id);
		if (known) return known;
		const loading = Promise.resolve(
			callTransform(plugin, pickSources.get(plainName(id))!, id, { resolve, load }),
		).then(() => ({ id }));
		loads.set(id, loading);
		return loading;
	};
	let release!: () => void;
	const held = new Promise<void>((done) => (release = done));
	let button: Promise<unknown> | undefined;
	const startsButton = async (input: { id: string }) => {
		const loaded = await load(input);
		if (plainName(input.id) === rowFilename)
			button ??= Promise.resolve(
				callTransform(plugin, pickSources.get(buttonFilename)!, buttonFilename, {
					resolve: async (specifier: string) => {
						await held;
						return resolve(specifier);
					},
					load,
				}),
			);
		return loaded;
	};
	callBuildStart(plugin, { cwd: '/workspace/app' });
	const page = Promise.resolve(
		callTransform(plugin, pickSources.get(pickFilename)!, pickFilename, {
			resolve,
			load: startsButton,
		}),
	).then(
		() => 'linked',
		(error: unknown) => String(error),
	);
	expect(
		await Promise.race([page, new Promise((done) => setTimeout(done, 200, 'waits'))]),
	).toBe('waits');
	expect(button).toBeDefined();
	release();
	await button;
	expect(await page).toBe('linked');
});
