import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { asked, hold, release, reset } from '../matched-values/gates.ts';
import { busy, click, each, mounted, poll, text, watch } from '../async-uc-witnesses/support.ts';
import { HeldTabs } from './held-tabs.tsrx';
import { OwnTabs } from './own-tabs.tsrx';

// Solid 2's Tabs experiment rebuilt: OwnTabs loads in each panel (as the experiment does), HeldTabs loads the shown tab in the parent.
afterEach(() => {
	reset();
	cleanup();
});

const own = { csr: () => render(OwnTabs), ssr: () => renderSSR(OwnTabs) };
const held = { csr: () => render(HeldTabs), ssr: () => renderSSR(HeldTabs) };
const picked = (container: HTMLElement) =>
	[...container.querySelectorAll('nav button.selected')].map((button) => button.textContent).join(',');

test('1. first load shows one Loading until the first tab lands (client-rendered)', async () => {
	hold('notes:photos');
	const container = (await render(OwnTabs)).container as HTMLElement;
	expect(picked(container)).toBe('Photos');
	await expect.poll(() => text(container, '[data-fallback]'), poll).toBe('Loading');
	release('notes:photos');
	await expect.poll(() => text(container, '[data-body]'), poll).toBe('Notes for photos');
	expect(text(container, '[data-fallback]')).toBeNull();
});

test('1. first load shows one Loading until the first tab lands (server-rendered)', async () => {
	const container = await mounted(await renderSSR(OwnTabs));
	expect(text(container, '[data-body]'), 'the prerendered page has the notes, no Loading').toBe('Notes for photos');
	expect(text(container, '[data-fallback]')).toBeNull();
});

each('2a. a tab whose panel loads its own notes: the label moves at once and the panel starts from @pending', own, async (container) => {
	hold('notes:videos');
	click(container, '[data-videos]');
	await expect.poll(() => picked(container), poll).toBe('Videos');
	await expect.poll(() => text(container, '[data-fallback]'), poll).toBe('Loading');
	expect(text(container, '[data-body]'), 'the old panel is gone, not held').toBeNull();
	release('notes:videos');
	await expect.poll(() => text(container, '[data-body]'), poll).toBe('Notes for videos');
});

each('2b. a tab the parent loads: the label moves at once and the old content is held, marked busy', held, async (container) => {
	hold('notes:videos');
	const stop = watch(container, { heading: () => text(container, '[data-heading]') });
	click(container, '[data-videos]');
	await expect.poll(() => picked(container), poll).toBe('Videos');
	expect(busy(container, '[data-videos]'), 'the clicked tab is never dimmed').toBe(false);
	await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
	expect(text(container, '[data-heading]'), 'the heading keeps the tab its notes were loaded for').toBe('photos: Notes for photos');
	expect(text(container, '[data-fallback]'), '@pending never comes back').toBeNull();
	release('notes:videos');
	await expect.poll(() => text(container, '[data-heading]'), poll).toBe('videos: Notes for videos');
	expect(busy(container, '[data-heading]')).toBe(false);
	expect(stop().heading).toEqual(['photos: Notes for photos', 'videos: Notes for videos']);
});

each('3. a live value beside the held content keeps updating during the wait', held, async (container) => {
	hold('notes:videos');
	click(container, '[data-videos]');
	await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
	click(container, '[data-tick]');
	await expect.poll(() => text(container, '[data-ticks]'), poll).toBe('1');
	expect(text(container, '[data-heading]')).toBe('photos: Notes for photos');
	release('notes:videos');
	await expect.poll(() => text(container, '[data-heading]'), poll).toBe('videos: Notes for videos');
	expect(text(container, '[data-ticks]')).toBe('1');
});

each('4. a tab with its own inner block: the label and the frame show at once, the inner part shows its @pending', own, async (container) => {
	hold('notes:files');
	click(container, '[data-files]');
	await expect.poll(() => picked(container), poll).toBe('Files');
	await expect.poll(() => text(container, '[data-inner-fallback]'), poll).toBe('Loading files');
	expect(text(container, '[data-ticks]'), 'the frame around the inner block is on screen').toBe('0');
	release('notes:files');
	await expect.poll(() => text(container, '[data-body]'), poll).toBe('Notes for files');
});

