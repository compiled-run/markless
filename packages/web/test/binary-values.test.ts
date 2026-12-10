import { createHash } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import {
	ASYNC_PROTOCOL_VERSION,
	BUFFER_FILE_MIN_BYTES,
	createProtocolStatePayload,
	type BufferFileWriter,
	type ProtocolViewPayload,
} from '@markless/serializer';
import {
	createRuntimeGraphFromStatePayload,
	decodePayloadScripts,
	renderToString,
} from '../src/index.ts';

afterEach(() => vi.unstubAllGlobals());

const clickView = (): ProtocolViewPayload => ({
	version: ASYNC_PROTOCOL_VERSION,
	locators: [{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'button' }],
	events: [{ hostNodeId: 'h0', eventName: 'click', symbolIds: ['symbol:click'] }],
	domUpdates: [],
	behaviors: [],
	elementHandles: [],
	asyncBoundaries: [],
});

const policyView = (): ProtocolViewPayload => ({
	...clickView(),
	events: [
		{
			hostNodeId: 'h0',
			eventName: 'click',
			syncPolicy: {
				when: { type: 'graph-truthy', graphNodeId: 'state:land', path: ['ready'] },
				actions: ['preventDefault'],
			},
			symbolIds: ['symbol:click'],
		},
	],
});

function page(value: unknown, view = clickView()) {
	return () => ({
		html: '<button type="button">Dig</button>',
		state: createProtocolStatePayload({
			cells: [{ graphNodeId: 'state:land', name: 'land', valueKind: 'object', value }],
		}),
		view,
	});
}

function contentFiles() {
	const files = new Map<string, Uint8Array>();
	const write: BufferFileWriter = vi.fn((bytes: Uint8Array) => {
		const digest = createHash('sha256').update(bytes).digest();
		const file = `/assets/${digest.toString('hex').slice(0, 16)}.bin`;
		files.set(file, bytes.slice());
		return { file, integrity: `sha256-${digest.toString('base64')}` };
	});
	return { files, write };
}

function scriptOf(html: string, type: string): string {
	const start = html.indexOf(`<script type="${type}">`);
	return html.slice(start, html.indexOf('</script>', start) + 9);
}

const heights = new Float32Array(BUFFER_FILE_MIN_BYTES / 4).map((_, index) => Math.sin(index / 9));

test('a page with no buffer is served byte for byte as without a file writer', async () => {
	const { write } = contentFiles();
	const value = { ready: true, names: ['ash', 'oak'] };
	const plain = await renderToString(page(value), { resumeModuleUrl: '/resume.js' });
	expect(
		await renderToString(page(value), { resumeModuleUrl: '/resume.js', bufferFile: write }),
	).toBe(plain);
	expect(write).not.toHaveBeenCalled();
	expect(plain).toContain('"value":{"version":1,');
});

test('a large buffer leaves the page as a file the value is read from when the page wakes', async () => {
	const { files, write } = contentFiles();
	const html = await renderToString(page({ heights }), {
		resumeModuleUrl: '/resume.js',
		bufferFile: write,
	});
	const [file] = [...files.keys()];
	expect(html).toContain(`"file":"${file}"`);
	expect(html).not.toContain('"inline":');

	const fetched: string[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string) => (fetched.push(url), new Response(files.get(url)!.slice()))),
	);
	const decoded = decodePayloadScripts({
		stateScript: scriptOf(html, 'markless/state'),
		viewScript: scriptOf(html, 'markless/view'),
	});
	expect(fetched).toEqual([]);
	const graph = await createRuntimeGraphFromStatePayload(decoded.state);
	expect(fetched).toEqual([file]);
	expect(graph.read('state:land', ['heights'])).toEqual(heights);
});

test('without a file writer a large buffer stays in the page as base64', async () => {
	const html = await renderToString(page({ heights }), { resumeModuleUrl: '/resume.js' });
	expect(html).toContain('"inline":"');
	expect(html).not.toContain('"file":');
});

test('a page whose boot reads state before it wakes keeps buffers as byte numbers', async () => {
	const { write } = contentFiles();
	const html = await renderToString(
		page({ ready: true, mask: new Uint8Array([7, 9]) }, policyView()),
		{
			resumeModuleUrl: '/resume.js',
			bufferFile: write,
		},
	);
	expect(html).toContain('"type":"array-buffer","bytes":[7,9]');
	expect(html).not.toContain('"inline":');
	expect(write).not.toHaveBeenCalled();
});
