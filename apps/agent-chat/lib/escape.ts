// Escape stops the agent only when nothing lies over the page that it closes instead.
const OVER_THE_PAGE = ':popover-open, :is([role="menu"], [role="dialog"], [role="alertdialog"])[ui-open], #thread-details[role="dialog"], .diff-panel[aria-modal="true"]';
let seen = { at: -1, isTaken: false };

const isCovered = () => document.querySelector(OVER_THE_PAGE) !== null;

/** Looks when the key goes down, before a menu or dialog has closed itself with it. */
export function watchEscape(): () => void {
	const onKey = (event: KeyboardEvent) => {
		if (event.key === 'Escape') seen = { at: event.timeStamp, isTaken: isCovered() };
	};
	window.addEventListener('keydown', onKey, true);
	return () => window.removeEventListener('keydown', onKey, true);
}

/** Whether the Escape pressed at `at`, its event's timeStamp, closes something; a press nobody watched is looked at now. */
export function escapeIsTaken(at: number): boolean {
	return seen.at === at ? seen.isTaken : isCovered();
}