each('5. two clicks during a wait: only the last tab lands, the middle one never shows', held, async (container) => {
	hold('notes:files', 'notes:videos');
	const stop = watch(container, { heading: () => text(container, '[data-heading]') });
	click(container, '[data-files]');
	click(container, '[data-videos]');
	await expect.poll(() => picked(container), poll).toBe('Videos');
	release('notes:files');
	await new Promise((resolve) => setTimeout(resolve, 60));
	expect(text(container, '[data-heading]')).toBe('photos: Notes for photos');
	release('notes:videos');
	await expect.poll(() => text(container, '[data-heading]'), poll).toBe('videos: Notes for videos');
	expect(stop().heading).toEqual(['photos: Notes for photos', 'videos: Notes for videos']);
});

each('6. clicking the tab already shown asks for nothing', held, async (container) => {
	const before = asked.length;
	click(container, '[data-photos]');
	await new Promise((resolve) => setTimeout(resolve, 60));
	expect(asked.length).toBe(before);
	expect(busy(container, '[data-heading]')).toBe(false);
});

each('7. going back to a tab loads it again', held, async (container) => {
	click(container, '[data-videos]');
	await expect.poll(() => text(container, '[data-heading]'), poll).toBe('videos: Notes for videos');
	const before = asked.filter((name) => name === 'notes:photos').length;
	click(container, '[data-photos]');
	await expect.poll(() => text(container, '[data-heading]'), poll).toBe('photos: Notes for photos');
	expect(asked.filter((name) => name === 'notes:photos').length).toBe(before + 1);
});

// Maïeul's question: tab B is clicked, A's content is still shown, a button in A's content is pressed.
each('8a. a handler that reads the tab with the notes acts on the pair the screen shows', held, async (container) => {
	hold('notes:videos');
	click(container, '[data-videos]');
	await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
	click(container, '[data-here-pair]');
	await expect.poll(() => text(container, '[data-sent]'), poll).toBe('Notes for photos to photos');
});

each('8b. a handler in the held content that reads only the tab gets the tab just clicked', held, async (container) => {
	hold('notes:videos');
	click(container, '[data-videos]');
	await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
	click(container, '[data-here]');
	await expect.poll(() => text(container, '[data-sent]'), poll).toBe('here videos');
	click(container, '[data-send]');
	await expect.poll(() => text(container, '[data-sent]'), poll).toBe('callback videos');
	click(container, '[data-outside]');
	await expect.poll(() => text(container, '[data-sent]'), poll).toBe('outside videos');
});

each(
	'8c. a child given the tab as a prop shows and sends the tab its content was loaded for',
	held,
	async (container) => {
		hold('notes:videos');
		click(container, '[data-videos]');
		await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
		expect(text(container, '[data-body]')).toBe('Notes for photos');
		expect(text(container, '[data-panel-tab]'), 'the child prints the tab beside the old notes').toBe('photos');
		click(container, '[data-upload]');
		await expect.poll(() => text(container, '[data-sent]'), poll).toBe('prop photos');
	},
	// Fails on main: a child prop is not held with the value beside it (the child-prop fix in flight).
	test.fails,
);

each(
	'8d. the panel an @if picks by tab stays with the notes it shows',
	held,
	async (container) => {
		hold('notes:files');
		const stop = watch(container, {
			filesPanel: () => (container.querySelector('[data-files-panel]') ? text(container, '[data-body]') : null),
		});
		click(container, '[data-files]');
		await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
		// A resumed page loads the arm's code before it flips, so the wait gives that load time.
		await new Promise((resolve) => setTimeout(resolve, 1_000));
		release('notes:files');
		await expect.poll(() => text(container, '[data-heading]'), poll).toBe('files: Notes for files');
		expect(stop().filesPanel, 'the files panel only ever shows the files notes').toEqual([null, 'Notes for files']);
	},
	// Fails on main: the @if flips to the files panel at once, with the photos notes in it.
	test.fails,
);

each('9. during the wait the text that reads the notes is marked busy; the buttons beside it are not', held, async (container) => {
	hold('notes:videos');
	click(container, '[data-videos]');
	await expect.poll(() => busy(container, '[data-heading]'), poll).toBe(true);
	expect(busy(container, '[data-body]')).toBe(true);
	expect(busy(container, '[data-upload]'), 'the Upload button reads only the tab').toBe(false);
	expect(container.querySelector('[data-upload]')?.closest('[aria-busy="true"]') ?? null).toBeNull();
	expect((container.querySelector('[data-upload]') as HTMLButtonElement).disabled).toBe(false);
});
