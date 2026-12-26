// The address a take shows, and which part of it just changed.

export const STOPS = ['/field', '/out', '/round-2'];

/** The four places each take is shown: over the field and over a plain page, in the page's theme and in dark. */
export const PANES = [
	{ id: 'field', scene: 'field', dark: false },
	{ id: 'plain', scene: 'plain', dark: false },
	{ id: 'field-dark', scene: 'field', dark: true },
	{ id: 'plain-dark', scene: 'plain', dark: true },
] as const;

export type Scene = (typeof PANES)[number]['scene'];

export function nextStop(address: string): string {
	const at = STOPS.indexOf(address);
	return STOPS[(at + 1) % STOPS.length] ?? '/field';
}

export function tidy(typed: string): string {
	const address = typed.trim();
	return address.startsWith('/') ? address : '/' + address;
}

/** Where the changed part of `next` starts: just after the last slash it shares with `before`, or its end when nothing changed. */
export function freshPart(before: string, next: string): number {
	if (before === next) return next.length;
	let same = 0;
	while (same < before.length && same < next.length && before[same] === next[same]) same++;
	return next.lastIndexOf('/', same - 1) + 1;
}

export const flip = (beat: string) => (beat === 'odd' ? 'even' : 'odd');

/** The address in the strip when Enter is pressed in it. */
export function enteredAddress(event: KeyboardEvent): string | undefined {
	if (event.key !== 'Enter') return undefined;
	const input = event.currentTarget;
	return input instanceof HTMLInputElement ? tidy(input.value) : undefined;
}
