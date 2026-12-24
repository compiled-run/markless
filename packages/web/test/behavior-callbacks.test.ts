import { afterEach, expect, test, vi } from 'vitest';
import { callbackLoader } from '../src/fns/callback-loader.ts';
import type { ResumeSymbol, ResumeSymbolContext } from '../src/resume-types.ts';

afterEach(() => void vi.unstubAllGlobals());

const symbols: Record<string, ResumeSymbol> = {
	watch: (context) => {
		void context.invokeSymbol!('outer', { args: ['a'] } as ResumeSymbolContext);
	},
	outer: (context) => context.invokeSymbol!('inner', { args: [...context.args!, 'b'] } as ResumeSymbolContext) as never,
};

test('a behavior runs a callback, which can run another, by the ids the page loader answers', async () => {
	const inner = vi.fn();
	const load = callbackLoader((id) => (id === 'inner' ? (context) => inner(context.args) : symbols[id]!));
	await (await load('watch'))({} as ResumeSymbolContext);
	await vi.waitFor(() => expect(inner).toHaveBeenCalledWith(['a', 'b']));
});

test('a callback that throws is reported, since nothing awaits the listener that called it', async () => {
	const reported = vi.fn();
	vi.stubGlobal('reportError', reported);
	const failure = new Error('no');
	const load = callbackLoader((id) => (id === 'inner' ? () => Promise.reject(failure) : symbols[id]!));
	await (await load('watch'))({} as ResumeSymbolContext);
	await vi.waitFor(() => expect(reported).toHaveBeenCalledWith(failure));
});
