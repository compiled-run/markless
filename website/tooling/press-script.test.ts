import { expect, test } from 'vitest';
import { PRESS_FILE, pressScript } from '../components/docs/sound.ts';
import { pressScriptFile } from './press-script.ts';

test('the client build writes the listener under its content-named file and the server build writes nothing', () => {
	const plugin = pressScriptFile();
	const generateBundle = plugin.generateBundle as (this: unknown) => void;
	const emitted = (consumer: string) => {
		const files: { fileName: string; source: string }[] = [];
		generateBundle.call({
			environment: { config: { consumer } },
			emitFile: (file: { fileName: string; source: string }) => files.push(file),
		});
		return files;
	};
	expect(emitted('client')).toEqual([{ type: 'asset', fileName: PRESS_FILE, source: pressScript }]);
	expect(PRESS_FILE).toMatch(/^assets\/press-[0-9a-z]+\.js$/);
	expect(emitted('server')).toEqual([]);
});

test('the dev server answers the listener under the base path and passes everything else on', () => {
	const plugin = pressScriptFile();
	(plugin.configResolved as (config: { base: string }) => void)({ base: '/docs/' });
	let middleware: (req: { url: string }, res: unknown, next: () => void) => void = () => {};
	(plugin.configureServer as (server: unknown) => void)({
		middlewares: { use: (handler: typeof middleware) => (middleware = handler) },
	});
	const request = (url: string) => {
		const sent: { type?: string; body?: string; passed: boolean } = { passed: false };
		middleware(
			{ url },
			{ setHeader: (_name: string, value: string) => (sent.type = value), end: (body: string) => (sent.body = body) },
			() => (sent.passed = true),
		);
		return sent;
	};
	expect(request(`/docs/${PRESS_FILE}?v=1`)).toMatchObject({ type: 'text/javascript; charset=utf-8', body: pressScript });
	expect(request(`/${PRESS_FILE}`).passed).toBe(true);
});
