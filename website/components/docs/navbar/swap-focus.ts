/** The pressed button is hidden now, so focus moves to the one that took its place, unless the reader has already moved on. */
export function swapFocus(event: Event, kind: 'theme' | 'sound', next: string): void {
	const island = (event.target as Element).closest(`.${kind}-toggle-island`);
	setTimeout(() => {
		const active = document.activeElement;
		if (active === document.body || island?.contains(active))
			island?.querySelector<HTMLElement>(`[data-${kind}-toggle="${next}"]`)?.focus();
	}, 0);
}
