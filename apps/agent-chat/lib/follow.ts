// T3's timeline follow (useTimelineFollow.ts): the end stays in view while the reader is there.

// T3's TIMELINE_FOLLOW_REARM_THRESHOLD_PX: within this many pixels of the end, the reader is at the end.
const END_BAND = 40;

export function isAtEnd(box: HTMLElement): boolean {
	return box.scrollHeight - box.clientHeight - box.scrollTop <= END_BAND;
}

const lastTop = new WeakMap<HTMLElement, number>();

export function toEnd(box: HTMLElement | undefined): void {
	if (!box) return;
	box.scrollTo({ top: box.scrollHeight });
	lastTop.set(box, box.scrollTop);
}

/** What a scroll event means: a conversation that grew before the event came is not a reader leaving, only a move upwards is. */
export function whereReaderWent(box: HTMLElement): 'end' | 'away' | 'nowhere' {
	const from = lastTop.get(box) ?? 0;
	lastTop.set(box, box.scrollTop);
	if (isAtEnd(box)) return 'end';
	return box.scrollTop < from ? 'away' : 'nowhere';
}

/** Runs whenever the conversation or its window changes size, before that is painted. */
export function followEnd(box: HTMLElement, list: HTMLElement, isFollowing: () => boolean): () => void {
	const sizes = new ResizeObserver(() => {
		if (isFollowing()) toEnd(box);
	});
	sizes.observe(list);
	sizes.observe(box);
	return () => sizes.disconnect();
}
