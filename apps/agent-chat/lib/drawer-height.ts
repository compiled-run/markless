// How tall the terminal drawer may stand in its conversation, and dragging its top edge. After T3 Code's ThreadTerminalDrawer.tsx (MIT).
import { SHORTEST_DRAWER, tallestDrawer } from './terminal-layout.ts';

export function clampHeight(height: number, tallest: number): number {
	return Math.min(Math.max(Math.round(height), SHORTEST_DRAWER), tallest);
}

/** Tells the tallest the drawer may be, now and whenever the window, the header or the message box changes. */
export function watchTallest(drawer: HTMLElement, onTallest: (tallest: number) => void): () => void {
	const column = drawer.closest('main');
	if (!column) return () => {};
	const headers = [...column.querySelectorAll<HTMLElement>('[data-chat-header]')];
	const composer = column.querySelector<HTMLElement>('[data-composer-lane]');
	let tallestComposer = 0;
	const measure = () => {
		if (column.clientHeight === 0) return;
		// A message box that shrinks after sending must not make the drawer jump.
		tallestComposer = Math.max(tallestComposer, composer?.offsetHeight ?? 0);
		const header = headers.reduce((sum, each) => sum + each.offsetHeight, 0);
		onTallest(tallestDrawer({ window: window.innerHeight, column: column.clientHeight, header, composer: tallestComposer }));
	};
	measure();
	const observer = new ResizeObserver(measure);
	for (const each of [column, ...headers, composer]) if (each) observer.observe(each);
	return () => observer.disconnect();
}
