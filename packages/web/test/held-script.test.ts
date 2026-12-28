import { expect, test } from 'vitest';
import { compileInlineResumerSources } from '../../bundler/src/inline-resumer.ts';
import {
	HELD_SCRIPT_ATTRIBUTE,
	HELD_TEXTS_ATTRIBUTE,
	heldScriptTexts,
	holdingScript,
	referencedSources,
	referringScript,
	HELD_REFERENCES,
} from '../src/held-script.ts';
import { resolveReferences, textsHeldBy } from '../../router/src/vite/entries/fragment-entry.ts';
import { renderToString } from '../src/render-to-string.ts';

const sources = await compileInlineResumerSources({ debug: false, executionLog: 'never' });
const texts = heldScriptTexts(sources);

const page = (events: ReadonlyArray<object>, file?: string) => ({
	resumeModuleUrl: '/resume.js',
	executionLog: 'never' as const,
	inlineResumerSources: { ...sources, file },
	renderSsr: () => ({
		html: '<input id="field"><button>Go</button>',
		state: { version: 1, cells: [], computed: [] },
		view: {
			version: 1,
			locators: [
				{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'input' },
				{ hostNodeId: 'h1', strategy: 'dom-order', index: 1, tagName: 'button' },
			],
			events,
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
		},
	}),
});

const event = (hostNodeId: string, eventName: string, more: object = {}) => ({
	hostNodeId,
	eventName,
	symbolId: 'symbol:0',
	captures: [],
	...more,
});

const scriptsOf = (html: string) =>
	[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attributes, text]) => ({
		attributes: attributes!,
		text: text!,
	}));

test('the drag script is no part of the shared file, so a page without drags does not fetch it', () => {
	expect(sources.dragData).toBeTruthy();
	expect(texts.some((text) => text.includes(sources.dragData!))).toBe(false);
	expect(referencedSources(sources).dragData).toBe(sources.dragData);
});

test('the shared file holds what the boots have in common once, and no boot only a document with several islands serves', () => {
	const holding = (text: string) => texts.filter((held) => held.includes(text)).length;
	expect(holding(sources.census!)).toBe(1);
	expect(holding(sources.wakes!.moduleLoader)).toBe(1);
	// The boots without and with the policy half.
	expect(holding('resumeContainerEvent({root:')).toBe(2 + Object.keys(sources.wakes!).filter((name) => name.endsWith('Wake')).length);
	expect(referencedSources(sources).graphSyncPolicyConsumer).toBe(sources.graphSyncPolicyConsumer);
});

test('only a page that serves a guard table carries what runs it', async () => {
	const press = (when: object) => page([event('h1', 'click', { syncPolicy: { when, actions: ['preventDefault'] } })]) as never;
	const always = await renderToString(press({ type: 'constant-truthy', value: true }), {});
	expect(always).toContain('m:on="click:0!p"');
	expect(always).not.toContain('markless/policy');
	const guarded = await renderToString(press({ type: 'event-equals', field: 'key', value: 'Enter' }), {});
	expect(guarded).toContain('m:on="click:0!0"');
	expect(guarded.match(/markless\/policy/g)).toHaveLength(2);
});

