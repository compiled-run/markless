// The thread details card: beside the conversation where there is room for both, over it otherwise.
export const DETAILS_WIDTH = 280;
const GAP = 12;
const CLEARANCE = 32;
const CHAT_PADDING = 48;
const NARROWEST_CHAT = 640;
/** T3's rule for a card that stands beside the conversation; app.css repeats it as a container query. */
export const DETAILS_BESIDE_FROM = DETAILS_WIDTH + GAP + CLEARANCE + CHAT_PADDING + NARROWEST_CHAT;

const REMEMBERED = 20;

/** Threads whose card was closed, newest last, as one saved string. */
export function withClosed(closed: string, threadId: string, isClosed: boolean): string {
	const others = closed.split(' ').filter((id) => id !== '' && id !== encodeURIComponent(threadId));
	return (isClosed ? [...others, encodeURIComponent(threadId)] : others).slice(-REMEMBERED).join(' ');
}

export function isClosedFor(closed: string, threadId: string): boolean {
	return closed.split(' ').includes(encodeURIComponent(threadId));
}

export function standsBeside(chat: Element | null | undefined): boolean {
	return (chat?.clientWidth ?? 0) >= DETAILS_BESIDE_FROM;
}

/** While the card lies over the conversation, a press outside it or Escape puts it away. */
export function watchCard(card: HTMLElement, onAway: (byKey: boolean) => void): () => void {
	const isOver = () => card.dataset.over === 'true' && getComputedStyle(card).display !== 'none' && !standsBeside(card.parentElement);
	const onPress = (event: PointerEvent) => {
		const path = event.composedPath();
		const kept = path.some((each) => each === card || (each instanceof Element && each.matches('[role="dialog"], [data-details-toggle], [ui-toaster]')));
		if (isOver() && !kept && !document.querySelector('[aria-modal="true"][ui-open]')) onAway(false);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || event.defaultPrevented || !isOver()) return;
		// Markless points event.target at the element that has focus by now, so what the key was pressed in is only in the path.
		const from = event.composedPath()[0];
		const layer = from instanceof Element ? from.closest('[role="menu"], [role="dialog"]') : null;
		if (layer !== null && layer !== card) return;
		event.preventDefault();
		onAway(true);
	};
	document.addEventListener('pointerdown', onPress, true);
	document.addEventListener('keydown', onKeyDown);
	return () => {
		document.removeEventListener('pointerdown', onPress, true);
		document.removeEventListener('keydown', onKeyDown);
	};
}
