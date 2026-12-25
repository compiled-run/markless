// Brings a setting picked in the search into view and marks it, on this page or on the one about to open.
let wanted = '';

function bring(row: HTMLElement): void {
	const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	row.scrollIntoView({ behavior: isCalm ? 'auto' : 'smooth', block: 'center' });
	row.focus({ preventScroll: true });
	row.classList.remove('setting-found');
	if (isCalm) return;
	// Read so that a second pick of the same row starts its mark again.
	void row.offsetWidth;
	row.classList.add('setting-found');
	row.addEventListener('blur', () => row.classList.remove('setting-found'), { once: true });
}

export function revealSetting(id: string): void {
	const row = document.getElementById(id);
	wanted = row ? '' : id;
	if (row) bring(row);
}

/** A row has come on the page: the one that was picked while its page was not open yet. */
export function settingArrived(row: HTMLElement): void {
	if (row.id !== wanted) return;
	wanted = '';
	bring(row);
}