test.each([
	['a press', [event('h1', 'click')]],
	['a prevented press', [event('h1', 'click', { syncPolicy: { when: { type: 'constant-truthy', value: true }, actions: ['preventDefault'] } })]],
	['a typed field and a window key', [
		event('h0', 'input', { fieldReads: ['value'] }),
		event('h1', 'window.keydown'),
	]],
])('a page swapped in refers to the build\'s scripts and stands for the same ones: %s', async (_, events) => {
	const plain = scriptsOf(await renderToString(page(events) as never, { arrives: true }));
	const artifact = page(events, '/held.js') as never;
	const all = `/held.js#${Object.keys(texts).map((at) => `${at}.0.0`).join()}`;
	const arriving = scriptsOf(await renderToString(artifact, { arrives: true, holds: all }));
	// Who does not say what it holds would have to fetch the file before it shows the page.
	const own = scriptsOf(await renderToString(artifact, { arrives: true }));
	expect(own.map(({ text }) => text)).toEqual(plain.map(({ text }) => text));
	expect(arriving.length).toBe(plain.length);
	const referring = arriving.filter((script) => script.attributes.includes(HELD_SCRIPT_ATTRIBUTE));
	expect(referring.length).toBeGreaterThan(0);
	arriving.forEach((script, at) => {
		if (!referring.includes(script)) return expect(script).toEqual(plain[at]);
		expect(script.attributes).toContain(`${HELD_SCRIPT_ATTRIBUTE}="/held.js"`);
		expect(script.text.length).toBeLessThan(plain[at]!.text.length);
		const written = resolveReferences(script.text, '/held.js', { ...texts }, HELD_REFERENCES)!;
		expect(written.text).toBe(plain[at]!.text);
		// The next page fetch names what this one now holds.
		const [, held] = textsHeldBy(written.places, written.text);
		expect(resolveReferences(script.text, '/held.js', held, HELD_REFERENCES)).toEqual(written);
		expect(resolveReferences(script.text, '/held.js', {}, HELD_REFERENCES)).toBeUndefined();
	});

	// The page shown was served whole, and holds every text a page like it refers to.
	const whole = scriptsOf(await renderToString(artifact, {}));
	const served = scriptsOf(await renderToString(page(events) as never, {}));
	expect(whole.map(({ text }) => text)).toEqual(served.map(({ text }) => text));
	const held: Record<number, string> = {};
	for (const { attributes, text } of whole) {
		const attribute = attributes.match(new RegExp(`${HELD_TEXTS_ATTRIBUTE}="([^"]*)"`))?.[1];
		if (!attribute) continue;
		const [file, own] = textsHeldBy(attribute, text);
		expect(file).toBe('/held.js');
		for (const at in own) expect(own[at]).toBe(texts[+at]);
		Object.assign(held, own);
	}
	for (const { text } of referring) expect(resolveReferences(text, '/held.js', held, HELD_REFERENCES)).toBeDefined();

	// The document says what it holds, and a script it could not write out comes whole.
	const attributes = whole.flatMap(
		(script) => script.attributes.match(new RegExp(`${HELD_TEXTS_ATTRIBUTE}="([^"]*)"`))?.[1] ?? [],
	);
	const holding = await renderToString(artifact, { arrives: true, holds: attributes.join(' ') });
	expect(scriptsOf(holding)).toEqual(arriving);
	for (const holds of ['', '/held.js', '/other.js#0.0.1', attributes[0]!.replace(/#[^,]*,/, '#')]) {
		const lacking = scriptsOf(await renderToString(artifact, { arrives: true, holds }));
		expect(lacking.some(({ text }, at) => text === plain[at]!.text && text !== arriving[at]!.text)).toBe(true);
	}
});

test('a page swapped into a loaded document carries no early event capture, which does nothing there', async () => {
	const artifact = page([event('h1', 'click')]) as never;
	expect(await renderToString(artifact, {})).toContain('__marklessEarlyCapture');
	expect(await renderToString(artifact, { arrives: true })).not.toContain('__marklessEarlyCapture');
});

test('only a page whose handlers can cancel an event carries what cancels an early one', async () => {
	const when = { type: 'constant-truthy', value: true };
	const inPlace = { type: 'submits-in-place' };
	const cancels = async (events: ReadonlyArray<object>) =>
		(await renderToString(page(events) as never, {})).includes('requestSubmit.call(');
	expect(await cancels([event('h1', 'click')])).toBe(false);
	expect(await cancels([event('h1', 'submit', { syncPolicy: { when: inPlace, actions: ['preventDefault'] } })])).toBe(false);
	expect(await cancels([event('h1', 'click', { syncPolicy: { when, actions: ['preventDefault'] } })])).toBe(true);
});

test('text that would end a script is the same however the script is served', () => {
	const source = `${referencedSources(sources).event}"</script>"`;
	const whole = holdingScript(source, '/held.js', texts).text;
	expect(whole).not.toContain('</script');
	expect(resolveReferences(referringScript(source, '/held.js').text, '/held.js', { ...texts }, HELD_REFERENCES)?.text).toBe(whole);
});
