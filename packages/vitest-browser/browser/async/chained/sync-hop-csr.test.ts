import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { cleanup, render } from '../../../src/index.ts';
import SyncHopArchive from '../../fixtures/chained-async-sync-hop-csr.tsui';

afterEach(() => cleanup());

test('cold CSR carries async demand through a sync computed hop and revalidates', async () => {
	(globalThis as any).__syncHopRuns = { sample: 0, label: 0 };
	const screen = await render(SyncHopArchive);
	const container = screen.container as HTMLElement;

	await expect
		.poll(() => container.querySelector('[data-exhibit]')?.textContent)
		.toBe('Exhibit azurite-fired');
	expect(container.querySelector('[data-failure]')).toBeNull();
	expect((globalThis as any).__syncHopRuns).toEqual({ sample: 1, label: 1 });

	const change = container.querySelector<HTMLButtonElement>('[data-change-mineral]');
	if (!change) throw new Error('Expected the mineral control.');
	change.click();
	await expect
		.poll(() => container.querySelector('[data-exhibit]')?.textContent)
		.toBe('Exhibit ochre-fired');
	expect(container.querySelector('[data-failure]')).toBeNull();
	expect((globalThis as any).__syncHopRuns).toEqual({ sample: 2, label: 2 });
});

const base = SyncHopArchive as unknown as {
	readonly loadSymbol: (symbolId: string) => unknown;
};

/** Mounts, changes the mineral once and checks the runs; answers the symbols it asked for. */
async function mount(late: (symbolId: string) => boolean): Promise<readonly string[]> {
	const asked = new Set<string>();
	const runs = ((globalThis as any).__syncHopRuns = { sample: 0, label: 0 });
	const screen = await render({
		...base,
		loadSymbol: async (symbolId: string) => {
			asked.add(symbolId);
			if (late(symbolId)) await new Promise((resolve) => setTimeout(resolve, 150));
			return base.loadSymbol(symbolId);
		},
	} as typeof SyncHopArchive);
	const container = screen.container as HTMLElement;
	const exhibit = () => container.querySelector('[data-exhibit]')?.textContent;
	await vi.waitFor(() => expect(exhibit()).toBe('Exhibit azurite-fired'));
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(runs).toEqual({ sample: 1, label: 1 });
	container.querySelector<HTMLButtonElement>('[data-change-mineral]')!.click();
	await vi.waitFor(() => expect(exhibit()).toBe('Exhibit ochre-fired'));
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(runs).toEqual({ sample: 2, label: 2 });
	await cleanup();
	return [...asked];
}

describe('cold CSR runs each async value once whichever symbol loads last', () => {
	// A mount waits about a second by design, so each symbol gets a test and a time limit of its own.
	const SYMBOLS = 6;
	let symbols: readonly string[] = [];

	beforeAll(async () => {
		symbols = await mount(() => false);
	});

	test('the page asks for as many symbols as are tried here', () => {
		expect(symbols).toHaveLength(SYMBOLS);
	});

	test.each(Array.from({ length: SYMBOLS }, (_, index) => index))(
		'symbol %i comes last, then first',
		async (index) => {
			const symbol = symbols[index];
			await mount((symbolId) => symbolId === symbol);
			await mount((symbolId) => symbolId !== symbol);
		},
	);
});
