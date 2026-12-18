import { expect, test } from 'vitest';
import { lockScroll } from '../src/fns/overlay.ts';

const VIEWPORT = 1000;
const SCROLLBAR = 15;

// A page whose root loses its scrollbar when the body stops scrolling, unless the gutter is kept.
function page(gutter: 'auto' | 'stable', scrollbar = SCROLLBAR) {
	const body = { style: { overflow: '', paddingRight: '' } };
	const documentElement = {
		get clientWidth() {
			return body.style.overflow === 'hidden' && gutter === 'auto' ? VIEWPORT : VIEWPORT - scrollbar;
		},
	};
	const view = { innerWidth: VIEWPORT, getComputedStyle: () => ({ paddingRight: '8px' }) };
	return { body, document: { body, documentElement, defaultView: view } as unknown as Document };
}

test('the lock repays the scrollbar it hides as body padding', () => {
	const { body, document } = page('auto');
	const release = lockScroll(document);
	expect(body.style).toEqual({ overflow: 'hidden', paddingRight: `${8 + SCROLLBAR}px` });
	release();
	expect(body.style).toEqual({ overflow: '', paddingRight: '' });
});

test('with scrollbar-gutter: stable the gutter stays, so the lock adds no padding', () => {
	const { body, document } = page('stable');
	const release = lockScroll(document);
	expect(body.style).toEqual({ overflow: 'hidden', paddingRight: '' });
	release();
	expect(body.style).toEqual({ overflow: '', paddingRight: '' });
});

test('a page with overlay scrollbars gains no width and gets no padding', () => {
	const { body, document } = page('auto', 0);
	const release = lockScroll(document);
	expect(body.style).toEqual({ overflow: 'hidden', paddingRight: '' });
	release();
});
