import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './property-only-members/page.tsui';

afterEach(cleanup);

async function propertiesFollowState(root: ParentNode) {
	const at = <T extends Element>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
	const press = (name: string) => at<HTMLElement>(name).click();
	const shown = () => {
		const video = at<HTMLVideoElement>('video');
		return {
			mixed: [...root.querySelectorAll('input')].map((input) => input.indeterminate),
			video: [video.muted, video.volume, video.playbackRate],
			scroll: at('scroll').scrollTop,
			own: at('own').getAttribute('volume'),
		};
	};
	const off = { mixed: [false, false, false], video: [false, 1, 1], scroll: 0, own: '1' };
	const on = { mixed: [true, true, true], video: [true, 0.5, 2], scroll: 30, own: '0.5' };

	press('open');
	await expect.poll(shown, { timeout: 5000 }).toEqual(off);
	press('flip');
	await expect.poll(shown).toEqual(on);
	press('flip');
	await expect.poll(shown).toEqual(off);
}

test('members without an attribute follow state on a page drawn in the browser', async () => {
	await propertiesFollowState((await render(Page)).container);
});

test('members without an attribute follow state on a served page', async () => {
	await propertiesFollowState((await renderSSR(Page)).container);
});
