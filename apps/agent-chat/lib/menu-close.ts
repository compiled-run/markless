// Which key press closed a menu: the composer's Escape must leave that press alone.
let closedAt = -1;

export function menuClosed(): void {
	closedAt = performance.now();
}

export function closedMenu(event: Event): boolean {
	return closedAt >= event.timeStamp;
}
