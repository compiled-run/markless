import { afterEach, describe, expect, it, vi } from 'vitest';
import { storageAttributeName, storageCookieAssignment } from '../../../../packages/serializer/src/storage-slot.ts';
import { compileFiles } from './compile.ts';
import { nodeSourceHost } from './node-sources.ts';
import type { CompiledModule } from './protocol.ts';
import {
	OWED,
	STORAGE_START,
	TRACKING,
	restoreStoredValues,
	restoresBeforeRender,
	storedValues,
	transitionStorage,
} from './stored-values.ts';

const banner = `import { storage } from '@markless/core';
import { Settings } from './settings.tsrx';

export default function Banner() @{
	let cookies = storage('crumb-cookies', 'ask');

	<div>
		<p>{cookies}</p>
		<button onClick={() => (cookies = 'yes')}>Accept</button>
		<Settings />
	</div>
}
`;
const settings = `import { storage } from '@markless/core';

export function Settings() @{
	let volume = storage('7');

	<p>{volume}</p>
}
`;

// A payload module is data only, so it runs from a data: URL as the frame runs it from a Blob URL.
const load = (modules: readonly CompiledModule[]) => (id: string) =>
	import(
		/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(modules.find((module) => module.id === id)!.code)}`
	);

describe('storedValues', () => {
	it("reads each storage() key of the block's own files and its starting value from the compiled payload", async () => {
		const outcome = await compileFiles(
			[
				{ name: 'banner.tsrx', code: banner },
				{ name: 'settings.tsrx', code: settings },
			],
			'test',
			nodeSourceHost(),
		);
		if (!outcome.ok) throw new Error(outcome.diagnostics[0]?.message);
		expect(outcome.modules.filter((module) => module.payload)).toHaveLength(2);
		const values = await storedValues(outcome.modules, load(outcome.modules));
		expect(values).toEqual(
			expect.arrayContaining([
				{ key: 'crumb-cookies', fallback: 'ask' },
				{ key: expect.stringContaining('volume'), fallback: '7' },
			]),
		);
		expect(values).toHaveLength(2);
	}, 60_000);

	it('skips a payload module no block file imports', async () => {
		const modules: CompiledModule[] = [
			{ id: 'virtual:package-payload', kind: 'script', code: 'export const state = { cells: [], storage: [{ graphNodeId: "storage:x#k", key: "k" }] };', imports: [] },
		];
		expect(await storedValues(modules, load(modules))).toEqual([]);
	});
});

describe('transitionStorage', () => {
	const cookies = { key: 'crumb-cookies', fallback: 'ask' };
	const edited = { key: 'crumb-cookies', fallback: 'maybe' };
	const banner2 = { key: 'crumb-banner', fallback: 'ask' };

	it('keeps the first starting value each key was seen with while tracking', () => {
		let state = transitionStorage(STORAGE_START, { type: 'ran', id: 1, values: [cookies] });
		state = transitionStorage(state, { type: 'ran', id: 2, values: [edited, banner2] });
		expect(state.phase).toBe(TRACKING);
		expect([...state.values.values()]).toEqual([cookies, banner2]);
		expect(restoresBeforeRender(state, 3)).toBe(false);
	});

	it('owes the runs compiled after a reset a restore until the first of them answers', () => {
		let state = transitionStorage(STORAGE_START, { type: 'ran', id: 1, values: [edited] });
		state = transitionStorage(state, { type: 'reset', from: 5 });
		expect(state).toMatchObject({ phase: OWED, from: 5 });
		expect(state.values.size).toBe(0);
		expect(restoresBeforeRender(state, 4)).toBe(false);
		expect(restoresBeforeRender(state, 5)).toBe(true);
		state = transitionStorage(state, { type: 'ran', id: 4, values: [edited, banner2] });
		expect(state.phase).toBe(OWED);
		state = transitionStorage(state, { type: 'ran', id: 6, values: [cookies] });
		expect(state.phase).toBe(TRACKING);
		expect(state.values.get('crumb-cookies')).toEqual(cookies);
		expect(state.values.get('crumb-banner')).toEqual(banner2);
		expect(restoresBeforeRender(state, 7)).toBe(false);
	});
});

describe('restoreStoredValues', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('saves each starting value to localStorage, its cookie and its <html> attribute, as the storage plane does', () => {
		const saved = new Map<string, string>();
		const attributes = new Map<string, string>();
		const cookies: string[] = [];
		vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => saved.set(key, value) });
		vi.stubGlobal('location', { protocol: 'https:' });
		vi.stubGlobal('document', {
			set cookie(value: string) {
				cookies.push(value);
			},
			documentElement: { setAttribute: (name: string, value: string) => attributes.set(name, value) },
		});
		restoreStoredValues([{ key: 'crumb-cookies', fallback: 'ask' }]);
		expect(saved.get('crumb-cookies')).toBe('ask');
		expect(cookies).toEqual([storageCookieAssignment('crumb-cookies', 'ask', true)]);
		expect(attributes.get(storageAttributeName('crumb-cookies'))).toBe('ask');
	});
});
