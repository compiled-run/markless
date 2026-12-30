// Eases a box from the height it has now to the one its new contents give it. Call it before the change. A box with padding needs `box-sizing: border-box`. `leaving` is how long the old contents take to fade, in ms: a box that gets shorter waits for them.
const easing = new WeakMap<Element, Animation>();
const EASE = { duration: 560, easing: 'cubic-bezier(0.35, 0.1, 0.15, 1)' };

export function easeHeight(box: HTMLElement, leaving = 0) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const from = box.getBoundingClientRect().height;
	// It hears of the change before the browser paints it, so the new height never shows for a frame first. A first press changes the page in parts, so it listens until the height does.
	const changed = new MutationObserver(() => {
		easing.get(box)?.cancel();
		const to = box.getBoundingClientRect().height;
		if (from === to) return;
		easing.set(box, box.animate([{ height: `${from}px` }, { height: `${to}px` }], { ...EASE, delay: to < from ? leaving : 0, fill: 'backwards' }));
		requestAnimationFrame(() => changed.disconnect());
	});
	changed.observe(box, { subtree: true, childList: true, characterData: true, attributes: true });
	setTimeout(() => changed.disconnect(), 1000);
}
