import { expect, it, vi } from 'vitest';
import { MARKLESS_ROUTER_ROUTE_EVENT } from '../src/route-state.ts';

type Options = {
	readonly target: { replaceChildren(...nodes: unknown[]): void };
	readonly beforeMount: (incoming: unknown) => Promise<boolean>;
};
const pages = new Map<string, { root: { replaceWith: () => void }; dispose: () => void; behaviorsStarted: Promise<void> }>();

vi.mock('@markless/web/render', () => ({
	async render({ renderData }: { renderData: string }, { target, beforeMount }: Options) {
		const page = pages.get(renderData)!;
		const container = { root: page.root, runtime: { dispose: page.dispose } };
		if (await beforeMount(container)) target.replaceChildren(page.root);
		await page.behaviorsStarted;
		return container;
	},
}));

it('a navigation that starts while the shown page still starts its behaviors replaces that page', async () => {
	const { startRouteUpdateRenderer } = await import('../src/route-renderer.ts');
	const page = (behaviorsStarted: Promise<void>) => ({ root: { replaceWith: vi.fn() }, dispose: vi.fn(), behaviorsStarted });
	const [first, slow, last] = [page(Promise.resolve()), page(new Promise<void>(() => {})), page(Promise.resolve())];
	for (const [name, each] of Object.entries({ first, slow, last })) pages.set(name, each);

	const document = Object.assign(new EventTarget(), { querySelector: () => null, body: { replaceChildren: vi.fn() } });
	startRouteUpdateRenderer(document as unknown as Document);
	const navigate = (renderData: string, signal?: AbortSignal) =>
		document.dispatchEvent(
			new CustomEvent(MARKLESS_ROUTER_ROUTE_EVENT, {
				detail: {
					page: { default: { renderData } },
					route: { file: `pages/${renderData}.tsui`, params: {}, status: 200, url: `http://site.test/${renderData}` },
					signal,
				},
			}),
		);

	navigate('first');
	await vi.waitFor(() => expect(document.body.replaceChildren).toHaveBeenCalledWith(first.root));
	const left = new AbortController();
	navigate('slow', left.signal);
	await vi.waitFor(() => expect(first.root.replaceWith).toHaveBeenCalledWith(slow.root));
	left.abort();
	navigate('last');
	await vi.waitFor(() => expect(slow.root.replaceWith).toHaveBeenCalledWith(last.root));
	expect(slow.dispose).toHaveBeenCalledOnce();
	expect(first.dispose).toHaveBeenCalledOnce();
});
