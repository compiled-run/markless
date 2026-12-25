// T3's timeline follow (useTimelineFollow.ts): the end stays in view while the reader is there.

// T3's TIMELINE_FOLLOW_REARM_THRESHOLD_PX: within this many pixels of the end, the reader is at the end.
const END_BAND = 40;

export function isAtEnd(box: HTMLElement): boolean {
	return box.scrollHeight - box.clientHeight - box.scrollTop <= END_BAND;
}

interface Seen {
	readonly top: number;
	readonly height: number;
}
const lastSeen = new WeakMap<HTMLElement, Seen>();
const lastInput = new WeakMap<HTMLElement, number>();

// A scroll this long after a wheel turn, a touch, a press or a key is still the reader's.
const INPUT_LASTS = 1000;
const INPUTS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

function see(box: HTMLElement): void {
	lastSeen.set(box, { top: box.scrollTop, height: box.scrollHeight });
}

export function toEnd(box: HTMLElement | undefined): void {
	if (!box) return;
	box.scrollTo({ top: box.scrollHeight });
	see(box);
}

/** What a scroll event means: only a move upwards is a reader leaving, and not one the browser made because the conversation changed its height. */
export function whereReaderWent(box: HTMLElement, now = performance.now()): 'end' | 'away' | 'nowhere' {
	const from = lastSeen.get(box) ?? { top: 0, height: box.scrollHeight };
	see(box);
	if (isAtEnd(box)) return 'end';
	if (box.scrollTop >= from.top) return 'nowhere';
	const isReader = now - (lastInput.get(box) ?? -INPUT_LASTS) < INPUT_LASTS;
	return isReader || box.scrollHeight === from.height ? 'away' : 'nowhere';
}

/** Runs whenever the conversation or its window changes size, before that is painted. */
export function followEnd(box: HTMLElement, list: HTMLElement, isFollowing: () => boolean): () => void {
	const sizes = new ResizeObserver(() => {
		if (isFollowing()) toEnd(box);
	});
	sizes.observe(list);
	sizes.observe(box);
	const touched = () => lastInput.set(box, performance.now());
	for (const input of INPUTS) box.addEventListener(input, touched, { passive: true });
	return () => {
		sizes.disconnect();
		for (const input of INPUTS) box.removeEventListener(input, touched);
	};
}
