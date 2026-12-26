import { expect, test } from 'vitest';
import {
	NITRO_CONTEXT_MODULE,
	requestContextModule,
} from '../../src/vite/nitro-request-context.ts';

const nitroWith = (experimental?: { asyncContext?: boolean }) => ({
	options: { virtual: {} as Record<string, string>, experimental, plugins: [] as string[] },
});

test('an app without Nitro request context gets no plugin', () => {
	for (const experimental of [undefined, {}, { asyncContext: false }]) {
		const nitro = nitroWith(experimental);
		requestContextModule().setup(nitro);
		expect(nitro.options.plugins).toEqual([]);
	}
});

test('an app with Nitro request context gets one plugin', () => {
	const nitro = nitroWith({ asyncContext: true });
	requestContextModule().setup(nitro);
	expect(nitro.options.plugins).toEqual(Object.keys(nitro.options.virtual));
	expect(nitro.options.plugins).toHaveLength(1);
});

test("the plugin's import names the module that holds Nitro's request context", async () => {
	const { nitroAsyncContext } = (await import(NITRO_CONTEXT_MODULE)) as {
		nitroAsyncContext?: { tryUse?: unknown };
	};
	expect(typeof nitroAsyncContext?.tryUse).toBe('function');
});
