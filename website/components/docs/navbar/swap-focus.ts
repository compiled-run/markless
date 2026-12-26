/** The pressed button is hidden now, so focus moves to the one that took its place, unless the reader has already moved on. */
export function swapFocus(pressed: Element | null, next: () => HTMLElement | null | undefined): void {
	setTimeout(() => {
		const active = document.activeElement;
		if (!active || active === document.body || active === pressed) next()?.focus();
	}, 0);
}
